"use client";

import { useMemo, useState } from "react";
import { fmt, passesFilters } from "@/lib/filters";
import { classify } from "@/lib/plan/classify";
import { addMenuItemToPlan, logFood, macrosOf } from "@/lib/plan/hooks";
import type { MenuSource } from "@/lib/plan/optimize";
import type { PlanSettings, Role } from "@/lib/plan/types";
import type { FoodItem, IndexFile } from "@/lib/types";
import { DietTag } from "../ItemRow";
import { shortLocation } from "../Controls";
import { Sheet } from "../Sheet";
import { Icon, ServingsStepper } from "./ui";

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

type Row = { food: FoodItem; station: string; hall: string; meal: string; role: Role };

export function whereLabel(index: IndexFile, hall: string, meal: string) {
  const h = index.locations.find((l) => l.slug === hall);
  const m = index.meals.find((x) => x.slug === meal);
  return `${h ? shortLocation(h.name) : hall} · ${m?.name ?? meal}`;
}

export function AddFoodSheet({
  mode,
  date,
  index,
  menus,
  settings,
  onClose,
}: {
  mode: "plan" | "log";
  date: string;
  index: IndexFile;
  menus: MenuSource[];
  settings: PlanSettings;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<"menu" | "custom">("menu");
  const [q, setQ] = useState("");
  const [servings, setServingsState] = useState(1);
  const [done, setDone] = useState<Set<string>>(new Set());

  const rows = useMemo(() => {
    const seen = new Set<string>();
    const out: Row[] = [];
    const prefs = { ...settings, sort: "menu" as const, location: null };
    for (const m of menus)
      for (const s of m.stations)
        for (const food of s.items) {
          const k = `${m.hall}:${m.meal}:${food.id}`;
          if (seen.has(k) || food.nutrition.calories === null) continue;
          seen.add(k);
          // Plans follow the diet filters; logging is about what you actually ate, so it shows everything.
          if (mode === "plan" && !passesFilters(food, prefs)) continue;
          const c = classify(food, s.name);
          out.push({ food, station: s.name, hall: m.hall, meal: m.meal, role: c === "main" || c === "produce" ? c : "side" });
        }
    return out;
  }, [menus, settings, mode]);

  const words = norm(q).split(" ").filter(Boolean);
  const results = words.length
    ? rows.filter((r) => words.every((w) => norm(`${r.food.name} ${r.station}`).includes(w))).slice(0, 40)
    : [];

  const pick = (r: Row) => {
    const key = `${r.hall}:${r.meal}:${r.food.id}`;
    if (mode === "plan") addMenuItemToPlan(date, r.food, r.station, r.role, r.hall, r.meal);
    else
      logFood(date, {
        name: r.food.name,
        servings,
        nutrition: macrosOf(r.food),
        source: "menu",
        where: whereLabel(index, r.hall, r.meal),
      });
    setDone((d) => new Set(d).add(key));
  };

  return (
    <Sheet
      title={mode === "plan" ? "Add food to your plan" : "Log something else"}
      onClose={onClose}
      header={
        mode === "log" ? (
          <div className="mt-2 flex gap-1" role="tablist" aria-label="What to log">
            {(
              [
                ["menu", "From the menus"],
                ["custom", "Quick entry"],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={tab === k}
                onClick={() => setTab(k)}
                className={`chip ${tab === k ? "chip-on" : ""}`}
              >
                {label}
              </button>
            ))}
          </div>
        ) : undefined
      }
    >
      {tab === "custom" ? (
        <CustomEntry date={date} onDone={onClose} />
      ) : (
        <div className="space-y-3">
          <input
            type="search"
            autoFocus
            enterKeyHint="search"
            autoComplete="off"
            aria-label="Search today's menus"
            placeholder="Search your halls' menus…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="w-full rounded-full border-2 border-line bg-surface px-4 py-3 text-base outline-none placeholder:text-ink-2 focus:border-scarlet"
          />
          {mode === "log" && (
            <div className="flex items-center justify-between gap-2 text-sm">
              <span className="text-ink-2">Servings</span>
              <ServingsStepper value={servings} onChange={setServingsState} label="the next item" />
            </div>
          )}
          {menus.length === 0 ? (
            <p className="py-4 text-center text-sm text-ink-2">No menus from your halls are posted for this day.</p>
          ) : words.length === 0 ? (
            <p className="py-2 text-sm text-ink-2">
              {rows.length.toLocaleString()} items at your halls for this day. Try “chicken”, “rice” or “banana”.
            </p>
          ) : results.length === 0 ? (
            <p className="py-4 text-center text-sm text-ink-2">Nothing matches “{q.trim()}”.</p>
          ) : (
            <ul className="divide-y divide-line overflow-hidden rounded-[24px] border border-line bg-surface">
              {results.map((r) => {
                const key = `${r.hall}:${r.meal}:${r.food.id}`;
                const added = done.has(key);
                return (
                  <li key={key} className="flex items-center gap-3 py-2.5 pr-2.5 pl-4">
                    <span className="min-w-0 flex-1">
                      <span className="block leading-snug font-semibold">{r.food.name}</span>
                      <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-ink-2">
                        <span>{whereLabel(index, r.hall, r.meal)}</span>
                        <span>
                          {fmt(r.food.nutrition.calories)} cal · {fmt(r.food.nutrition.protein, "g")} protein
                        </span>
                        <DietTag item={r.food} />
                      </span>
                    </span>
                    <button
                      type="button"
                      aria-label={`${mode === "plan" ? "Add" : "Log"} ${r.food.name}`}
                      onClick={() => pick(r)}
                      className={`press flex size-10 shrink-0 items-center justify-center rounded-full border-2 transition-colors ${
                        added ? "border-brand bg-brand text-white" : "border-line hover:border-scarlet hover:text-scarlet"
                      }`}
                    >
                      {added ? Icon.check() : Icon.plus()}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </Sheet>
  );
}

function CustomEntry({ date, onDone }: { date: string; onDone: () => void }) {
  const [v, setV] = useState({ name: "", calories: "", protein: "", fat: "", carbs: "" });
  const num = (s: string) => (s.trim() === "" ? null : Math.max(0, Math.min(5000, Number(s))));
  const ok = v.name.trim() !== "" && num(v.calories) !== null && Number.isFinite(num(v.calories)!);
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (!ok) return;
        logFood(date, {
          name: v.name.trim().slice(0, 80),
          servings: 1,
          nutrition: { calories: num(v.calories), protein: num(v.protein), fat: num(v.fat), carbs: num(v.carbs) },
          source: "custom",
          where: "Outside the dining halls",
        });
        onDone();
      }}
    >
      <p className="text-sm text-ink-2">For food from outside the dining halls. Rough numbers are fine.</p>
      <label className="block">
        <span className="text-xs font-semibold text-ink-2">What was it?</span>
        <input
          autoFocus
          value={v.name}
          maxLength={80}
          onChange={(e) => setV({ ...v, name: e.target.value })}
          placeholder="e.g. Turkey sandwich from the deli"
          className="mt-1 w-full rounded-2xl border-2 border-line bg-surface px-4 py-3 text-base outline-none focus:border-scarlet"
        />
      </label>
      <div className="grid grid-cols-4 gap-2">
        {(
          [
            ["calories", "Calories"],
            ["protein", "Protein g"],
            ["fat", "Fat g"],
            ["carbs", "Carbs g"],
          ] as const
        ).map(([k, label]) => (
          <label key={k} className="block">
            <span className="text-[11px] font-semibold text-ink-2">{label}</span>
            <input
              type="number"
              inputMode="decimal"
              min={0}
              max={5000}
              value={v[k]}
              onChange={(e) => setV({ ...v, [k]: e.target.value })}
              className="mt-1 w-full rounded-2xl border-2 border-line bg-surface px-2.5 py-2.5 text-base tabular-nums outline-none focus:border-scarlet"
            />
          </label>
        ))}
      </div>
      <button type="submit" disabled={!ok} className="press w-full rounded-2xl bg-brand py-3 font-bold text-white disabled:opacity-40">
        Log it
      </button>
    </form>
  );
}
