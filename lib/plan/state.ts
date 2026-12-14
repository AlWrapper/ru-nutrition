// Pure updates to PlanData. The UI calls these through lib/plan/hooks.ts.
import { nameKey } from "./optimize";
import type { NamedItem, PlanData } from "./storage";
import type { Goals, LogEntry, Plan, PlanItem, PlanSettings } from "./types";

export function setGoals(d: PlanData, goals: Goals, settings: PlanSettings): PlanData {
  return { ...d, goals, settings };
}

export function savePlan(d: PlanData, plan: Plan): PlanData {
  return { ...d, plans: { ...d.plans, [plan.date]: plan } };
}

function mapPlan(d: PlanData, date: string, fn: (p: Plan) => Plan): PlanData {
  const p = d.plans[date];
  return p ? savePlan(d, fn(p)) : d;
}

export function updatePlanItem(d: PlanData, date: string, key: string, patch: Partial<Pick<PlanItem, "servings" | "locked">>): PlanData {
  let next = mapPlan(d, date, (p) => ({
    ...p,
    meals: p.meals.map((m) => ({ ...m, items: m.items.map((i) => (i.key === key ? { ...i, ...patch } : i)) })),
  }));
  // Eaten items follow their servings.
  if (patch.servings !== undefined)
    next = mapLogs(next, date, (l) => l.map((e) => (e.planItemKey === key ? { ...e, servings: patch.servings! } : e)));
  return next;
}

export function replacePlanItem(d: PlanData, date: string, key: string, item: PlanItem): PlanData {
  const next = mapPlan(d, date, (p) => ({
    ...p,
    meals: p.meals.map((m) => ({ ...m, items: m.items.map((i) => (i.key === key ? item : i)) })),
  }));
  return mapLogs(next, date, (l) => l.filter((e) => e.planItemKey !== key));
}

export function removePlanItem(d: PlanData, date: string, key: string): PlanData {
  const next = mapPlan(d, date, (p) => ({
    ...p,
    meals: p.meals.map((m) => ({ ...m, items: m.items.filter((i) => i.key !== key) })),
  }));
  return mapLogs(next, date, (l) => l.filter((e) => e.planItemKey !== key));
}

/** Adds an item by hand to its meal (creating the meal if the plan doesn't have it). */
export function addPlanItem(d: PlanData, date: string, item: PlanItem, emptyPlan: () => Plan): PlanData {
  const p = d.plans[date] ?? emptyPlan();
  const meals = p.meals.some((m) => m.meal === item.meal)
    ? p.meals.map((m) =>
        m.meal !== item.meal
          ? m
          : m.items.some((i) => i.key === item.key)
            ? { ...m, items: m.items.map((i) => (i.key === item.key ? { ...i, servings: Math.min(2, i.servings + 1) } : i)) }
            : { ...m, items: [...m.items, item] },
      )
    : [...p.meals, { meal: item.meal, hall: item.hall, items: [item] }];
  return savePlan(d, { ...p, meals });
}

// ---------- Log ----------

function mapLogs(d: PlanData, date: string, fn: (l: LogEntry[]) => LogEntry[]): PlanData {
  const cur = d.logs[date] ?? [];
  const next = fn(cur);
  if (next === cur) return d;
  const logs = { ...d.logs };
  if (next.length) logs[date] = next;
  else delete logs[date];
  return { ...d, logs };
}

export function addLog(d: PlanData, entry: LogEntry): PlanData {
  return mapLogs(d, entry.date, (l) => [...l, entry]);
}

export function removeLog(d: PlanData, date: string, id: string): PlanData {
  return mapLogs(d, date, (l) => l.filter((e) => e.id !== id));
}

export const eatenKeys = (d: PlanData, date: string) =>
  new Set((d.logs[date] ?? []).map((e) => e.planItemKey).filter((k): k is string => !!k));

/** Checks a plan item off as eaten, or un-checks it. */
export function toggleEaten(d: PlanData, date: string, item: PlanItem, where: string, id: string, at: string): PlanData {
  if (eatenKeys(d, date).has(item.key)) return mapLogs(d, date, (l) => l.filter((e) => e.planItemKey !== item.key));
  return addLog(d, {
    id,
    date,
    name: item.name,
    servings: item.servings,
    nutrition: item.nutrition,
    source: "plan",
    planItemKey: item.key,
    where,
    at,
  });
}

// ---------- Favorites & never ----------

function toggleIn(list: NamedItem[], name: string): NamedItem[] {
  const key = nameKey(name);
  return list.some((x) => x.key === key) ? list.filter((x) => x.key !== key) : [...list, { key, name }];
}

export function toggleFavorite(d: PlanData, name: string): PlanData {
  const key = nameKey(name);
  return { ...d, favorites: toggleIn(d.favorites, name), never: d.never.filter((x) => x.key !== key) };
}

export function toggleNever(d: PlanData, name: string): PlanData {
  const key = nameKey(name);
  return { ...d, never: toggleIn(d.never, name), favorites: d.favorites.filter((x) => x.key !== key) };
}

/** Items to carry over on Regenerate: locked ones, plus anything already eaten. */
export function keptItems(d: PlanData, date: string): PlanItem[] {
  const eaten = eatenKeys(d, date);
  return (d.plans[date]?.meals ?? []).flatMap((m) => m.items.filter((i) => i.locked || eaten.has(i.key)));
}
