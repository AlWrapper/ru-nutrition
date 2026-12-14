"use client";

import { useState } from "react";
import { longDate, shortDate, weekday } from "@/lib/dates";
import type { PlanData } from "@/lib/plan/storage";
import { averageIntake, goalKeys, goalValue, lastNDays, logTotals, type DaySummary } from "@/lib/plan/totals";
import type { Goals } from "@/lib/plan/types";
import { EmptyState } from "../Bits";
import { Card, GOAL_META, GoalBar, n0 } from "./ui";

const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** Daily calories for the last 7 days as thin bars, with the goal as a reference line. Tap a bar for details. */
function WeekChart({ days, goal }: { days: DaySummary[]; goal: number }) {
  const [active, setActive] = useState<number | null>(null);
  const W = 320;
  const H = 150;
  const top = 14;
  const base = H - 22;
  const max = Math.max(goal * 1.2, ...days.map((d) => d.totals.calories)) || 1;
  const y = (v: number) => base - (v / max) * (base - top);
  const slot = W / days.length;
  const bw = Math.min(26, slot * 0.5);
  const a = active !== null ? days[active] : null;

  return (
    <figure className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`Calories eaten each day for the last 7 days, compared with your goal of ${n0(goal)}.`}>
        {/* goal reference line */}
        <line x1={0} x2={W} y1={y(goal)} y2={y(goal)} stroke="var(--ink-2)" strokeWidth={1.5} strokeDasharray="4 4" />
        <text x={W} y={y(goal) - 5} textAnchor="end" fontSize="10.5" fontWeight={600} fill="var(--ink-2)">
          Goal {n0(goal)}
        </text>
        <line x1={0} x2={W} y1={base} y2={base} stroke="var(--line)" strokeWidth={1} />
        {days.map((d, i) => {
          const cx = slot * i + slot / 2;
          const v = d.totals.calories;
          const h = Math.max(0, base - y(v));
          const r = Math.min(4, h / 2);
          return (
            <g key={d.date}>
              {d.count > 0 && h > 0 && (
                <path
                  d={`M${cx - bw / 2},${base} V${base - h + r} Q${cx - bw / 2},${base - h} ${cx - bw / 2 + r},${base - h} H${cx + bw / 2 - r} Q${cx + bw / 2},${base - h} ${cx + bw / 2},${base - h + r} V${base} Z`}
                  fill="var(--ink)"
                  opacity={active === null || active === i ? 0.88 : 0.35}
                />
              )}
              {d.count === 0 && <circle cx={cx} cy={base - 4} r={2.5} fill="var(--line)" />}
              <text x={cx} y={H - 6} textAnchor="middle" fontSize="11" fontWeight={active === i ? 700 : 500} fill="var(--ink-2)">
                {DOW[weekday(d.date)]}
              </text>
              {/* generous hit target */}
              <rect
                x={slot * i}
                y={0}
                width={slot}
                height={H}
                fill="transparent"
                tabIndex={0}
                role="button"
                aria-label={`${longDate(d.date)}: ${d.count ? `${n0(v)} calories` : "nothing logged"}`}
                onPointerEnter={() => setActive(i)}
                onPointerLeave={() => setActive(null)}
                onFocus={() => setActive(i)}
                onBlur={() => setActive(null)}
                onClick={() => setActive(active === i ? null : i)}
                className="cursor-pointer outline-none"
              />
            </g>
          );
        })}
      </svg>
      {a && (
        <div
          className="pointer-events-none absolute top-0 rounded-xl bg-ink px-2.5 py-1.5 text-xs text-paper shadow-lg"
          style={{ left: `${Math.min(70, Math.max(0, (active! / days.length) * 100 - 8))}%` }}
        >
          <b>{shortDate(a.date)}</b>
          <br />
          {a.count ? `${n0(a.totals.calories)} cal · ${n0(a.totals.protein)} g protein` : "Nothing logged"}
        </div>
      )}
    </figure>
  );
}

export function History({ data, goals, today }: { data: PlanData; goals: Goals; today: string }) {
  const week = lastNDays(data.logs, today, 7);
  const { avg, daysLogged } = averageIntake(week);
  const past = Object.keys(data.logs)
    .filter((d) => d <= today)
    .sort()
    .reverse()
    .slice(0, 14);

  if (past.length === 0)
    return (
      <EmptyState title="Nothing logged yet">
        Tap the circle next to a plan item when you eat it, or log something else. Your week shows up here.
      </EmptyState>
    );

  return (
    <div className="space-y-4">
      <Card className="p-4">
        <h2 className="text-lg font-bold">This week</h2>
        <p className="text-xs text-ink-2">
          Calories each day. Averages count the {daysLogged} {daysLogged === 1 ? "day" : "days"} you logged.
        </p>
        <div className="mt-3">
          <WeekChart days={week} goal={goals.calories} />
        </div>
        <dl className="mt-3 grid grid-cols-2 gap-2">
          {goalKeys(goals).map((k) => (
            <div key={k} className="rounded-2xl bg-surface-2 px-3 py-2.5">
              <dt className="flex items-center gap-1.5 text-xs font-semibold text-ink-2">
                <span className={`size-2 rounded-full ${GOAL_META[k].dot}`} aria-hidden />
                Avg {GOAL_META[k].label.toLowerCase()}
              </dt>
              <dd className="mt-0.5">
                <span className="numeral text-2xl">{n0(avg[k])}</span>
                <span className="text-xs text-ink-2">
                  {" "}
                  / {n0(goalValue(goals, k))} {GOAL_META[k].unit}
                </span>
              </dd>
            </div>
          ))}
        </dl>
      </Card>

      <section aria-labelledby="days-h">
        <h2 id="days-h" className="mb-2 text-lg font-bold">
          Recent days
        </h2>
        <ul className="divide-y divide-line overflow-hidden rounded-[24px] border border-line bg-surface">
          {past.map((date) => {
            const t = logTotals(data.logs[date]);
            return (
              <li key={date} className="px-4 py-3">
                <div className="flex items-baseline justify-between">
                  <span className="font-semibold">{date === today ? "Today" : longDate(date)}</span>
                  <span className="text-xs text-ink-2">
                    {data.logs[date].length} {data.logs[date].length === 1 ? "item" : "items"}
                  </span>
                </div>
                <div className="mt-2 grid gap-1.5">
                  {goalKeys(goals).map((k) => (
                    <div key={k} className="flex items-center gap-2 text-xs">
                      <span className="w-14 text-ink-2">{GOAL_META[k].label}</span>
                      <span className="flex-1">
                        <GoalBar goal={goalValue(goals, k)} eaten={t[k]} planned={null} barClass={GOAL_META[k].bar} />
                      </span>
                      <span className="w-20 text-right tabular-nums">
                        {n0(t[k])}
                        <span className="text-ink-2"> / {n0(goalValue(goals, k))}</span>
                      </span>
                    </div>
                  ))}
                </div>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
