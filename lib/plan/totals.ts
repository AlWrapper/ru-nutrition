// Adding up plans and logs. Pure functions.
import { addDays } from "../dates";
import type { GoalGap, GoalKey, Goals, LogEntry, Macros, MacrosMaybe } from "./types";
import { GOAL_TOLERANCE } from "./types";

export const MACRO_KEYS = ["calories", "protein", "fat", "carbs"] as const;

export type Totals = Macros & {
  /** How many entries were missing at least one value (so totals may read low). */
  missing: number;
};

export const ZERO: Macros = { calories: 0, protein: 0, fat: 0, carbs: 0 };

export function sumMacros(entries: { servings: number; nutrition: MacrosMaybe }[]): Totals {
  const t: Totals = { ...ZERO, missing: 0 };
  for (const { servings, nutrition: n } of entries) {
    let missing = false;
    for (const k of MACRO_KEYS) {
      const v = n[k];
      if (v === null || v === undefined || !Number.isFinite(v)) missing = true;
      else t[k] += v * servings;
    }
    if (missing) t.missing += 1;
  }
  for (const k of MACRO_KEYS) t[k] = round1(t[k]);
  return t;
}

export const round1 = (v: number) => Math.round(v * 10) / 10;

/** Which goals are active: carbs only when set. */
export function goalKeys(goals: Goals): GoalKey[] {
  return goals.carbs ? ["calories", "protein", "fat", "carbs"] : ["calories", "protein", "fat"];
}

export function goalValue(goals: Goals, k: GoalKey): number {
  return k === "carbs" ? (goals.carbs ?? 0) : goals[k];
}

export function gaps(goals: Goals, totals: Macros): GoalGap[] {
  return goalKeys(goals).map((key) => {
    const goal = goalValue(goals, key);
    const actual = totals[key];
    const pctOff = goal > 0 ? (actual - goal) / goal : 0;
    return { key, goal, actual, pctOff, within: Math.abs(pctOff) <= GOAL_TOLERANCE + 1e-9 };
  });
}

export type Remaining = { key: GoalKey; goal: number; eaten: number; left: number; over: number };

/** What's left for each goal. `left` is never negative; going past a goal shows up as `over`. */
export function remaining(goals: Goals, eaten: Macros): Remaining[] {
  return goalKeys(goals).map((key) => {
    const goal = goalValue(goals, key);
    const e = eaten[key];
    return { key, goal, eaten: e, left: Math.max(0, goal - e), over: Math.max(0, e - goal) };
  });
}

const UNITS: Record<GoalKey, string> = { calories: " cal", protein: " g protein", fat: " g fat", carbs: " g carbs" };

/** "~45 g protein to go". Rounds to a friendly step so it doesn't feel like accounting. */
export function toGoText(r: Remaining): string {
  if (r.left <= 0) return r.key === "calories" ? "Calorie goal reached" : `${cap(r.key)} goal reached`;
  const step = r.key === "calories" ? 10 : 1;
  const v = Math.max(step, Math.round(r.left / step) * step);
  return `~${v.toLocaleString("en-US")}${UNITS[r.key]} to go`;
}

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

export function logTotals(entries: LogEntry[]): Totals {
  return sumMacros(entries);
}

export type DaySummary = { date: string; totals: Totals; count: number };

/** One summary per day in [end-6 … end], including days with nothing logged. */
export function lastNDays(logs: Record<string, LogEntry[]>, end: string, n = 7): DaySummary[] {
  const out: DaySummary[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const date = addDays(end, -i);
    const entries = logs[date] ?? [];
    out.push({ date, totals: logTotals(entries), count: entries.length });
  }
  return out;
}

/** Average intake over the days that have at least one entry (empty days aren't counted as zero-calorie days). */
export function averageIntake(days: DaySummary[]): { avg: Macros; daysLogged: number } {
  const logged = days.filter((d) => d.count > 0);
  if (logged.length === 0) return { avg: { ...ZERO }, daysLogged: 0 };
  const avg = { ...ZERO };
  for (const k of MACRO_KEYS) avg[k] = round1(logged.reduce((s, d) => s + d.totals[k], 0) / logged.length);
  return { avg, daysLogged: logged.length };
}
