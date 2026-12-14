// "Swap": alternatives for one plan item that keep the day's totals close, best fit first.
import { buildContext, nameKey, planTotals, scoreMeals, toPlanItem, type OptimizeInput } from "./optimize";
import type { Macros, Plan, PlanItem } from "./types";
import { SERVING_STEPS } from "./types";

export type SwapOption = {
  item: PlanItem;
  /** Change to the day's totals compared with the current plan. */
  delta: Macros;
  score: number;
};

export function swapOptions(
  input: Omit<OptimizeInput, "keep" | "seed">,
  plan: Plan,
  key: string,
  limit = 5,
  mealOrder?: string[],
): SwapOption[] {
  const ctx = buildContext({ ...input }, mealOrder);
  const mi = plan.meals.findIndex((m) => m.items.some((i) => i.key === key));
  if (mi === -1) return [];
  const meal = plan.meals[mi];
  const current = meal.items.find((i) => i.key === key)!;
  const pool = ctx.pools.get(meal.meal)?.get(current.hall);
  if (!pool) return [];
  const cands = current.role === "main" ? pool.mains : pool.sides;
  const before = planTotals(plan);
  const taken = new Set(meal.items.filter((i) => i.key !== key).map((i) => nameKey(i.name)));

  const out: SwapOption[] = [];
  for (const c of cands) {
    const nk = nameKey(c.food.name);
    if (nk === nameKey(current.name) || taken.has(nk)) continue;
    let best: SwapOption | null = null;
    for (const sv of SERVING_STEPS) {
      const item = { ...toPlanItem(c, sv), locked: current.locked };
      const meals = plan.meals.map((m, j) =>
        j === mi ? { ...m, items: m.items.map((i) => (i.key === key ? item : i)) } : m,
      );
      const score = scoreMeals(meals, ctx);
      if (!best || score < best.score) {
        const after = planTotals({ meals });
        best = {
          item,
          score,
          delta: {
            calories: after.calories - before.calories,
            protein: after.protein - before.protein,
            fat: after.fat - before.fat,
            carbs: after.carbs - before.carbs,
          },
        };
      }
    }
    if (best) out.push(best);
  }
  return out.sort((a, b) => a.score - b.score).slice(0, limit);
}
