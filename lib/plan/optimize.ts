// Builds a day of realistic plates from the real menus that land close to someone's goals.
//
// Approach: a greedy pass builds each meal (one main, then 1–3 sides or fruit/veg) at each of the
// user's halls and keeps the best hall, then a seeded local search (swap an item, change servings,
// add or drop a side) keeps any change that lowers the score. The same score drives Swap.
// Pure: no React, no DOM, no Date.now (the caller passes `now`).
import { passesFilters } from "../filters";
import type { FoodItem, MenuStatus, Station } from "../types";
import { classify, sideKind, type SideKind } from "./classify";
import { gaps, goalKeys, goalValue, sumMacros } from "./totals";
import type {
  GoalGap,
  Goals,
  Macros,
  Plan,
  PlanIssue,
  PlanItem,
  PlanMeal,
  PlanSettings,
  Role,
} from "./types";
import { MAX_SERVINGS, MEAL_SHARE, SERVING_STEPS } from "./types";

export type MenuSource = { hall: string; meal: string; status: MenuStatus; stations: Station[] };

export type OptimizeInput = {
  date: string;
  goals: Goals;
  settings: PlanSettings;
  menus: MenuSource[];
  /** Normalized names (see nameKey) to favor / never pick. */
  favorites?: string[];
  never?: string[];
  /** Items to keep as they are (locked or already eaten). */
  keep?: PlanItem[];
  seed?: number;
  /** ISO timestamp stored on the plan. */
  now?: string;
};

export type OptimizeResult = { plan: Plan; totals: Macros; gaps: GoalGap[] };

export type Candidate = {
  food: FoodItem;
  station: string;
  role: Role;
  hall: string;
  meal: string;
};

export const nameKey = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

export const itemKey = (meal: string, hall: string, foodId: number) => `${meal}:${hall}:${foodId}`;

// ---------- Random numbers (seeded, so tests and "same seed" are repeatable) ----------

export function rng(seed: number) {
  let a = seed >>> 0 || 0x9e3779b9;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- Context: candidate pools per meal and hall ----------

type Pool = { mains: Candidate[]; sides: Candidate[] };

export type Context = {
  goals: Goals;
  meals: string[]; // meals that have at least one open hall, in day order
  share: Record<string, number>;
  pools: Map<string, Map<string, Pool>>; // meal -> hall -> pool
  favorites: Set<string>;
  issues: PlanIssue[];
};

const poolOf = (ctx: Context, meal: string, hall: string): Pool =>
  ctx.pools.get(meal)?.get(hall) ?? { mains: [], sides: [] };

export function buildContext(input: OptimizeInput, mealOrder?: string[]): Context {
  const { settings } = input;
  const never = new Set(input.never ?? []);
  const filterPrefs = { ...settings, sort: "menu" as const, location: null };
  const issues: PlanIssue[] = [];
  const pools = new Map<string, Map<string, Pool>>();

  for (const m of input.menus) {
    if (m.status === "closed") continue;
    if (!settings.halls.includes(m.hall) || !settings.meals.includes(m.meal)) continue;
    const seen = new Set<string>();
    const pool: Pool = { mains: [], sides: [] };
    for (const s of m.stations)
      for (const food of s.items) {
        // The same dish is often listed at two stations (sometimes with two ids).
        const nk = nameKey(food.name);
        if (seen.has(nk)) continue;
        seen.add(nk);
        if (!passesFilters(food, filterPrefs) || never.has(nameKey(food.name))) continue;
        const c = classify(food, s.name);
        if (c === "skip" || c === "condiment") continue;
        const cand: Candidate = { food, station: s.name, role: c, hall: m.hall, meal: m.meal };
        (c === "main" ? pool.mains : pool.sides).push(cand);
      }
    if (pool.mains.length + pool.sides.length === 0) continue;
    if (!pools.has(m.meal)) pools.set(m.meal, new Map());
    pools.get(m.meal)!.set(m.hall, pool);
  }

  const order = mealOrder ?? ["breakfast", "lunch", "dinner", "late-knight"];
  const wanted = [...settings.meals].sort((a, b) => idx(order, a) - idx(order, b));
  const meals = wanted.filter((m) => pools.has(m));
  if (meals.length === 0) issues.push({ kind: "no-open-halls" });
  else for (const m of wanted) if (!pools.has(m)) issues.push({ kind: "meal-closed", meal: m });

  const raw = meals.map((m) => MEAL_SHARE[m] ?? 0.3);
  const sum = raw.reduce((a, b) => a + b, 0) || 1;
  const share = Object.fromEntries(meals.map((m, i) => [m, raw[i] / sum]));

  return { goals: input.goals, meals, share, pools, favorites: new Set(input.favorites ?? []), issues };
}

const idx = (arr: string[], v: string) => {
  const i = arr.indexOf(v);
  return i === -1 ? arr.length : i;
};

// ---------- Scoring ----------

const WEIGHT: Record<keyof Macros, number> = { calories: 1.5, protein: 1.3, fat: 1, carbs: 0.8 };
const OUTSIDE_TOLERANCE = 0.08; // aim a bit inside ±10% so rounding doesn't push us out

/** Lower is better. Measures how far a day is from the goals plus small "realistic plate" nudges. */
export function scoreMeals(meals: PlanMeal[], ctx: Context): number {
  const all = meals.flatMap((m) => m.items);
  const t = sumMacros(all);
  let cost = 0;
  for (const k of goalKeys(ctx.goals)) {
    const g = goalValue(ctx.goals, k);
    if (g <= 0) continue;
    const d = (t[k] - g) / g;
    const outside = Math.max(0, Math.abs(d) - OUTSIDE_TOLERANCE);
    cost += WEIGHT[k] * (d * d + 25 * outside * outside);
  }
  // Keep meals roughly in proportion (no 1,800-cal breakfast and a 200-cal dinner).
  const goalCal = ctx.goals.calories || 1;
  for (const m of meals) {
    const share = ctx.share[m.meal];
    if (share === undefined) continue;
    const cal = sumMacros(m.items).calories;
    const d = (cal - share * goalCal) / goalCal;
    cost += 0.6 * d * d;
  }
  // Variety: the same dish at two meals costs a little.
  const seen = new Map<string, number>();
  for (const m of meals)
    for (const n of new Set(m.items.map((i) => nameKey(i.name)))) seen.set(n, (seen.get(n) ?? 0) + 1);
  for (const c of seen.values()) if (c > 1) cost += 0.06 * (c - 1);
  // Realistic plates: one bread, one starch, one sweet, one drink, one fruit per meal.
  for (const m of meals) {
    const kinds = new Map<SideKind, number>();
    for (const i of m.items) {
      if (i.role === "main") continue;
      const k = sideKind(i.name);
      if (k !== "other") kinds.set(k, (kinds.get(k) ?? 0) + 1);
    }
    for (const c of kinds.values()) if (c > 1) cost += 0.08 * (c - 1);
  }
  for (const i of all) {
    if (ctx.favorites.has(nameKey(i.name))) cost -= 0.015;
    cost += 0.004 * Math.abs(i.servings - 1) * 2; // whole servings read more naturally
    cost += 0.002; // simpler plates win ties
  }
  return cost;
}

// ---------- Plate rules ----------

const isSide = (i: PlanItem) => i.role !== "main";

function limits(meal: PlanMeal, ctx: Context) {
  const kept = meal.items.filter((i) => i.locked);
  const keptMains = kept.filter((i) => !isSide(i)).length;
  const keptSides = kept.filter(isSide).length;
  const hasMains = meal.hall ? poolOf(ctx, meal.meal, meal.hall).mains.length > 0 : false;
  return {
    maxMains: Math.max(1, keptMains),
    minMains: keptMains > 0 || !hasMains ? keptMains : 1,
    maxSides: Math.max(hasMains || keptMains ? 3 : 4, keptSides),
    minSides: 1,
  };
}

/** True when a meal is a realistic plate: a main plus 1–3 sides, ≤2 servings of anything, no repeats. */
export function plateIsValid(meal: PlanMeal, ctx: Context): boolean {
  const l = limits(meal, ctx);
  const mains = meal.items.filter((i) => !isSide(i)).length;
  const sides = meal.items.filter(isSide).length;
  if (meal.items.length === 0) return true;
  if (mains > l.maxMains || mains < l.minMains || sides > l.maxSides) return false;
  if (sides < l.minSides && meal.items.some((i) => !i.locked)) return false;
  if (meal.items.some((i) => i.servings > MAX_SERVINGS || i.servings <= 0)) return false;
  return (
    new Set(meal.items.map((i) => i.foodId)).size === meal.items.length &&
    new Set(meal.items.map((i) => nameKey(i.name))).size === meal.items.length
  );
}

export function toPlanItem(c: Candidate, servings: number): PlanItem {
  const n = c.food.nutrition;
  return {
    key: itemKey(c.meal, c.hall, c.food.id),
    foodId: c.food.id,
    name: c.food.name,
    station: c.station,
    role: c.role,
    hall: c.hall,
    meal: c.meal,
    serving: c.food.serving,
    servings,
    locked: false,
    nutrition: { calories: n.calories, protein: n.protein, fat: n.fat, carbs: n.carbs },
  };
}

// ---------- Greedy build ----------

function buildMealAt(
  meal: string,
  hall: string,
  kept: PlanItem[],
  before: PlanMeal[],
  after: PlanMeal[],
  ctx: Context,
  rand: () => number,
): PlanMeal {
  const pool = poolOf(ctx, meal, hall);
  const plate: PlanMeal = { meal, hall, items: [...kept] };
  const score = () => scoreMeals([...before, plate, ...after], ctx) + rand() * 0.004;
  const inPlate = (c: Candidate) =>
    plate.items.some((i) => i.foodId === c.food.id || nameKey(i.name) === nameKey(c.food.name));

  const tryBest = (cands: Candidate[], mustAdd: boolean) => {
    const base = mustAdd ? Infinity : score();
    let best: { item: PlanItem; s: number } | null = null;
    for (const c of cands) {
      if (inPlate(c)) continue;
      for (const sv of SERVING_STEPS) {
        const item = toPlanItem(c, sv);
        plate.items.push(item);
        const s = score();
        plate.items.pop();
        if (s < base && (!best || s < best.s)) best = { item, s };
      }
    }
    if (best) plate.items.push(best.item);
    return !!best;
  };

  const l = limits(plate, ctx);
  if (plate.items.filter((i) => !isSide(i)).length < l.minMains) tryBest(pool.mains, true);
  let sides = plate.items.filter(isSide).length;
  if (sides < 1) {
    if (tryBest(pool.sides, true)) sides++;
  }
  while (sides < l.maxSides && tryBest(pool.sides, false)) sides++;
  return plate;
}

// ---------- Local search ----------

function improve(meals: PlanMeal[], ctx: Context, rand: () => number): PlanMeal[] {
  let cur = meals.map((m) => ({ ...m, items: [...m.items] }));
  let best = scoreMeals(cur, ctx);

  const tryState = (next: PlanMeal[]) => {
    if (!next.every((m) => plateIsValid(m, ctx))) return false;
    const s = scoreMeals(next, ctx);
    if (s < best - 1e-9) {
      cur = next;
      best = s;
      return true;
    }
    return false;
  };
  const withMeal = (mi: number, items: PlanItem[]) => cur.map((m, j) => (j === mi ? { ...m, items } : m));

  // Deterministic coordinate descent: for each free item, the best servings and the best replacement.
  for (let pass = 0; pass < 4; pass++) {
    let changed = false;
    for (let mi = 0; mi < cur.length; mi++) {
      const meal = cur[mi];
      if (!meal.hall) continue;
      const pool = poolOf(ctx, meal.meal, meal.hall);
      for (let ii = 0; ii < cur[mi].items.length; ii++) {
        const item = cur[mi].items[ii];
        if (item.locked) continue;
        const cands = item.role === "main" ? pool.mains : pool.sides;
        for (const sv of SERVING_STEPS) {
          if (sv === item.servings) continue;
          const items = [...cur[mi].items];
          items[ii] = { ...item, servings: sv };
          if (tryState(withMeal(mi, items))) changed = true;
        }
        for (const c of cands) {
          const now = cur[mi].items[ii];
          if (c.food.id === now.foodId || cur[mi].items.some((x) => x.foodId === c.food.id)) continue;
          for (const sv of SERVING_STEPS) {
            const items = [...cur[mi].items];
            items[ii] = toPlanItem(c, sv);
            if (tryState(withMeal(mi, items))) changed = true;
          }
        }
      }
      // Add a side, or drop one.
      for (const c of pool.sides) {
        if (cur[mi].items.some((x) => x.foodId === c.food.id)) continue;
        for (const sv of SERVING_STEPS) if (tryState(withMeal(mi, [...cur[mi].items, toPlanItem(c, sv)]))) changed = true;
      }
      for (let ii = cur[mi].items.length - 1; ii >= 0; ii--) {
        const it = cur[mi].items[ii];
        if (it.locked || it.role === "main") continue;
        if (tryState(withMeal(mi, cur[mi].items.filter((_, j) => j !== ii)))) changed = true;
      }
    }
    if (!changed) break;
  }

  // A few random two-item moves to step out of local minima.
  for (let k = 0; k < 400; k++) {
    const mi = Math.floor(rand() * cur.length);
    const meal = cur[mi];
    if (!meal?.hall) continue;
    const free = meal.items.map((it, i) => ({ it, i })).filter((x) => !x.it.locked);
    if (free.length < 2) continue;
    const a = free[Math.floor(rand() * free.length)];
    const b = free[Math.floor(rand() * free.length)];
    if (a.i === b.i) continue;
    const pool = poolOf(ctx, meal.meal, meal.hall);
    const pick = (role: Role) => {
      const list = role === "main" ? pool.mains : pool.sides;
      return list[Math.floor(rand() * list.length)];
    };
    const ca = pick(a.it.role);
    const sb = SERVING_STEPS[Math.floor(rand() * SERVING_STEPS.length)];
    if (!ca || meal.items.some((x) => x.foodId === ca.food.id)) continue;
    const items = [...meal.items];
    items[a.i] = toPlanItem(ca, SERVING_STEPS[Math.floor(rand() * SERVING_STEPS.length)]);
    items[b.i] = { ...items[b.i], servings: sb };
    tryState(withMeal(mi, items));
  }
  return cur;
}

// ---------- Entry point ----------

export function generatePlan(input: OptimizeInput, mealOrder?: string[]): OptimizeResult {
  const ctx = buildContext(input, mealOrder);
  const seed = input.seed ?? 1;
  const rand = rng(seed);
  const keep = (input.keep ?? []).map((i) => ({ ...i, locked: true }));
  const issues = [...ctx.issues];

  // Kept items for meals that can't be planned still belong in the plan.
  const meals: PlanMeal[] = ctx.meals.map((meal) => ({ meal, hall: null, items: [] }));
  for (let mi = 0; mi < meals.length; mi++) {
    const meal = meals[mi].meal;
    const kept = keep.filter((i) => i.meal === meal);
    const halls = [...(ctx.pools.get(meal)?.keys() ?? [])];
    // A kept item ties the meal to its hall when that hall is open.
    const fixed = kept.find((i) => halls.includes(i.hall))?.hall;
    const options = fixed ? [fixed] : halls;
    let best: { plate: PlanMeal; s: number } | null = null;
    for (const hall of options) {
      const plate = buildMealAt(meal, hall, kept, meals.slice(0, mi), meals.slice(mi + 1), ctx, rand);
      const s = scoreMeals([...meals.slice(0, mi), plate, ...meals.slice(mi + 1)], ctx) + rand() * 0.01;
      if (!best || s < best.s) best = { plate, s };
    }
    meals[mi] = best?.plate ?? { meal, hall: null, items: kept };
    if (meals[mi].hall && !meals[mi].items.some((i) => i.role === "main") && poolOf(ctx, meal, meals[mi].hall!).mains.length === 0)
      issues.push({ kind: "no-main", meal });
  }
  const orphans = keep.filter((i) => !ctx.meals.includes(i.meal));
  for (const o of orphans) {
    let m = meals.find((x) => x.meal === o.meal);
    if (!m) meals.push((m = { meal: o.meal, hall: o.hall, items: [] }));
    m.items.push(o);
  }

  const improved = improve(meals, ctx, rand).map((m) => ({
    ...m,
    items: m.items.map((i) => ({ ...i, locked: keep.some((k) => k.key === i.key) ? keepLocked(input.keep!, i.key) : false })),
  }));
  const macros = planTotals({ meals: improved });
  return {
    plan: {
      date: input.date,
      seed,
      generatedAt: input.now ?? "",
      meals: improved,
      issues,
    },
    totals: macros,
    gaps: gaps(input.goals, macros),
  };
}

/** Kept items keep their own lock flag (eaten-but-unlocked items stay unlocked). */
function keepLocked(keep: PlanItem[], key: string) {
  return keep.find((k) => k.key === key)?.locked ?? false;
}

export function planTotals(plan: Pick<Plan, "meals">): Macros {
  const t = sumMacros(plan.meals.flatMap((m) => m.items));
  return { calories: t.calories, protein: t.protein, fat: t.fat, carbs: t.carbs };
}
