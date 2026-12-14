import { describe, expect, it } from "vitest";
import {
  addLog,
  addPlanItem,
  eatenKeys,
  keptItems,
  removeLog,
  removePlanItem,
  replacePlanItem,
  savePlan,
  toggleEaten,
  toggleFavorite,
  toggleNever,
  updatePlanItem,
} from "../lib/plan/state";
import { emptyData } from "../lib/plan/storage";
import { averageIntake, gaps, lastNDays, logTotals, remaining, sumMacros, toGoText } from "../lib/plan/totals";
import type { Goals, LogEntry, Plan, PlanItem } from "../lib/plan/types";

const goals: Goals = { calories: 2000, protein: 120, fat: 70, carbs: null };

const item = (key: string, cal: number, p: number, extra: Partial<PlanItem> = {}): PlanItem => ({
  key,
  foodId: Number(key.replace(/\D/g, "")) || 1,
  name: `Food ${key}`,
  station: "Entrees",
  role: "main",
  hall: "busch-dining-hall",
  meal: "lunch",
  serving: "6 oz",
  servings: 1,
  locked: false,
  nutrition: { calories: cal, protein: p, fat: 10, carbs: 20 },
  ...extra,
});

const entry = (id: string, date: string, cal: number | null, p: number | null, servings = 1): LogEntry => ({
  id,
  date,
  name: id,
  servings,
  nutrition: { calories: cal, protein: p, fat: 5, carbs: null },
  source: "custom",
  at: "2026-12-16T12:00:00Z",
});

const plan = (items: PlanItem[]): Plan => ({
  date: "2026-12-16",
  seed: 1,
  generatedAt: "",
  meals: [{ meal: "lunch", hall: "busch-dining-hall", items }],
  issues: [],
});

describe("totals", () => {
  it("multiplies by servings, including halves", () => {
    const t = sumMacros([
      { servings: 1.5, nutrition: { calories: 200, protein: 20, fat: 10, carbs: 5 } },
      { servings: 0.5, nutrition: { calories: 100, protein: 9, fat: 3, carbs: 11 } },
    ]);
    expect(t).toEqual({ calories: 350, protein: 34.5, fat: 16.5, carbs: 13, missing: 0 });
  });

  it("treats missing values as 0 and counts them", () => {
    const t = logTotals([entry("a", "d", 300, null), entry("b", "d", null, 10, 2)]);
    expect(t.calories).toBe(300);
    expect(t.protein).toBe(20);
    expect(t.missing).toBe(2);
  });

  it("reports what's left, never negative, and going over separately", () => {
    const r = remaining(goals, { calories: 2150, protein: 75, fat: 70, carbs: 0 });
    expect(r.find((x) => x.key === "calories")).toMatchObject({ left: 0, over: 150 });
    expect(r.find((x) => x.key === "protein")).toMatchObject({ left: 45, over: 0 });
    expect(r.map((x) => x.key)).toEqual(["calories", "protein", "fat"]);
    expect(toGoText(r.find((x) => x.key === "protein")!)).toBe("~45 g protein to go");
    expect(toGoText(r.find((x) => x.key === "calories")!)).toBe("Calorie goal reached");
  });

  it("includes carbs only when there's a carb goal", () => {
    expect(gaps({ ...goals, carbs: 200 }, { calories: 2000, protein: 120, fat: 70, carbs: 230 }).map((g) => [g.key, g.within])).toEqual([
      ["calories", true],
      ["protein", true],
      ["fat", true],
      ["carbs", false],
    ]);
  });

  it("averages the week over logged days only", () => {
    const logs = {
      "2026-12-10": [entry("a", "2026-12-10", 1800, 100)],
      "2026-12-12": [entry("b", "2026-12-12", 2200, 140)],
      "2026-12-01": [entry("old", "2026-12-01", 9999, 999)],
    };
    const days = lastNDays(logs, "2026-12-13", 7);
    expect(days.map((d) => d.date)).toEqual([
      "2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11", "2026-12-12", "2026-12-13",
    ]);
    const { avg, daysLogged } = averageIntake(days);
    expect(daysLogged).toBe(2);
    expect(avg.calories).toBe(2000);
    expect(avg.protein).toBe(120);
    expect(averageIntake(lastNDays({}, "2026-12-13")).daysLogged).toBe(0);
  });
});

describe("plan + log state", () => {
  const D = "2026-12-16";

  it("checking a plan item logs it; un-checking removes it", () => {
    const a = item("a1", 500, 40);
    let d = savePlan(emptyData(), plan([a]));
    d = toggleEaten(d, D, a, "Busch · Lunch", "log1", "t");
    expect(d.logs[D]).toHaveLength(1);
    expect(d.logs[D][0]).toMatchObject({ planItemKey: "a1", servings: 1, source: "plan", where: "Busch · Lunch" });
    expect(eatenKeys(d, D).has("a1")).toBe(true);
    d = toggleEaten(d, D, a, "", "log2", "t");
    expect(d.logs[D]).toBeUndefined();
  });

  it("servings changes follow through to an eaten item's log entry", () => {
    const a = item("a1", 500, 40);
    let d = toggleEaten(savePlan(emptyData(), plan([a])), D, a, "", "l", "t");
    d = updatePlanItem(d, D, "a1", { servings: 1.5 });
    expect(d.plans[D].meals[0].items[0].servings).toBe(1.5);
    expect(logTotals(d.logs[D]).calories).toBe(750);
  });

  it("removing or swapping a plan item drops its check mark", () => {
    const a = item("a1", 500, 40);
    let d = toggleEaten(savePlan(emptyData(), plan([a, item("b2", 100, 2, { role: "side" })])), D, a, "", "l", "t");
    d = addLog(d, entry("custom", D, 200, 5));
    expect(removePlanItem(d, D, "a1").logs[D].map((e) => e.id)).toEqual(["custom"]);
    const swapped = replacePlanItem(d, D, "a1", item("c3", 450, 35));
    expect(swapped.plans[D].meals[0].items.map((i) => i.key)).toEqual(["c3", "b2"]);
    expect(swapped.logs[D].map((e) => e.id)).toEqual(["custom"]);
  });

  it("adds food by hand, to a new meal if needed, and bumps servings for a repeat", () => {
    const empty = () => ({ date: D, seed: 0, generatedAt: "", meals: [], issues: [] });
    let d = addPlanItem(emptyData(), D, item("a1", 300, 20, { meal: "dinner", manual: true }), empty);
    expect(d.plans[D].meals).toHaveLength(1);
    d = addPlanItem(d, D, item("a1", 300, 20, { meal: "dinner" }), empty);
    expect(d.plans[D].meals[0].items[0].servings).toBe(2);
    d = addPlanItem(d, D, item("a1", 300, 20, { meal: "dinner" }), empty);
    expect(d.plans[D].meals[0].items[0].servings).toBe(2);
  });

  it("removes custom log entries", () => {
    let d = addLog(emptyData(), entry("x", D, 100, 1));
    d = addLog(d, entry("y", D, 100, 1));
    d = removeLog(d, D, "x");
    expect(d.logs[D].map((e) => e.id)).toEqual(["y"]);
  });

  it("keeps locked and eaten items on regenerate", () => {
    const a = item("a1", 500, 40, { locked: true });
    const b = item("b2", 100, 5, { role: "side" });
    const c = item("c3", 100, 5, { role: "side" });
    let d = savePlan(emptyData(), plan([a, b, c]));
    d = toggleEaten(d, D, b, "", "l", "t");
    expect(keptItems(d, D).map((i) => i.key)).toEqual(["a1", "b2"]);
  });

  it("favorite and never-suggest are exclusive", () => {
    let d = toggleFavorite(emptyData(), "Rotisserie Chicken");
    expect(d.favorites).toEqual([{ key: "rotisserie chicken", name: "Rotisserie Chicken" }]);
    d = toggleNever(d, "Rotisserie Chicken");
    expect(d.favorites).toEqual([]);
    expect(d.never.map((x) => x.key)).toEqual(["rotisserie chicken"]);
    d = toggleNever(d, "Rotisserie Chicken");
    expect(d.never).toEqual([]);
  });
});
