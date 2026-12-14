// Where "My Plan" data lives. Today: one versioned JSON value in localStorage.
// The UI never touches localStorage directly; it goes through a PlanRepo, so a server-backed
// repo (e.g. Supabase, once there are accounts) can replace LocalPlanRepo without UI changes.
import { addDays } from "../dates";
import type { Goals, LogEntry, Plan, PlanSettings } from "./types";

export const PLAN_KEY = "ru-eats:plan";
export const CURRENT_VERSION = 1;
/** Plans are cheap to rebuild, so old ones are dropped. Logs are kept. */
export const PLAN_RETENTION_DAYS = 60;

export type NamedItem = { key: string; name: string };

export type PlanData = {
  version: typeof CURRENT_VERSION;
  goals: Goals | null;
  settings: PlanSettings;
  favorites: NamedItem[];
  never: NamedItem[];
  plans: Record<string, Plan>;
  logs: Record<string, LogEntry[]>;
};

export const DEFAULT_SETTINGS: PlanSettings = {
  vegan: false,
  vegetarian: false,
  noGluten: false,
  exclude: [],
  halls: [],
  meals: ["breakfast", "lunch", "dinner"],
};

export function emptyData(): PlanData {
  return { version: CURRENT_VERSION, goals: null, settings: { ...DEFAULT_SETTINGS }, favorites: [], never: [], plans: {}, logs: {} };
}

export interface PlanRepo {
  load(): PlanData;
  save(data: PlanData): void;
  /** Removes everything this repo stores. */
  clear(): void;
}

type KV = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export class LocalPlanRepo implements PlanRepo {
  constructor(
    private storage: KV,
    private key = PLAN_KEY,
  ) {}
  load(): PlanData {
    try {
      const raw = this.storage.getItem(this.key);
      return raw ? migrate(JSON.parse(raw)) : emptyData();
    } catch {
      return emptyData();
    }
  }
  save(data: PlanData) {
    try {
      this.storage.setItem(this.key, JSON.stringify(data));
    } catch {
      /* storage full or disabled: the in-memory copy still works for this visit */
    }
  }
  clear() {
    try {
      this.storage.removeItem(this.key);
    } catch {
      /* ignore */
    }
  }
}

// ---------- Migrations ----------

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const strs = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);

function cleanGoals(v: unknown): Goals | null {
  if (!isObj(v)) return null;
  const calories = num(v.calories);
  const protein = num(v.protein);
  const fat = num(v.fat);
  if (calories === null || protein === null || fat === null) return null;
  return { calories, protein, fat, carbs: num(v.carbs) };
}

function cleanSettings(v: unknown): PlanSettings {
  if (!isObj(v)) return { ...DEFAULT_SETTINGS };
  return {
    vegan: v.vegan === true,
    vegetarian: v.vegetarian === true,
    noGluten: v.noGluten === true,
    exclude: strs(v.exclude),
    halls: strs(v.halls),
    meals: Array.isArray(v.meals) ? strs(v.meals) : DEFAULT_SETTINGS.meals,
  };
}

const cleanNamed = (v: unknown): NamedItem[] =>
  Array.isArray(v)
    ? v.filter((x): x is NamedItem => isObj(x) && typeof x.key === "string" && typeof x.name === "string")
    : [];

function cleanRecord<T>(v: unknown, ok: (x: unknown) => boolean): Record<string, T> {
  if (!isObj(v)) return {};
  const out: Record<string, T> = {};
  for (const [k, x] of Object.entries(v)) if (/^\d{4}-\d{2}-\d{2}$/.test(k) && ok(x)) out[k] = x as T;
  return out;
}

const isPlan = (x: unknown) => isObj(x) && Array.isArray(x.meals);
const isLogList = (x: unknown) =>
  Array.isArray(x) && x.every((e) => isObj(e) && typeof e.id === "string" && typeof e.name === "string" && isObj(e.nutrition));

/**
 * Upgrades whatever is stored to the current format. Unknown or corrupt values become empty data;
 * a value from a NEWER version of the app is also treated as unreadable rather than guessed at.
 * Add a step here (v1 -> v2 …) whenever the format changes.
 */
export function migrate(raw: unknown): PlanData {
  if (!isObj(raw)) return emptyData();
  let v: Record<string, unknown> = raw;
  const version = typeof v.version === "number" ? v.version : 0;
  if (version > CURRENT_VERSION) return emptyData();
  if (version === 0) {
    // Pre-release shape: { goals, logs } with no version or settings.
    v = { ...v, version: 1 };
  }
  return {
    version: CURRENT_VERSION,
    goals: cleanGoals(v.goals),
    settings: cleanSettings(v.settings),
    favorites: cleanNamed(v.favorites),
    never: cleanNamed(v.never),
    plans: cleanRecord<Plan>(v.plans, isPlan),
    logs: cleanRecord<LogEntry[]>(v.logs, isLogList),
  };
}

/** Drops plans older than the retention window. Logs (history) are always kept. */
export function prune(data: PlanData, today: string): PlanData {
  const cutoff = addDays(today, -PLAN_RETENTION_DAYS);
  const plans = Object.fromEntries(Object.entries(data.plans).filter(([d]) => d >= cutoff));
  if (Object.keys(plans).length === Object.keys(data.plans).length) return data;
  return { ...data, plans };
}

/** Everything the app stores on this device, as one JSON-friendly object. */
export function exportAll(storage: Pick<Storage, "length" | "key" | "getItem">, now: string) {
  const data: Record<string, unknown> = {};
  for (let i = 0; i < storage.length; i++) {
    const k = storage.key(i);
    if (!k || !k.startsWith("ru-eats:")) continue;
    const raw = storage.getItem(k);
    try {
      data[k] = raw === null ? null : JSON.parse(raw);
    } catch {
      data[k] = raw;
    }
  }
  return { app: "RU Eats", exportedAt: now, note: "Everything RU Eats stores on this device.", data };
}

/** Removes every RU Eats key from this device. */
export function deleteAll(storage: Pick<Storage, "length" | "key" | "removeItem">) {
  const keys: string[] = [];
  for (let i = 0; i < storage.length; i++) {
    const k = storage.key(i);
    if (k?.startsWith("ru-eats:")) keys.push(k);
  }
  for (const k of keys) storage.removeItem(k);
  return keys.length;
}
