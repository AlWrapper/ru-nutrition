"use client";

import { useState } from "react";
import { saveGoals } from "@/lib/plan/hooks";
import type { Goals, PlanSettings } from "@/lib/plan/types";
import { ALLERGENS, type IndexFile } from "@/lib/types";
import { Notice } from "../Bits";
import { shortLocation } from "../Controls";
import { Sheet } from "../Sheet";

export const RANGES = {
  calories: { min: 800, max: 6000, step: 50, unit: "cal" },
  protein: { min: 20, max: 400, step: 5, unit: "g" },
  fat: { min: 10, max: 300, step: 5, unit: "g" },
  carbs: { min: 0, max: 800, step: 5, unit: "g" },
} as const;
type Field = keyof typeof RANGES;

export const DIETITIAN_EMAIL = "nutrition@dining.rutgers.edu";

const clamp = (f: Field, v: number) => Math.min(RANGES[f].max, Math.max(RANGES[f].min, Math.round(v)));
const parse = (s: string) => (s.trim() === "" ? null : Number(s));

/** Shows a soft suggestion for unusually low calories or very high protein. Never blocks. */
export function needsDietitianNote(calories: number | null, protein: number | null) {
  return (calories !== null && calories < 1200) || (protein !== null && protein > 300);
}

const MEAL_LABELS: Record<string, string> = {
  breakfast: "Breakfast",
  lunch: "Lunch / brunch",
  dinner: "Dinner",
  "late-knight": "Late Knight",
};

export function GoalsSheet({
  index,
  goals,
  settings,
  firstTime,
  onClose,
  onSaved,
}: {
  index: IndexFile;
  goals: Goals | null;
  settings: PlanSettings;
  firstTime: boolean;
  onClose: () => void;
  onSaved?: () => void;
}) {
  const [step, setStep] = useState(0);
  const [vals, setVals] = useState<Record<Field, string>>({
    calories: String(goals?.calories ?? 2000),
    protein: String(goals?.protein ?? 120),
    fat: String(goals?.fat ?? 70),
    carbs: goals?.carbs ? String(goals.carbs) : "",
  });
  const [s, setS] = useState<PlanSettings>(() => ({
    ...settings,
    halls: settings.halls.length ? settings.halls : index.locations.map((l) => l.slug),
    meals: settings.meals.length ? settings.meals : ["breakfast", "lunch", "dinner"],
  }));

  const cal = parse(vals.calories);
  const protein = parse(vals.protein);
  const outOfRange = (f: Field) => {
    const v = parse(vals[f]);
    if (v === null) return f !== "carbs";
    return !Number.isFinite(v) || v < RANGES[f].min || v > RANGES[f].max;
  };
  const toggle = <K extends "halls" | "meals" | "exclude">(k: K, v: string) =>
    setS((p) => ({ ...p, [k]: p[k].includes(v) ? p[k].filter((x) => x !== v) : [...p[k], v] }));

  const canSave = s.halls.length > 0 && s.meals.length > 0 && !["calories", "protein", "fat"].some((f) => parse(vals[f as Field]) === null);

  const save = () => {
    const num = (f: Field) => clamp(f, parse(vals[f]) ?? RANGES[f].min);
    const carbs = parse(vals.carbs);
    saveGoals(
      {
        calories: num("calories"),
        protein: num("protein"),
        fat: num("fat"),
        carbs: carbs === null || carbs === 0 || !Number.isFinite(carbs) ? null : clamp("carbs", carbs),
      },
      s,
    );
    onSaved?.();
    onClose();
  };

  const goalsSection = (
    <section className="space-y-3" aria-labelledby="goals-h">
      <div>
        <h3 id="goals-h" className="text-lg font-bold">
          Daily goals
        </h3>
        <p className="text-sm text-ink-2">Rough numbers are fine. You can change them anytime.</p>
      </div>
      <div className="grid grid-cols-2 gap-2.5">
        {(["calories", "protein", "fat", "carbs"] as const).map((f) => (
          <label key={f} className="block rounded-2xl border border-line bg-surface px-3.5 py-2.5 focus-within:border-scarlet">
            <span className="flex items-baseline justify-between text-xs font-semibold text-ink-2">
              <span className="capitalize">{f}</span>
              {f === "carbs" && <span className="font-normal">optional</span>}
            </span>
            <span className="flex items-baseline gap-1">
              <input
                type="number"
                inputMode="numeric"
                min={RANGES[f].min}
                max={RANGES[f].max}
                step={RANGES[f].step}
                value={vals[f]}
                placeholder={f === "carbs" ? "—" : ""}
                onChange={(e) => setVals((v) => ({ ...v, [f]: e.target.value }))}
                onBlur={() => {
                  const v = parse(vals[f]);
                  if (v !== null && Number.isFinite(v) && !(f === "carbs" && v === 0))
                    setVals((p) => ({ ...p, [f]: String(clamp(f, v)) }));
                }}
                aria-describedby={`range-${f}`}
                className="numeral w-full min-w-0 bg-transparent text-[1.75rem] outline-none"
              />
              <span className="text-sm font-semibold text-ink-2">{RANGES[f].unit}</span>
            </span>
            <span id={`range-${f}`} className={`block text-[11px] ${outOfRange(f) && vals[f] !== "" ? "text-ink" : "text-ink-2"}`}>
              {RANGES[f].min.toLocaleString()}–{RANGES[f].max.toLocaleString()}
              {outOfRange(f) && vals[f] !== "" ? ", we'll round to fit" : ""}
            </span>
          </label>
        ))}
      </div>
      {needsDietitianNote(cal, protein) && (
        <Notice>
          These numbers are outside what most people aim for. If you&apos;d like a second opinion, Rutgers dietitians are
          free to talk to: <a className="font-semibold underline" href={`mailto:${DIETITIAN_EMAIL}`}>{DIETITIAN_EMAIL}</a>.
        </Notice>
      )}
    </section>
  );

  const dietSection = (
    <section className="space-y-3" aria-labelledby="diet-h">
      <div>
        <h3 id="diet-h" className="text-lg font-bold">
          How you eat
        </h3>
        <p className="text-sm text-ink-2">Plans only use items that fit.</p>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {(
          [
            ["vegetarian", "Vegetarian"],
            ["vegan", "Vegan"],
            ["noGluten", "Likely no gluten"],
          ] as const
        ).map(([k, label]) => (
          <button key={k} type="button" aria-pressed={s[k]} className={`chip ${s[k] ? "chip-on" : ""}`} onClick={() => setS((p) => ({ ...p, [k]: !p[k] }))}>
            {label}
          </button>
        ))}
      </div>
      <p className="pt-1 text-sm font-semibold">Allergens to avoid</p>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Allergens to avoid">
        {ALLERGENS.map((a) => {
          const on = s.exclude.includes(a.slug);
          return (
            <button key={a.slug} type="button" aria-pressed={on} className={`chip ${on ? "chip-on" : ""}`} onClick={() => toggle("exclude", a.slug)}>
              {a.label}
            </button>
          );
        })}
      </div>
      <p className="text-xs text-ink-2">Allergen tags come from Rutgers Dining. Always confirm with a chef or manager on duty.</p>
    </section>
  );

  const whereSection = (
    <section className="space-y-3" aria-labelledby="where-h">
      <div>
        <h3 id="where-h" className="text-lg font-bold">
          Where and when
        </h3>
        <p className="text-sm text-ink-2">Pick the halls you usually go to and the meals you eat.</p>
      </div>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Dining halls">
        {index.locations.map((l) => {
          const on = s.halls.includes(l.slug);
          return (
            <button key={l.slug} type="button" aria-pressed={on} className={`chip ${on ? "chip-on" : ""}`} onClick={() => toggle("halls", l.slug)}>
              {shortLocation(l.name)}
            </button>
          );
        })}
      </div>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Meals">
        {index.meals.map((m) => {
          const on = s.meals.includes(m.slug);
          return (
            <button key={m.slug} type="button" aria-pressed={on} className={`chip ${on ? "chip-on" : ""}`} onClick={() => toggle("meals", m.slug)}>
              {MEAL_LABELS[m.slug] ?? m.name}
            </button>
          );
        })}
      </div>
      {(s.halls.length === 0 || s.meals.length === 0) && (
        <p className="text-xs text-ink-2">Choose at least one hall and one meal.</p>
      )}
    </section>
  );

  const sections = [goalsSection, dietSection, whereSection];
  const last = step === sections.length - 1;

  return (
    <Sheet
      title={firstTime ? "Set up My Plan" : "Goals & preferences"}
      onClose={onClose}
      header={firstTime ? <p className="mt-0.5 text-sm text-ink-2">Step {step + 1} of 3</p> : undefined}
      footer={
        firstTime ? (
          <div className="flex gap-2">
            {step > 0 && (
              <button type="button" onClick={() => setStep(step - 1)} className="press rounded-2xl border border-line px-5 py-3 font-semibold">
                Back
              </button>
            )}
            <button
              type="button"
              disabled={last && !canSave}
              onClick={() => (last ? save() : setStep(step + 1))}
              className="press flex-1 rounded-2xl bg-brand py-3 font-bold text-white disabled:opacity-40"
            >
              {last ? "Save and build my plan" : "Next"}
            </button>
          </div>
        ) : (
          <button type="button" disabled={!canSave} onClick={save} className="press w-full rounded-2xl bg-brand py-3 font-bold text-white disabled:opacity-40">
            Save
          </button>
        )
      }
    >
      {firstTime ? <div key={step} className="animate-fade">{sections[step]}</div> : <div className="space-y-7">{goalsSection}{dietSection}{whereSection}</div>}
    </Sheet>
  );
}
