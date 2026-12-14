"use client";

import { usePathname } from "next/navigation";
import { use, useState } from "react";
import { browser } from "react-dom";
import { etDateString } from "@/lib/dates";
import { logFood } from "@/lib/plan/hooks";
import { fmt, plateTotals } from "@/lib/filters";
import { clearPlate, plateStore, setPlateQty } from "@/lib/store";
import { CountUp, MacroRing } from "./Bits";
import { Sheet } from "./Sheet";

function PlateIcon() {
  return (
    <svg viewBox="0 0 32 32" className="size-7" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <circle cx="16" cy="17" r="10" />
      <circle cx="16" cy="17" r="5.5" />
      <path d="M3 6v6a2 2 0 0 0 2 2v12M3 6v5M5 6v5M7 6v6a2 2 0 0 1-2 2M29 6c-2 1-3 4-3 8h3v12" />
    </svg>
  );
}

/** "Build my plate": floating button with a badge, opening a tray with running totals. */
export function PlateFab() {
  use(browser("The plate is stored in localStorage."));
  const { items } = plateStore.use();
  const [open, setOpen] = useState(false);
  const [logged, setLogged] = useState(false);
  const path = usePathname();
  const t = plateTotals(items);
  const count = items.reduce((n, i) => n + i.qty, 0);

  // My Plan has its own totals and buttons; the plate would cover them.
  if (path.startsWith("/plan")) return null;

  const logPlate = () => {
    const date = etDateString();
    for (const i of items)
      logFood(date, {
        name: i.name,
        servings: i.qty,
        nutrition: { calories: i.nutrition.calories, protein: i.nutrition.protein, fat: i.nutrition.fat, carbs: i.nutrition.carbs },
        source: "menu",
        where: i.where,
      });
    setLogged(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`My plate, ${count} ${count === 1 ? "item" : "items"}, ${Math.round(t.calories)} calories`}
        className={`press fixed right-4 bottom-[calc(env(safe-area-inset-bottom)+4.75rem)] z-40 flex h-16 items-center gap-2 rounded-full bg-brand pr-5 pl-4 text-white shadow-[0_10px_30px_-8px_rgba(204,0,51,.6)] sm:right-[max(1rem,calc(50vw-24rem))] ${
          count === 0 ? "pr-4" : ""
        }`}
      >
        <span className="relative">
          <PlateIcon />
          {count > 0 && (
            <span
              key={count}
              className="animate-pop absolute -top-2 -right-2.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-white px-1 text-xs font-black text-[#cc0033] tabular-nums"
            >
              {count}
            </span>
          )}
        </span>
        {count > 0 && (
          <span className="text-left leading-none">
            <span className="numeral block text-2xl">
              <CountUp value={t.calories} />
            </span>
            <span className="text-[11px] font-semibold opacity-85">cal on plate</span>
          </span>
        )}
      </button>

      {open && (
        <Sheet title="My plate" onClose={() => setOpen(false)}>
          {items.length === 0 ? (
            <div className="py-6 text-center">
              <p className="font-display text-lg font-bold">Your plate is empty</p>
              <p className="mt-1 text-sm text-ink-2">Tap + next to any item to add it and see your totals here.</p>
            </div>
          ) : (
            <div className="space-y-4 text-sm">
              <div className="flex items-center gap-4 rounded-3xl bg-surface p-4">
                <MacroRing protein={t.protein} carbs={t.carbs} fat={t.fat} size={112}>
                  <span className="numeral text-[2.1rem]">
                    <CountUp value={t.calories} />
                  </span>
                  <span className="text-[11px] font-semibold text-ink-2">calories</span>
                </MacroRing>
                <dl className="grid flex-1 gap-2">
                  {(
                    [
                      ["Protein", t.protein, "bg-protein"],
                      ["Carbs", t.carbs, "bg-carbs"],
                      ["Fat", t.fat, "bg-fat"],
                    ] as const
                  ).map(([label, v, dot]) => (
                    <div key={label} className="flex items-center justify-between">
                      <dt className="flex items-center gap-2 text-ink-2">
                        <span className={`size-2.5 rounded-full ${dot}`} aria-hidden />
                        {label}
                      </dt>
                      <dd className="numeral text-xl">
                        <CountUp value={v} />g
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
              <p className="text-center text-xs text-ink-2 tabular-nums">
                Fiber {fmt(t.fiber, "g")}, sugar {fmt(t.sugar, "g")}, sodium {fmt(t.sodium, "mg")}
              </p>
              {t.missing > 0 && (
                <p className="rounded-2xl bg-surface-2 px-3.5 py-2.5 text-xs">
                  {t.missing} {t.missing > 1 ? "items are" : "item is"} missing some nutrition values, so these totals may
                  be low.
                </p>
              )}
              <ul className="divide-y divide-line overflow-hidden rounded-3xl border border-line bg-surface">
                {items.map((i) => (
                  <li key={i.key} className="animate-fade flex items-center gap-3 py-2.5 pr-2.5 pl-4">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{i.name}</p>
                      <p className="truncate text-xs text-ink-2">
                        {fmt(i.nutrition.calories)} cal each{i.size ? `, ${i.size}` : ""}. {i.where}
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        aria-label={`Remove one ${i.name}`}
                        onClick={() => setPlateQty(i.key, i.qty - 1)}
                        className="press flex size-9 items-center justify-center rounded-full bg-surface-2 text-lg font-bold"
                      >
                        −
                      </button>
                      <span className="w-6 text-center font-bold tabular-nums" aria-label={`Quantity ${i.qty}`}>
                        {i.qty}
                      </span>
                      <button
                        type="button"
                        aria-label={`Add one more ${i.name}`}
                        onClick={() => setPlateQty(i.key, i.qty + 1)}
                        className="press flex size-9 items-center justify-center rounded-full bg-surface-2 text-lg font-bold"
                      >
                        +
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={logPlate}
                  disabled={logged}
                  className="press rounded-2xl bg-brand py-3 font-bold text-white disabled:opacity-60"
                >
                  {logged ? "Logged in My Plan" : "Log as eaten today"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    clearPlate();
                    setLogged(false);
                    setOpen(false);
                  }}
                  className="press rounded-2xl border border-line py-3 font-semibold"
                >
                  Clear plate
                </button>
              </div>
            </div>
          )}
        </Sheet>
      )}
    </>
  );
}
