"use client";

// The only place the UI gets "My Plan" data from. Everything goes through a PlanRepo, so moving
// to accounts later means writing a server-backed repo here, not touching components.
import { etDateString } from "../dates";
import { createStore, plateStore, prefsStore } from "../store";
import type { FoodItem } from "../types";
import { generatePlan, itemKey, nameKey, type MenuSource } from "./optimize";
import * as S from "./state";
import { deleteAll, emptyData, exportAll, LocalPlanRepo, PLAN_KEY, prune, type PlanData, type PlanRepo } from "./storage";
import type { Goals, LogEntry, MacrosMaybe, Plan, PlanItem, PlanSettings, Role } from "./types";

let repo: PlanRepo | null = null;
const getRepo = () => (repo ??= new LocalPlanRepo(window.localStorage));

export const planStore = createStore<PlanData>(PLAN_KEY, emptyData(), () => {
  const r = getRepo();
  return { load: () => prune(r.load(), etDateString()), save: (d) => r.save(d), clear: () => r.clear() };
});

export const usePlanData = () => planStore.use();

const update = (fn: (d: PlanData) => PlanData) => planStore.set(fn);
const newId = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`;
const nowIso = () => new Date().toISOString();

// ---------- Goals ----------

export function saveGoals(goals: Goals, settings: PlanSettings) {
  update((d) => S.setGoals(d, goals, settings));
}

// ---------- Plan ----------

export function buildPlan(date: string, menus: MenuSource[], order: string[], fresh = false) {
  update((d) => {
    if (!d.goals) return d;
    const keep = fresh ? [] : S.keptItems(d, date);
    const seed = Math.floor(Math.random() * 1e9);
    const { plan } = generatePlan(
      {
        date,
        goals: d.goals,
        settings: d.settings,
        menus,
        favorites: d.favorites.map((f) => f.key),
        never: d.never.map((f) => f.key),
        keep,
        seed,
        now: nowIso(),
      },
      order,
    );
    return S.savePlan(d, plan);
  });
}

export const setServings = (date: string, key: string, servings: number) =>
  update((d) => S.updatePlanItem(d, date, key, { servings }));
export const setLocked = (date: string, key: string, locked: boolean) =>
  update((d) => S.updatePlanItem(d, date, key, { locked }));
export const removeItem = (date: string, key: string) => update((d) => S.removePlanItem(d, date, key));
export const replaceItem = (date: string, key: string, item: PlanItem) =>
  update((d) => S.replacePlanItem(d, date, key, item));

export function addMenuItemToPlan(date: string, food: FoodItem, station: string, role: Role, hall: string, meal: string) {
  const item: PlanItem = {
    key: itemKey(meal, hall, food.id),
    foodId: food.id,
    name: food.name,
    station,
    role,
    hall,
    meal,
    serving: food.serving,
    servings: 1,
    locked: true, // picked by hand, so keep it on Regenerate
    manual: true,
    nutrition: macrosOf(food),
  };
  update((d) => S.addPlanItem(d, date, item, () => ({ date, seed: 0, generatedAt: nowIso(), meals: [], issues: [] })));
}

export const macrosOf = (food: FoodItem): MacrosMaybe => ({
  calories: food.nutrition.calories,
  protein: food.nutrition.protein,
  fat: food.nutrition.fat,
  carbs: food.nutrition.carbs,
});

// ---------- Log ----------

export const toggleEaten = (date: string, item: PlanItem, where: string) =>
  update((d) => S.toggleEaten(d, date, item, where, newId(), nowIso()));

export function logFood(date: string, entry: Omit<LogEntry, "id" | "date" | "at">) {
  update((d) => S.addLog(d, { ...entry, id: newId(), date, at: nowIso() }));
}

export const removeLog = (date: string, id: string) => update((d) => S.removeLog(d, date, id));

// ---------- Favorites & never ----------

export const toggleFavorite = (name: string) => update((d) => S.toggleFavorite(d, name));

/** "Never suggest this": also takes it out of the plan being looked at. */
export function neverSuggest(name: string, date?: string) {
  update((d) => {
    const already = d.never.some((x) => x.key === nameKey(name));
    let next = S.toggleNever(d, name);
    if (!already && date && next.plans[date]) {
      const keys = next.plans[date].meals.flatMap((m) => m.items).filter((i) => nameKey(i.name) === nameKey(name));
      for (const i of keys) next = S.removePlanItem(next, date, i.key);
    }
    return next;
  });
}

// ---------- Data ----------

export function downloadMyData() {
  const data = exportAll(window.localStorage, nowIso());
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `ru-eats-data-${etDateString()}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function deleteMyData() {
  deleteAll(window.localStorage);
  planStore.reset();
  plateStore.reset();
  prefsStore.reset();
}

export type { Plan };
