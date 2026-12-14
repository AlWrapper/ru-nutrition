"use client";

import { useState } from "react";
import { deleteMyData, downloadMyData, neverSuggest, toggleFavorite } from "@/lib/plan/hooks";
import type { NamedItem, PlanData } from "@/lib/plan/storage";
import { goalKeys, goalValue } from "@/lib/plan/totals";
import { Sheet } from "../Sheet";
import { GOAL_META, Icon, n0 } from "./ui";

function NamedList({ items, empty, onRemove, label }: { items: NamedItem[]; empty: string; onRemove: (n: string) => void; label: string }) {
  if (items.length === 0) return <p className="text-sm text-ink-2">{empty}</p>;
  return (
    <ul className="flex flex-wrap gap-1.5">
      {items.map((i) => (
        <li key={i.key}>
          <button type="button" className="chip" onClick={() => onRemove(i.name)} aria-label={`${label} ${i.name}`}>
            {i.name}
            <span aria-hidden className="text-ink-2">
              ×
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

export function SettingsSheet({ data, onEditGoals, onClose }: { data: PlanData; onEditGoals: () => void; onClose: () => void }) {
  const [confirm, setConfirm] = useState(false);
  const g = data.goals;
  return (
    <Sheet title="My Plan settings" onClose={onClose}>
      <div className="space-y-7">
        <section className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-bold">Goals & preferences</h3>
            <button type="button" onClick={onEditGoals} className="press rounded-full bg-surface-2 px-3.5 py-2 text-sm font-semibold">
              Edit
            </button>
          </div>
          {g && (
            <p className="text-sm text-ink-2">
              {goalKeys(g)
                .map((k) => `${n0(goalValue(g, k))} ${k === "calories" ? "cal" : `g ${GOAL_META[k].label.toLowerCase()}`}`)
                .join(" · ")}
            </p>
          )}
        </section>

        <section className="space-y-2">
          <h3 className="flex items-center gap-1.5 text-lg font-bold">
            <span className="text-carbs">{Icon.star("size-4", true)}</span> Favorites
          </h3>
          <NamedList
            items={data.favorites}
            label="Remove favorite"
            empty="Favorite something from a plan item's ⋯ menu and it'll be picked more often."
            onRemove={toggleFavorite}
          />
        </section>

        <section className="space-y-2">
          <h3 className="text-lg font-bold">Never suggest</h3>
          <NamedList
            items={data.never}
            label="Allow again"
            empty="Nothing hidden. Use “Never suggest this” on a plan item to hide it."
            onRemove={(n) => neverSuggest(n)}
          />
        </section>

        <section className="space-y-3">
          <h3 className="text-lg font-bold">Your data</h3>
          <p className="text-sm leading-relaxed text-ink-2">
            Your goals, plans and log stay on this device, in this browser. Nothing is sent to a server and there&apos;s
            no account. Clearing your browser data also clears it.
          </p>
          <button type="button" onClick={downloadMyData} className="press w-full rounded-2xl border border-line bg-surface py-3 font-semibold">
            Export my data (JSON)
          </button>
          {confirm ? (
            <div className="space-y-2 rounded-2xl bg-surface-2 p-3.5">
              <p className="text-sm">This deletes your goals, plans, log, plate and filters from this device. It can&apos;t be undone.</p>
              <div className="flex gap-2">
                <button type="button" onClick={() => setConfirm(false)} className="press flex-1 rounded-2xl border border-line bg-surface py-2.5 font-semibold">
                  Keep it
                </button>
                <button
                  type="button"
                  onClick={() => {
                    deleteMyData();
                    onClose();
                  }}
                  className="press flex-1 rounded-2xl bg-ink py-2.5 font-bold text-paper"
                >
                  Delete everything
                </button>
              </div>
            </div>
          ) : (
            <button type="button" onClick={() => setConfirm(true)} className="press w-full rounded-2xl border border-line py-3 font-semibold text-ink-2">
              Delete all my data
            </button>
          )}
        </section>
      </div>
    </Sheet>
  );
}
