"use client";

import { useEffect, useRef, useState } from "react";
import { dateLabel, shortDate } from "@/lib/dates";
import { activeFilterCount, MIN_CAL_FOR_RATIO, SORT_LABELS } from "@/lib/filters";
import { prefsStore, type Prefs, type SortKey } from "@/lib/store";
import { ALLERGENS } from "@/lib/types";

export function shortLocation(name: string) {
  return name.replace(/\s+(Dining Hall|Dining Commons)$/i, "");
}

/** Keeps the selected chip in view inside a horizontal scroller. */
function useScrollSelectedIntoView<T>(value: T) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current?.querySelector<HTMLElement>('[aria-checked="true"], [aria-selected="true"]');
    el?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [value]);
  return ref;
}

export function DateChips({
  dates,
  today,
  value,
  onChange,
}: {
  dates: string[];
  today: string;
  value: string;
  onChange: (d: string) => void;
}) {
  const ref = useScrollSelectedIntoView(value);
  return (
    <div ref={ref} className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4" role="radiogroup" aria-label="Day">
      {dates.map((d) => {
        const on = d === value;
        return (
          <button
            key={d}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(d)}
            className={`press flex min-w-14 shrink-0 flex-col items-center rounded-2xl px-2.5 py-1.5 leading-tight ${
              on ? "bg-ink text-paper" : "text-ink-2 hover:bg-surface-2"
            }`}
          >
            <span className="text-[11px] font-semibold">{dateLabel(d, today)}</span>
            <span className={`numeral text-lg ${on ? "" : "text-ink"}`}>{shortDate(d).split(" ")[1]}</span>
          </button>
        );
      })}
    </div>
  );
}

export function HallChips({
  options,
  value,
  onChange,
}: {
  options: { value: string; label: string }[];
  value: string;
  onChange: (v: string) => void;
}) {
  const ref = useScrollSelectedIntoView(value);
  return (
    <div ref={ref} className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4" role="radiogroup" aria-label="Dining hall">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          onClick={() => onChange(o.value)}
          className={`chip ${o.value === value ? "chip-on" : ""}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function MealTabs({
  options,
  value,
  onChange,
}: {
  options: { value: string; label: string; now?: boolean; closed?: boolean }[];
  value: string | null;
  onChange: (v: string) => void;
}) {
  const ref = useScrollSelectedIntoView(value);
  return (
    <div ref={ref} className="no-scrollbar -mx-4 flex gap-5 overflow-x-auto border-b border-line px-4" role="tablist" aria-label="Meal">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="tab"
            aria-selected={on}
            onClick={() => onChange(o.value)}
            className={`relative flex shrink-0 items-center gap-1.5 py-2.5 text-[15px] font-semibold transition-colors ${
              on ? "text-ink" : o.closed ? "text-ink-2/60" : "text-ink-2 hover:text-ink"
            }`}
          >
            {o.label}
            {o.now && <span className="size-1.5 rounded-full bg-scarlet" title="Being served now" aria-label="(now)" />}
            <span
              aria-hidden
              className={`absolute inset-x-0 -bottom-px h-[3px] rounded-full bg-scarlet transition-transform duration-200 ${
                on ? "scale-x-100" : "scale-x-0"
              }`}
            />
          </button>
        );
      })}
    </div>
  );
}

export function FiltersBar({ prefs, shown, total }: { prefs: Prefs; shown: number; total: number }) {
  const [panel, setPanel] = useState<"sort" | "allergens" | null>(null);
  const set = (patch: Partial<Prefs>) => prefsStore.set((p) => ({ ...p, ...patch }));
  const toggleAllergen = (slug: string) =>
    set({ exclude: prefs.exclude.includes(slug) ? prefs.exclude.filter((a) => a !== slug) : [...prefs.exclude, slug] });
  const active = activeFilterCount(prefs);
  const toggle = (p: "sort" | "allergens") => setPanel((cur) => (cur === p ? null : p));

  return (
    <div className="space-y-2">
      <div className="no-scrollbar -mx-4 flex items-center gap-1.5 overflow-x-auto px-4">
        <button
          type="button"
          aria-expanded={panel === "sort"}
          className={`chip ${prefs.sort !== "menu" ? "chip-on" : ""}`}
          onClick={() => toggle("sort")}
        >
          <svg viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
            <path d="M4 3v10M1.5 10.5 4 13l2.5-2.5M12 13V3M9.5 5.5 12 3l2.5 2.5" />
          </svg>
          {prefs.sort === "menu" ? "Sort" : SORT_LABELS[prefs.sort]}
        </button>
        <button type="button" aria-pressed={prefs.vegan} className={`chip ${prefs.vegan ? "chip-on" : ""}`} onClick={() => set({ vegan: !prefs.vegan })}>
          Vegan
        </button>
        <button
          type="button"
          aria-pressed={prefs.vegetarian}
          className={`chip ${prefs.vegetarian ? "chip-on" : ""}`}
          onClick={() => set({ vegetarian: !prefs.vegetarian })}
        >
          Vegetarian
        </button>
        <button
          type="button"
          aria-pressed={prefs.noGluten}
          className={`chip ${prefs.noGluten ? "chip-on" : ""}`}
          onClick={() => set({ noGluten: !prefs.noGluten })}
        >
          Likely no gluten
        </button>
        <button
          type="button"
          aria-expanded={panel === "allergens"}
          className={`chip ${prefs.exclude.length ? "chip-on" : ""}`}
          onClick={() => toggle("allergens")}
        >
          Allergens{prefs.exclude.length ? ` (${prefs.exclude.length})` : ""}
        </button>
      </div>

      {panel === "sort" && (
        <div className="animate-fade flex flex-wrap gap-1.5" role="radiogroup" aria-label="Sort by">
          {(Object.keys(SORT_LABELS) as SortKey[]).map((k) => (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={prefs.sort === k}
              className={`chip ${prefs.sort === k ? "chip-on" : ""}`}
              onClick={() => {
                set({ sort: k });
                setPanel(null);
              }}
            >
              {SORT_LABELS[k]}
            </button>
          ))}
        </div>
      )}

      {panel === "allergens" && (
        <div className="animate-fade space-y-2">
          <p className="text-xs text-ink-2">Hide items tagged with:</p>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Hide allergens">
            {ALLERGENS.map((a) => {
              const on = prefs.exclude.includes(a.slug);
              return (
                <button key={a.slug} type="button" aria-pressed={on} className={`chip ${on ? "chip-on" : ""}`} onClick={() => toggleAllergen(a.slug)}>
                  {a.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {prefs.noGluten && (
        <p className="rounded-2xl bg-surface-2 px-3.5 py-2.5 text-xs leading-relaxed text-ink">
          <b>Not a gluten-free guarantee.</b> Rutgers doesn&apos;t tag gluten-free items. This hides items tagged wheat, items
          whose ingredients mention wheat, barley, rye, malt, soy sauce, oats or similar, and items with no ingredient list.
          It can&apos;t account for cross-contact. If you have celiac disease, talk to a manager.
        </p>
      )}

      <div className="flex items-center justify-between text-xs text-ink-2">
        <span aria-live="polite">
          {shown === total ? `${total} items` : `${shown} of ${total} items`}
          {prefs.sort === "protein-per-cal" && `, items under ${MIN_CAL_FOR_RATIO} cal last`}
        </span>
        {active > 0 && (
          <button
            type="button"
            className="font-semibold text-scarlet underline-offset-2 hover:underline"
            onClick={() => set({ vegan: false, vegetarian: false, noGluten: false, exclude: [] })}
          >
            Clear filters
          </button>
        )}
      </div>
    </div>
  );
}
