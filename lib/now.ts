// "Right now" logic: what's being served at a hall at a given moment (Eastern Time).
import { addDays, etDateString, etMinutes, weekday } from "./dates";
import type { DayHours, IndexFile } from "./types";

const toMin = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};

export function formatClock(hhmm: string): string {
  const [h, m] = hhmm.split(":").map(Number);
  if (h === 24 || (h === 0 && m === 0)) return "midnight";
  const suffix = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return m ? `${h12}:${String(m).padStart(2, "0")} ${suffix}` : `${h12} ${suffix}`;
}

export type HallState =
  | { kind: "open"; closes: string }
  | { kind: "before"; opens: string }
  | { kind: "after" }
  | { kind: "closed-today" };

export function hallState(hours: DayHours, minutes: number): HallState {
  if (!hours) return { kind: "closed-today" };
  if (minutes < toMin(hours.open)) return { kind: "before", opens: hours.open };
  if (minutes >= toMin(hours.close)) return { kind: "after" };
  return { kind: "open", closes: hours.close };
}

/** Typical serving windows. Rutgers doesn't publish per-meal times in the menu data, so these are approximate. */
function mealForMinutes(min: number, isWeekend: boolean): string {
  if (!isWeekend && min < 10 * 60 + 30) return "breakfast";
  if (min < 16 * 60) return "lunch";
  if (min < 20 * 60 + 30) return "dinner";
  return "late-knight";
}

export type RightNow = {
  date: string;
  meal: string | null;
  /** True when "now" has rolled over to the next day because the hall is closed for the night. */
  rolledToTomorrow: boolean;
  state: HallState;
  isToday: boolean;
};

/**
 * The meal being served right now at `loc`, falling back to the next meal with a posted menu.
 * After closing time it looks at tomorrow's first meal instead.
 */
export function rightNow(index: IndexFile, loc: string, at: Date = new Date()): RightNow {
  const today = etDateString(at);
  const minutes = etMinutes(at);
  const hall = index.locations.find((l) => l.slug === loc);
  const state = hallState(hall?.hours[weekday(today)] ?? null, minutes);
  const tomorrow = addDays(today, 1);
  const roll = state.kind === "after" && index.dates.includes(tomorrow);
  const date = roll ? tomorrow : today;
  const isOpen = (m: string) => {
    const s = index.menus[date]?.[loc]?.[m];
    return !!s && s.status !== "closed";
  };
  const order = index.meals.map((m) => m.slug);
  const wkend = [0, 6].includes(weekday(date));
  const preferred = roll || state.kind === "before" ? (wkend ? "lunch" : "breakfast") : mealForMinutes(minutes, wkend);
  const start = Math.max(0, order.indexOf(preferred));
  const meal = [...order.slice(start), ...order.slice(0, start).reverse()].find(isOpen) ?? null;
  return { date, meal, rolledToTomorrow: roll, state, isToday: date === today };
}
