import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { classify } from "../lib/plan/classify";
import { buildContext, generatePlan, nameKey, plateIsValid, type MenuSource, type OptimizeInput } from "../lib/plan/optimize";
import { swapOptions } from "../lib/plan/swap";
import type { Goals, PlanSettings } from "../lib/plan/types";
import type { FoodItem, Station } from "../lib/types";

// Real menus (Busch + Livingston, Dec 16 2026), trimmed to the fields the planner reads.
const REAL = JSON.parse(readFileSync(path.join(__dirname, "fixtures", "menus-2026-12-16.json"), "utf8")) as MenuSource[];

const HALLS = ["busch-dining-hall", "livingston-dining-commons"];
const ALL: PlanSettings = {
  vegan: false,
  vegetarian: false,
  noGluten: false,
  exclude: [],
  halls: HALLS,
  meals: ["breakfast", "lunch", "dinner"],
};
const GOALS: Goals = { calories: 2200, protein: 140, fat: 70, carbs: null };

const run = (over: Partial<OptimizeInput> = {}) =>
  generatePlan({ date: "2026-12-16", goals: GOALS, settings: ALL, menus: REAL, seed: 1, ...over });

const allItems = (r: ReturnType<typeof run>) => r.plan.meals.flatMap((m) => m.items);

const foodsById = new Map<number, { food: FoodItem; station: string }>();
for (const m of REAL) for (const s of m.stations) for (const f of s.items) foodsById.set(f.id, { food: f, station: s.name });

// ---------- Small synthetic menus for edge cases ----------
let nextId = 1;
function food(name: string, cal: number, p: number, f: number, c: number, extra: Partial<FoodItem> = {}): FoodItem {
  return {
    id: nextId++,
    name,
    description: null,
    serving: "1 each",
    hasNutrition: true,
    nutrition: {
      calories: cal, protein: p, fat: f, carbs: c, satFat: null, transFat: null, cholesterol: null, fiber: null,
      sugar: null, addedSugar: null, sodium: null, potassium: null, calcium: null, iron: null,
    },
    sizes: [],
    allergens: [],
    vegan: false,
    vegetarian: false,
    carbon: null,
    ingredients: null,
    gluten: null,
    glutenMatches: [],
    ...extra,
  };
}
const menu = (hall: string, meal: string, stations: Station[], status: MenuSource["status"] = "open"): MenuSource => ({
  hall,
  meal,
  status,
  stations,
});

describe("generatePlan on real menus", () => {
  it("lands every goal within ±10%", () => {
    for (const goals of [
      GOALS,
      { calories: 1800, protein: 110, fat: 60, carbs: 190 },
      { calories: 2800, protein: 180, fat: 95, carbs: null },
    ]) {
      const r = run({ goals });
      for (const g of r.gaps) expect(Math.abs(g.pctOff), `${g.key} for ${JSON.stringify(goals)}`).toBeLessThanOrEqual(0.1);
      expect(r.gaps.every((g) => g.within)).toBe(true);
    }
  });

  it("builds realistic plates: a main, 1–3 sides, ≤2 servings, no condiments, no repeats", () => {
    const r = run();
    const ctx = buildContext({ date: "2026-12-16", goals: GOALS, settings: ALL, menus: REAL });
    expect(r.plan.meals.map((m) => m.meal)).toEqual(["breakfast", "lunch", "dinner"]);
    for (const m of r.plan.meals) {
      expect(m.items.filter((i) => i.role === "main")).toHaveLength(1);
      const sides = m.items.filter((i) => i.role !== "main").length;
      expect(sides).toBeGreaterThanOrEqual(1);
      expect(sides).toBeLessThanOrEqual(3);
      expect(plateIsValid(m, ctx)).toBe(true);
      for (const i of m.items) {
        expect([0.5, 1, 1.5, 2]).toContain(i.servings);
        expect(i.hall).toBe(m.hall);
        const src = foodsById.get(i.foodId)!;
        expect(["main", "side", "produce"]).toContain(classify(src.food, i.station));
      }
    }
  });

  it("varies dishes across meals", () => {
    const names = allItems(run()).map((i) => nameKey(i.name));
    expect(new Set(names).size).toBe(names.length);
  });

  it("is repeatable for the same seed and varies with another", () => {
    const a = run({ seed: 42 });
    const b = run({ seed: 42 });
    expect(a.plan).toEqual(b.plan);
    const others = [1, 2, 3, 4, 5].map((seed) => allItems(run({ seed })).map((i) => i.key).join());
    expect(new Set(others).size).toBeGreaterThan(1);
  });

  it("respects diet filters and allergens", () => {
    const vegan = allItems(run({ settings: { ...ALL, vegan: true } }));
    expect(vegan.length).toBeGreaterThan(0);
    for (const i of vegan) expect(foodsById.get(i.foodId)!.food.vegan).toBe(true);

    const noMilk = allItems(run({ settings: { ...ALL, exclude: ["milk", "egg"] } }));
    for (const i of noMilk) {
      const a = foodsById.get(i.foodId)!.food.allergens;
      expect(a).not.toContain("milk");
      expect(a).not.toContain("egg");
    }
  });

  it("never suggests excluded items and only uses the chosen halls and meals", () => {
    const first = allItems(run());
    const never = first.map((i) => nameKey(i.name));
    const second = allItems(run({ never }));
    for (const i of second) expect(never).not.toContain(nameKey(i.name));

    const r = run({ settings: { ...ALL, halls: ["livingston-dining-commons"], meals: ["lunch", "dinner"] } });
    expect(r.plan.meals.map((m) => m.meal)).toEqual(["lunch", "dinner"]);
    for (const i of allItems(r)) expect(i.hall).toBe("livingston-dining-commons");
  });

  it("favors favorites", () => {
    const base = allItems(run());
    // Pick a main the plan didn't use and favorite it.
    const dinnerMains = buildContext({ date: "2026-12-16", goals: GOALS, settings: ALL, menus: REAL })
      .pools.get("dinner")!
      .get(base.find((i) => i.meal === "dinner")!.hall)!.mains;
    const fav = dinnerMains.find((c) => !base.some((i) => i.foodId === c.food.id))!;
    const counts = [1, 2, 3, 4, 5, 6].map(
      (seed) => allItems(run({ seed, favorites: [nameKey(fav.food.name)] })).filter((i) => i.foodId === fav.food.id).length,
    );
    const without = [1, 2, 3, 4, 5, 6].map((seed) => allItems(run({ seed })).filter((i) => i.foodId === fav.food.id).length);
    expect(counts.reduce((a, b) => a + b, 0)).toBeGreaterThanOrEqual(without.reduce((a, b) => a + b, 0));
  });

  it("keeps locked items and their servings when regenerating", () => {
    const first = run();
    const lunchMain = first.plan.meals.find((m) => m.meal === "lunch")!.items.find((i) => i.role === "main")!;
    const locked = { ...lunchMain, servings: 2, locked: true };
    const again = run({ seed: 99, keep: [locked] });
    const kept = allItems(again).find((i) => i.key === locked.key);
    expect(kept).toMatchObject({ servings: 2, locked: true, foodId: locked.foodId });
    const lunch = again.plan.meals.find((m) => m.meal === "lunch")!;
    expect(lunch.hall).toBe(locked.hall);
    expect(lunch.items.filter((i) => i.role === "main")).toHaveLength(1);
    // Everything else is unlocked.
    expect(allItems(again).filter((i) => i.locked)).toHaveLength(1);
  });

  it("keeps an eaten (unlocked) item without locking it", () => {
    const first = run();
    const item = first.plan.meals[0].items[1];
    const again = run({ seed: 5, keep: [item] });
    expect(allItems(again).find((i) => i.key === item.key)).toMatchObject({ locked: false, servings: item.servings });
  });

  it("gets as close as it can to impossible goals and says how far off", () => {
    const r = run({ goals: { calories: 2000, protein: 380, fat: 60, carbs: null }, settings: { ...ALL, vegan: true } });
    const protein = r.gaps.find((g) => g.key === "protein")!;
    expect(protein.within).toBe(false);
    expect(protein.pctOff).toBeLessThan(-0.1);
    expect(protein.pctOff).toBeCloseTo((protein.actual - 380) / 380, 6);
    expect(allItems(r).length).toBeGreaterThan(0);
  });

  it("runs fast enough for a phone", () => {
    const t0 = performance.now();
    run({ seed: 3 });
    expect(performance.now() - t0).toBeLessThan(2000);
  });
});

describe("generatePlan edge cases", () => {
  it("returns an empty plan with an issue when every hall is closed", () => {
    const r = generatePlan({
      date: "2026-12-25",
      goals: GOALS,
      settings: { ...ALL, halls: ["a"] },
      menus: [menu("a", "lunch", [{ name: "Entrees", items: [food("Chicken", 300, 30, 10, 5)] }], "closed")],
    });
    expect(r.plan.meals).toEqual([]);
    expect(r.plan.issues).toEqual([{ kind: "no-open-halls" }]);
    expect(r.gaps.every((g) => g.actual === 0 && !g.within)).toBe(true);
  });

  it("handles no menus at all", () => {
    const r = generatePlan({ date: "2026-12-25", goals: GOALS, settings: ALL, menus: [] });
    expect(r.plan.meals).toEqual([]);
    expect(r.plan.issues[0].kind).toBe("no-open-halls");
  });

  it("notes a meal none of the user's halls serve", () => {
    const r = generatePlan({
      date: "2026-12-20",
      goals: GOALS,
      settings: { ...ALL, halls: ["a"] },
      menus: [
        menu("a", "dinner", [
          { name: "Entrees", items: [food("Roast Chicken", 400, 40, 15, 5)] },
          { name: "Sides", items: [food("Rice Pilaf", 200, 4, 3, 40)] },
        ]),
      ],
    });
    expect(r.plan.meals.map((m) => m.meal)).toEqual(["dinner"]);
    expect(r.plan.issues).toEqual([
      { kind: "meal-closed", meal: "breakfast" },
      { kind: "meal-closed", meal: "lunch" },
    ]);
  });

  it("ignores condiments, garnishes and placeholders even when they'd help the numbers", () => {
    const r = generatePlan({
      date: "2026-12-20",
      goals: { calories: 900, protein: 40, fat: 60, carbs: null },
      settings: { ...ALL, halls: ["a"], meals: ["dinner"] },
      menus: [
        menu("a", "dinner", [
          { name: "Entrees", items: [food("Baked Chicken", 300, 35, 8, 2)] },
          { name: "Sides", items: [food("Green Beans", 40, 2, 0, 8)] },
          { name: "Salad Dressing", items: [food("Ranch Dressing", 150, 0, 16, 1)] },
          { name: "Accompaniments", items: [food("Canola Oil", 240, 0, 27, 0)] },
          { name: "CTO Master", items: [food("Build Your Own Quesadilla", 0, 0, 0, 0)] },
        ]),
      ],
    });
    expect(allItems(r).map((i) => i.name).sort()).toEqual(["Baked Chicken", "Green Beans"]);
    expect(r.gaps.find((g) => g.key === "fat")!.within).toBe(false);
  });

  it("plans sides only when nothing fits as a main, and says so", () => {
    const r = generatePlan({
      date: "2026-12-20",
      goals: { calories: 600, protein: 20, fat: 15, carbs: null },
      settings: { ...ALL, halls: ["a"], meals: ["lunch"], vegan: true },
      menus: [
        menu("a", "lunch", [
          { name: "Entrees", items: [food("Beef Stew", 400, 30, 15, 20)] },
          { name: "Sides", items: [food("Rice", 200, 4, 1, 44, { vegan: true }), food("Black Beans", 120, 7, 1, 20, { vegan: true })] },
        ]),
      ],
    });
    expect(allItems(r).every((i) => i.role !== "main")).toBe(true);
    expect(allItems(r).length).toBeGreaterThan(0);
    expect(r.plan.issues).toContainEqual({ kind: "no-main", meal: "lunch" });
  });
});

describe("swapOptions", () => {
  const input = { date: "2026-12-16", goals: GOALS, settings: ALL, menus: REAL };

  it("offers up to 5 same-role alternatives from the same hall, best fit first", () => {
    const { plan } = run();
    const main = plan.meals[1].items.find((i) => i.role === "main")!;
    const opts = swapOptions(input, plan, main.key);
    expect(opts.length).toBeGreaterThanOrEqual(3);
    expect(opts.length).toBeLessThanOrEqual(5);
    for (const o of opts) {
      expect(o.item.role).toBe("main");
      expect(o.item.hall).toBe(main.hall);
      expect(o.item.meal).toBe(main.meal);
      expect(o.item.foodId).not.toBe(main.foodId);
    }
    for (let i = 1; i < opts.length; i++) expect(opts[i].score).toBeGreaterThanOrEqual(opts[i - 1].score);
  });

  it("respects filters and never-suggest", () => {
    const { plan } = run();
    const side = plan.meals[2].items.find((i) => i.role !== "main")!;
    const first = swapOptions(input, plan, side.key);
    const never = first.slice(0, 2).map((o) => nameKey(o.item.name));
    const second = swapOptions({ ...input, never }, plan, side.key);
    for (const o of second) expect(never).not.toContain(nameKey(o.item.name));
    const veg = swapOptions({ ...input, settings: { ...ALL, vegetarian: true } }, plan, side.key);
    for (const o of veg) expect(foodsById.get(o.item.foodId)!.food.vegetarian).toBe(true);
  });

  it("returns nothing for an unknown item", () => {
    expect(swapOptions(input, run().plan, "nope")).toEqual([]);
  });
});
