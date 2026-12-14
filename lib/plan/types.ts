// Shared types for "My Plan". Pure data: no React, no DOM.

/** The four numbers a plan aims for. All per day. */
export type Macros = { calories: number; protein: number; fat: number; carbs: number };

/** Nutrition as stored on menus/log entries: values may be missing. */
export type MacrosMaybe = { calories: number | null; protein: number | null; fat: number | null; carbs: number | null };

export type GoalKey = "calories" | "protein" | "fat" | "carbs";

export type Goals = {
  calories: number;
  protein: number;
  fat: number;
  /** Optional: null means "don't aim for carbs". */
  carbs: number | null;
};

export type DietFilters = {
  vegan: boolean;
  vegetarian: boolean;
  noGluten: boolean;
  /** Allergen slugs to avoid. */
  exclude: string[];
};

export type PlanSettings = DietFilters & {
  /** Location slugs the user usually eats at. */
  halls: string[];
  /** Meal slugs the user eats, e.g. ["lunch", "dinner"]. */
  meals: string[];
};

export type Role = "main" | "side" | "produce";

export type PlanItem = {
  /** Unique within a plan: `${meal}:${hall}:${foodId}`. */
  key: string;
  foodId: number;
  name: string;
  station: string;
  role: Role;
  hall: string;
  meal: string;
  serving: string | null;
  /** 0.5, 1, 1.5 or 2. */
  servings: number;
  locked: boolean;
  /** Added by hand from "Add food" rather than by the generator. */
  manual?: boolean;
  /** Nutrition for ONE serving, copied from the menu so the plan survives menu files expiring. */
  nutrition: MacrosMaybe;
};

export type PlanMeal = {
  meal: string;
  /** The hall the generator chose for this meal (items may come from others when added by hand). */
  hall: string | null;
  items: PlanItem[];
};

export type GoalGap = {
  key: GoalKey;
  goal: number;
  actual: number;
  /** (actual - goal) / goal, e.g. -0.12 = 12% under. */
  pctOff: number;
  within: boolean;
};

export type PlanIssue =
  | { kind: "no-open-halls" }
  | { kind: "meal-closed"; meal: string }
  | { kind: "no-main"; meal: string };

export type Plan = {
  date: string;
  seed: number;
  generatedAt: string;
  meals: PlanMeal[];
  issues: PlanIssue[];
};

export type LogEntry = {
  id: string;
  date: string;
  name: string;
  servings: number;
  /** Per serving. */
  nutrition: MacrosMaybe;
  source: "plan" | "menu" | "custom";
  /** Set when this entry checks off a plan item. */
  planItemKey?: string;
  /** e.g. "Busch · Lunch" */
  where?: string;
  at: string; // ISO
};

export const SERVING_STEPS = [0.5, 1, 1.5, 2] as const;
export const MAX_SERVINGS = 2;

/** Share of the day's goals each meal should carry, before renormalizing over the meals someone eats. */
export const MEAL_SHARE: Record<string, number> = {
  breakfast: 0.25,
  lunch: 0.35,
  dinner: 0.4,
  "late-knight": 0.15,
};

export const GOAL_TOLERANCE = 0.1;
