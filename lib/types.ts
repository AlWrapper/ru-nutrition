// Shared data format: written by scripts/fetch-menus.ts, read by the app.

export type Nutrition = {
  calories: number | null;
  protein: number | null;
  carbs: number | null;
  fat: number | null;
  satFat: number | null;
  transFat: number | null;
  cholesterol: number | null;
  fiber: number | null;
  sugar: number | null;
  addedSugar: number | null;
  sodium: number | null;
  potassium: number | null;
  calcium: number | null;
  iron: number | null;
};

export type ServingSize = {
  label: string;
  nutrition: Nutrition;
};

/** Why an item fails the "likely no gluten ingredients" check (null = passes). */
export type GlutenReason = "wheat-allergen" | "ingredients" | "oats" | "no-ingredients" | null;

export type CarbonFootprint = "low" | "medium" | "high" | null;

export type FoodItem = {
  id: number;
  name: string;
  description: string | null;
  serving: string | null;
  hasNutrition: boolean;
  nutrition: Nutrition;
  /** Extra portion sizes, each with its own nutrition. Empty when there is only one. */
  sizes: ServingSize[];
  /** Allergen slugs as tagged by Rutgers Dining, e.g. "milk", "tree-nuts". */
  allergens: string[];
  vegan: boolean;
  /** True for items tagged Vegetarian OR Vegan. */
  vegetarian: boolean;
  carbon: CarbonFootprint;
  ingredients: string | null;
  gluten: GlutenReason;
  /** Gluten-related words found in the ingredients, for display. */
  glutenMatches: string[];
};

export type Station = {
  name: string;
  items: FoodItem[];
};

export type MenuStatus = "open" | "limited" | "closed";

export type MenuFile = {
  date: string; // YYYY-MM-DD
  location: string;
  meal: string;
  status: MenuStatus;
  /** Set when this menu is identical to another meal at the same location that day. */
  sameAs: string | null;
  fetchedAt: string; // ISO
  stations: Station[];
};

/** Opening hours by weekday (0 = Sunday), "HH:MM" 24h, Eastern Time. null = closed that day. */
export type DayHours = { open: string; close: string } | null;
export type LocationInfo = { slug: string; name: string; address: string | null; hours: DayHours[] };
export type MealInfo = { slug: string; name: string; nutrisliceSlug: string };

export type MenuSummary = {
  status: MenuStatus;
  count: number;
  sameAs: string | null;
};

export type IndexFile = {
  lastUpdated: string; // ISO
  timezone: string;
  dates: string[];
  locations: LocationInfo[];
  meals: MealInfo[];
  /** menus[date][location][meal] */
  menus: Record<string, Record<string, Record<string, MenuSummary>>>;
};

/** Compact search row; one file per date. */
export type SearchEntry = {
  id: number;
  n: string; // name
  l: string; // location slug
  m: string[]; // meal slugs (several when menus are identical)
  s: string; // station
  c: number | null; // calories
  p: number | null; // protein
  v: 0 | 1 | 2; // 0 none, 1 vegetarian, 2 vegan
};

export const ALLERGENS: { slug: string; label: string }[] = [
  { slug: "milk", label: "Milk" },
  { slug: "egg", label: "Egg" },
  { slug: "fish", label: "Fish" },
  { slug: "shellfish", label: "Shellfish" },
  { slug: "peanuts", label: "Peanuts" },
  { slug: "tree-nuts", label: "Tree nuts" },
  { slug: "wheat", label: "Wheat" },
  { slug: "soy", label: "Soy" },
  { slug: "sesame", label: "Sesame" },
];

export function allergenLabel(slug: string): string {
  return ALLERGENS.find((a) => a.slug === slug)?.label ?? slug.replace(/-/g, " ");
}
