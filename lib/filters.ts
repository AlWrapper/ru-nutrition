import { proteinPer100Cal } from "./normalize";
import type { Prefs, SortKey } from "./store";
import type { FoodItem, Nutrition, Station } from "./types";

export function passesFilters(item: FoodItem, prefs: Prefs): boolean {
  if (prefs.vegan && !item.vegan) return false;
  if (prefs.vegetarian && !item.vegetarian) return false;
  if (prefs.noGluten && item.gluten !== null) return false;
  if (prefs.exclude.some((a) => item.allergens.includes(a))) return false;
  return true;
}

export const activeFilterCount = (p: Prefs) =>
  Number(p.vegan) + Number(p.vegetarian) + Number(p.noGluten) + p.exclude.length;

/** Sort with missing values always last. */
function byValue(get: (i: FoodItem) => number | null, dir: 1 | -1) {
  return (a: FoodItem, b: FoodItem) => {
    const x = get(a);
    const y = get(b);
    if (x === null && y === null) return 0;
    if (x === null) return 1;
    if (y === null) return -1;
    return (x - y) * dir;
  };
}

const SORTERS: Record<Exclude<SortKey, "menu">, (a: FoodItem, b: FoodItem) => number> = {
  "cal-asc": byValue((i) => i.nutrition.calories, 1),
  "cal-desc": byValue((i) => i.nutrition.calories, -1),
  protein: byValue((i) => i.nutrition.protein, -1),
  // Tiny garnishes (5 cal, 1 g protein) would otherwise top this list, so they rank last.
  "protein-per-cal": byValue(
    (i) => ((i.nutrition.calories ?? 0) >= MIN_CAL_FOR_RATIO ? proteinPer100Cal(i.nutrition) : null),
    -1,
  ),
};

export const MIN_CAL_FOR_RATIO = 50;

export const SORT_LABELS: Record<SortKey, string> = {
  menu: "Menu order",
  "cal-asc": "Calories: low to high",
  "cal-desc": "Calories: high to low",
  protein: "Most protein",
  "protein-per-cal": "Protein per 100 cal",
};

export type View =
  | { kind: "stations"; stations: Station[] }
  | { kind: "flat"; items: { item: FoodItem; station: string }[] };

export function buildView(stations: Station[], prefs: Prefs): { view: View; shown: number; total: number } {
  const total = stations.reduce((n, s) => n + s.items.length, 0);
  if (prefs.sort === "menu") {
    const filtered = stations
      .map((s) => ({ ...s, items: s.items.filter((i) => passesFilters(i, prefs)) }))
      .filter((s) => s.items.length > 0);
    return { view: { kind: "stations", stations: filtered }, shown: filtered.reduce((n, s) => n + s.items.length, 0), total };
  }
  const items = stations
    .flatMap((s) => s.items.map((item) => ({ item, station: s.name })))
    .filter((x) => passesFilters(x.item, prefs))
    .sort((a, b) => SORTERS[prefs.sort as Exclude<SortKey, "menu">](a.item, b.item));
  return { view: { kind: "flat", items }, shown: items.length, total };
}

export type Totals = Record<"calories" | "protein" | "carbs" | "fat" | "fiber" | "sugar" | "sodium", number> & {
  missing: number;
};

export function plateTotals(items: { qty: number; nutrition: Nutrition }[]): Totals {
  const t: Totals = { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0, sugar: 0, sodium: 0, missing: 0 };
  for (const { qty, nutrition: n } of items) {
    let missing = false;
    for (const k of ["calories", "protein", "carbs", "fat", "fiber", "sugar", "sodium"] as const) {
      const v = n[k];
      if (v === null) missing = true;
      else t[k] += v * qty;
    }
    if (missing) t.missing += 1;
  }
  return t;
}

/** Display a number: "—" for missing, whole numbers for most, one decimal for small values. */
export function fmt(v: number | null | undefined, unit = ""): string {
  if (v === null || v === undefined) return "—";
  const r = Math.abs(v) < 10 && !Number.isInteger(v) ? Math.round(v * 10) / 10 : Math.round(v);
  return `${r}${unit}`;
}
