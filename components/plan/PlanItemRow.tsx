"use client";

import { useMemo, useState, type ReactNode } from "react";
import { fmt } from "@/lib/filters";
import { neverSuggest, removeItem, replaceItem, setLocked, setServings, toggleEaten, toggleFavorite } from "@/lib/plan/hooks";
import type { OptimizeInput } from "@/lib/plan/optimize";
import { swapOptions } from "@/lib/plan/swap";
import type { Plan, PlanItem } from "@/lib/plan/types";
import { Sheet } from "../Sheet";
import { formatServings, Icon, n0, ServingsStepper } from "./ui";

const signed = (v: number, unit: string) => {
  const r = Math.round(v);
  if (r === 0) return `±0${unit}`;
  return `${r > 0 ? "+" : "−"}${Math.abs(r)}${unit}`;
};

export function PlanItemRow({
  date,
  item,
  eaten,
  favorite,
  where,
  plan,
  input,
  mealOrder,
}: {
  date: string;
  item: PlanItem;
  eaten: boolean;
  favorite: boolean;
  where: string;
  plan: Plan;
  input: Omit<OptimizeInput, "keep" | "seed"> | null;
  mealOrder: string[];
}) {
  const [sheet, setSheet] = useState<"swap" | "more" | null>(null);
  const cal = item.nutrition.calories;
  const p = item.nutrition.protein;

  return (
    <li className={`animate-fade py-3 pr-3 pl-3 transition-colors ${eaten ? "bg-protein-bg/45" : ""}`}>
      <div className="flex items-start gap-3">
        <button
          type="button"
          role="checkbox"
          aria-checked={eaten}
          aria-label={`Ate ${item.name}`}
          onClick={() => toggleEaten(date, item, where)}
          className={`press mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full border-2 transition-colors ${
            eaten ? "border-protein bg-protein text-white" : "border-line text-transparent hover:border-ink-2"
          }`}
        >
          {Icon.check("size-4")}
        </button>
        <div className="min-w-0 flex-1">
          <p className="leading-snug font-semibold">
            {item.name}
            {favorite && (
              <span className="ml-1 inline-block align-[-2px] text-carbs" title="Favorite">
                {Icon.star("size-3.5", true)}
                <span className="sr-only">(favorite)</span>
              </span>
            )}
          </p>
          <p className="mt-0.5 text-xs text-ink-2">
            {formatServings(item.servings)} × {item.serving ?? "serving"} · {fmt(p === null ? null : p * item.servings, "g")} protein
            {item.manual ? " · added by you" : ""}
          </p>
        </div>
        <span className="shrink-0 text-right">
          <span className="numeral block text-[1.6rem]">{cal === null ? "–" : n0(cal * item.servings)}</span>
          <span className="text-[11px] font-semibold text-ink-2">cal</span>
        </span>
      </div>
      <div className="mt-2 flex items-center gap-1.5 pl-12">
        <ServingsStepper value={item.servings} label={item.name} onChange={(v) => setServings(date, item.key, v)} />
        <button
          type="button"
          onClick={() => setSheet("swap")}
          disabled={!input}
          className="press flex h-9 items-center gap-1.5 rounded-full bg-surface-2 px-3 text-sm font-semibold disabled:opacity-40"
        >
          {Icon.swap()} Swap
        </button>
        <button
          type="button"
          aria-pressed={item.locked}
          aria-label={item.locked ? `Unlock ${item.name}` : `Lock ${item.name} (keep it when regenerating)`}
          title={item.locked ? "Locked: kept when you regenerate" : "Lock: keep when regenerating"}
          onClick={() => setLocked(date, item.key, !item.locked)}
          className={`press flex size-9 items-center justify-center rounded-full ${item.locked ? "bg-ink text-paper" : "bg-surface-2 text-ink-2"}`}
        >
          {Icon.lock("size-4", !item.locked)}
        </button>
        <button
          type="button"
          aria-label={`More options for ${item.name}`}
          onClick={() => setSheet("more")}
          className="press ml-auto flex size-9 items-center justify-center rounded-full text-ink-2 hover:bg-surface-2"
        >
          {Icon.more()}
        </button>
      </div>

      {sheet === "swap" && input && (
        <SwapSheet date={date} item={item} plan={plan} input={input} mealOrder={mealOrder} onClose={() => setSheet(null)} />
      )}
      {sheet === "more" && (
        <Sheet title={item.name} onClose={() => setSheet(null)}>
          <div className="space-y-2">
            <MenuButton
              icon={Icon.star("size-5", favorite)}
              label={favorite ? "Remove from favorites" : "Favorite"}
              hint="Favorites are picked more often."
              onClick={() => {
                toggleFavorite(item.name);
                setSheet(null);
              }}
            />
            <MenuButton
              icon={Icon.lock("size-5", !item.locked)}
              label={item.locked ? "Unlock" : "Lock"}
              hint="Locked items stay put when you regenerate."
              onClick={() => {
                setLocked(date, item.key, !item.locked);
                setSheet(null);
              }}
            />
            <MenuButton
              icon={Icon.ban("size-5")}
              label="Never suggest this"
              hint="Takes it out of this plan and future ones. Undo in settings."
              onClick={() => {
                neverSuggest(item.name, date);
                setSheet(null);
              }}
            />
            <MenuButton
              icon={Icon.trash("size-5")}
              label="Remove from plan"
              onClick={() => {
                removeItem(date, item.key);
                setSheet(null);
              }}
            />
          </div>
        </Sheet>
      )}
    </li>
  );
}

function MenuButton({ icon, label, hint, onClick }: { icon: ReactNode; label: string; hint?: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="press flex w-full items-center gap-3 rounded-2xl bg-surface px-4 py-3 text-left">
      <span className="text-ink-2">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{label}</span>
        {hint && <span className="block text-xs text-ink-2">{hint}</span>}
      </span>
    </button>
  );
}

function SwapSheet({
  date,
  item,
  plan,
  input,
  mealOrder,
  onClose,
}: {
  date: string;
  item: PlanItem;
  plan: Plan;
  input: Omit<OptimizeInput, "keep" | "seed">;
  mealOrder: string[];
  onClose: () => void;
}) {
  const options = useMemo(() => swapOptions(input, plan, item.key, 5, mealOrder), [input, plan, item.key, mealOrder]);
  return (
    <Sheet
      title={`Swap ${item.name}`}
      onClose={onClose}
      header={<p className="mt-0.5 text-sm text-ink-2">Closest fit to your goals first. Same hall and meal.</p>}
    >
      {options.length === 0 ? (
        <p className="py-6 text-center text-sm text-ink-2">Nothing else here fits your preferences.</p>
      ) : (
        <ul className="divide-y divide-line overflow-hidden rounded-[24px] border border-line bg-surface">
          {options.map((o) => (
            <li key={o.item.key}>
              <button
                type="button"
                onClick={() => {
                  replaceItem(date, item.key, o.item);
                  onClose();
                }}
                className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-surface-2"
              >
                <span className="min-w-0 flex-1">
                  <span className="block leading-snug font-semibold">{o.item.name}</span>
                  <span className="block text-xs text-ink-2">
                    {formatServings(o.item.servings)} × {o.item.serving ?? "serving"} · {o.item.station}
                  </span>
                  <span className="mt-1 block text-xs font-semibold text-ink-2 tabular-nums">
                    Day: {signed(o.delta.calories, " cal")}, {signed(o.delta.protein, " g protein")}, {signed(o.delta.fat, " g fat")}
                  </span>
                </span>
                <span className="shrink-0 text-right">
                  <span className="numeral block text-[1.5rem]">{fmt((o.item.nutrition.calories ?? 0) * o.item.servings)}</span>
                  <span className="text-[11px] font-semibold text-ink-2">cal</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Sheet>
  );
}
