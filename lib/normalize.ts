// Turns raw Nutrislice API responses into this site's own format (see lib/types.ts).
import type {
  CarbonFootprint,
  FoodItem,
  GlutenReason,
  MenuStatus,
  Nutrition,
  ServingSize,
  Station,
} from "./types";

// ---- Raw Nutrislice shapes (only the fields we use) ----

type RawNutrition = Partial<Record<string, number | null>>;

type RawIcon = { slug?: string | null; name?: string | null; behavior?: number | null };

export type RawFood = {
  id: number;
  name?: string | null;
  description?: string | null;
  ingredients?: string | null;
  has_nutrition_info?: boolean;
  rounded_nutrition_info?: RawNutrition | null;
  serving_size_info?: { serving_size_amount?: string | null; serving_size_unit?: string | null } | null;
  food_sizes?: {
    name?: string | null;
    serving_size_amount?: string | null;
    serving_size_unit?: string | null;
    has_nutrition_info?: boolean;
    nutrition_info?: RawNutrition | null;
  }[] | null;
  icons?: { food_icons?: RawIcon[] | null } | null;
};

export type RawMenuItem = {
  position?: number;
  is_station_header?: boolean;
  is_section_title?: boolean;
  text?: string | null;
  station_id?: number | null;
  menu_id?: number | null;
  food?: RawFood | null;
};

export type RawDay = { date: string; menu_items?: RawMenuItem[] | null };

// ---- Nutrition ----

function num(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}

export function normalizeNutrition(raw: RawNutrition | null | undefined): Nutrition {
  const r = raw ?? {};
  return {
    calories: num(r.calories),
    protein: num(r.g_protein),
    carbs: num(r.g_carbs),
    fat: num(r.g_fat),
    satFat: num(r.g_saturated_fat),
    transFat: num(r.g_trans_fat),
    cholesterol: num(r.mg_cholesterol),
    fiber: num(r.g_fiber),
    sugar: num(r.g_sugar),
    addedSugar: num(r.g_added_sugar),
    sodium: num(r.mg_sodium),
    potassium: num(r.mg_potassium),
    calcium: num(r.mg_calcium),
    iron: num(r.mg_iron),
  };
}

export function hasAnyNutrition(n: Nutrition): boolean {
  return Object.values(n).some((v) => v !== null);
}

export function proteinPer100Cal(n: Pick<Nutrition, "protein" | "calories">): number | null {
  if (n.protein === null || n.calories === null || n.calories <= 0) return null;
  return (n.protein / n.calories) * 100;
}

const UNIT_NAMES: Record<string, string> = { ozl: "fl oz", ea: "each" };

export function servingLabel(amount?: string | null, unit?: string | null): string | null {
  const a = (amount ?? "").trim();
  const u = (unit ?? "").trim();
  if (!a && !u) return null;
  return [a, UNIT_NAMES[u] ?? u].filter(Boolean).join(" ");
}

// ---- Gluten ingredient scan ----

// Ingredient words that mean gluten (or very likely gluten). Not a guarantee either way.
const GLUTEN_PATTERNS: [RegExp, string][] = [
  [/(?<!BUCK)WHEAT/, "wheat"],
  [/\bBARLEY\b/, "barley"],
  [/\bRYE\b/, "rye"],
  [/\bMALT(?!ODEXTRIN|OL\b|ITOL|OSE)\w*/, "malt"],
  [/\bTRITICALE\b/, "triticale"],
  [/\bSPELT\b/, "spelt"],
  [/\bFARRO\b/, "farro"],
  [/\bSEMOLINA\b/, "semolina"],
  [/\bDURUM\b/, "durum"],
  [/\bCOUSCOUS\b/, "couscous"],
  [/\bSEITAN\b/, "seitan"],
  [/\bBULGU?R\b/, "bulgur"],
  [/\bBREWER'?S YEAST\b/, "brewer's yeast"],
  [/\bEINKORN\b/, "einkorn"],
  [/\bKAMUT\b/, "kamut"],
  [/\bGRAHAM\b/, "graham"],
  [/\bPANKO\b/, "panko"],
  [/\bBREAD ?CRUMBS?\b/, "bread crumbs"],
  [/\bMATZ[OA]H?\b/, "matzo"],
  [/\bSOY SAUCE\b/, "soy sauce"],
];
const OATS_PATTERN = /\bOAT(S|MEAL)?\b/;

export function scanGluten(
  allergens: string[],
  ingredients: string | null,
): { gluten: GlutenReason; glutenMatches: string[] } {
  const text = (ingredients ?? "").toUpperCase();
  const matches = GLUTEN_PATTERNS.filter(([re]) => re.test(text)).map(([, label]) => label);
  if (allergens.includes("wheat")) return { gluten: "wheat-allergen", glutenMatches: matches };
  if (matches.length) return { gluten: "ingredients", glutenMatches: matches };
  if (!text.trim()) return { gluten: "no-ingredients", glutenMatches: [] };
  if (OATS_PATTERN.test(text)) return { gluten: "oats", glutenMatches: ["oats"] };
  return { gluten: null, glutenMatches: [] };
}

// ---- Foods ----

function cleanText(s: string | null | undefined): string | null {
  const t = (s ?? "").replace(/\s+/g, " ").trim();
  return t ? t : null;
}

/** "CREAM OF SPINACH SOUP" -> "Cream of Spinach Soup"; leaves mixed-case names alone. */
export function tidyName(name: string): string {
  const t = name.replace(/\s+/g, " ").trim();
  if (t !== t.toUpperCase()) return t;
  const small = new Set(["a", "an", "and", "as", "at", "by", "for", "in", "of", "on", "or", "the", "to", "w/", "with"]);
  return t
    .toLowerCase()
    .split(" ")
    .map((w, i) => {
      if (i > 0 && small.has(w)) return w;
      if (/^(bbq|blt|cto|pb&j|nj|ny|usa|xl|bltc)$/.test(w)) return w.toUpperCase();
      return w.replace(/(^|[-/(&"])([a-z])/g, (_, p: string, c: string) => p + c.toUpperCase());
    })
    .join(" ");
}

export function normalizeFood(raw: RawFood): FoodItem {
  const icons = raw.icons?.food_icons ?? [];
  const slugs = icons.map((i) => (i.slug ?? "").toLowerCase()).filter(Boolean);
  // behavior 1 = allergen ("contains"), behavior 2 = diet/highlight
  const allergens = [
    ...new Set(icons.filter((i) => i.behavior === 1 && i.slug).map((i) => i.slug!.toLowerCase())),
  ].sort();
  const vegan = slugs.includes("vegan");
  const vegetarian = vegan || slugs.includes("vegetarian");
  const carbon: CarbonFootprint = slugs.includes("high-carbon-footprint")
    ? "high"
    : slugs.includes("medium-carbon-footprint")
      ? "medium"
      : slugs.includes("low-carbon-footprint")
        ? "low"
        : null;

  const nutrition = normalizeNutrition(raw.rounded_nutrition_info);
  const hasNutrition = raw.has_nutrition_info !== false && hasAnyNutrition(nutrition);
  const serving = servingLabel(raw.serving_size_info?.serving_size_amount, raw.serving_size_info?.serving_size_unit);

  const sizes: ServingSize[] = [];
  const seen = new Set<string>();
  for (const s of raw.food_sizes ?? []) {
    if (s.has_nutrition_info === false) continue;
    const n = normalizeNutrition(s.nutrition_info);
    if (!hasAnyNutrition(n)) continue;
    const label = cleanText(s.name) ?? servingLabel(s.serving_size_amount, s.serving_size_unit) ?? "Serving";
    if (seen.has(label)) continue;
    seen.add(label);
    sizes.push({ label, nutrition: n });
  }
  // Only worth showing when there is a real choice.
  const usefulSizes = sizes.length > 1 || (sizes.length === 1 && sizes[0].label !== serving) ? sizes : [];

  const ingredients = cleanText(raw.ingredients);
  return {
    id: raw.id,
    name: tidyName(cleanText(raw.name) ?? "Unnamed item"),
    description: cleanText(raw.description),
    serving,
    hasNutrition,
    nutrition,
    sizes: usefulSizes,
    allergens,
    vegan,
    vegetarian,
    carbon,
    ingredients,
    ...scanGluten(allergens, ingredients),
  };
}

// ---- Days -> stations ----

export function tidyStation(name: string | null | undefined): string {
  const t = cleanText(name);
  return t ? tidyName(t) : "Other";
}

/** Groups a day's rows into stations, in menu order. Station headers come before their foods. */
export function buildStations(items: RawMenuItem[]): Station[] {
  const byStation = new Map<string, Station>();
  const headerName = new Map<string, string>(); // `${menu_id}:${station_id}` -> name
  const order: string[] = [];
  let currentKey: string | null = null;

  for (const row of items) {
    const key = `${row.menu_id ?? "?"}:${row.station_id ?? "?"}`;
    if (row.is_station_header || (row.is_section_title && !row.food)) {
      headerName.set(key, tidyStation(row.text));
      currentKey = key;
      continue;
    }
    if (!row.food) continue;
    const k = row.station_id != null ? key : (currentKey ?? key);
    const name = headerName.get(k) ?? "Other";
    // Stations with the same name (e.g. two menus) merge into one group.
    let station = byStation.get(name);
    if (!station) {
      station = { name, items: [] };
      byStation.set(name, station);
      order.push(name);
    }
    if (!station.items.some((i) => i.id === row.food!.id)) station.items.push(normalizeFood(row.food));
  }
  return order.map((n) => byStation.get(n)!).filter((s) => s.items.length > 0);
}

// ---- Closed / limited detection ----

/** food-id signature of each menu_id on each day */
export function menuSignatures(days: RawDay[]): Map<number, Set<string>> {
  const sigs = new Map<number, Set<string>>();
  for (const day of days) {
    const byMenu = new Map<number, number[]>();
    for (const row of day.menu_items ?? []) {
      if (!row.food || row.menu_id == null) continue;
      const list = byMenu.get(row.menu_id) ?? [];
      list.push(row.food.id);
      byMenu.set(row.menu_id, list);
    }
    for (const [menuId, ids] of byMenu) {
      const set = sigs.get(menuId) ?? new Set<string>();
      set.add(ids.sort((a, b) => a - b).join(","));
      sigs.set(menuId, set);
    }
  }
  return sigs;
}

/**
 * The "rotating" menu is the one whose contents change the most from day to day.
 * Standing menus (salad bar, fruit, breads…) repeat. Returns null when unclear.
 */
export function detectRotatingMenu(days: RawDay[]): number | null {
  const sigs = menuSignatures(days);
  if (sigs.size < 2) return null; // a single menu can't be "missing its rotating part"
  const ranked = [...sigs.entries()].sort((a, b) => b[1].size - a[1].size);
  const [best, second] = ranked;
  if (best[1].size < 3 || best[1].size === second[1].size) return null;
  return best[0];
}

export function dayStatus(day: RawDay, rotatingMenuIds: number[]): MenuStatus {
  const foods = (day.menu_items ?? []).filter((r) => r.food);
  if (foods.length === 0) return "closed";
  if (rotatingMenuIds.length === 0) return "open";
  const hasRotating = foods.some((r) => r.menu_id != null && rotatingMenuIds.includes(r.menu_id));
  return hasRotating ? "open" : "limited";
}

export function foodIdSignature(stations: Station[]): string {
  return stations
    .flatMap((s) => s.items.map((i) => i.id))
    .sort((a, b) => a - b)
    .join(",");
}
