"use client";

import { use, useEffect, useMemo, useState } from "react";
import { browser } from "react-dom";
import { useIndex, useMenus } from "@/lib/client-data";
import { etDateString, longDate } from "@/lib/dates";
import { buildPlan, removeLog, usePlanData } from "@/lib/plan/hooks";
import { nameKey, planTotals, type MenuSource, type OptimizeInput } from "@/lib/plan/optimize";
import { eatenKeys } from "@/lib/plan/state";
import type { PlanData } from "@/lib/plan/storage";
import { gaps, goalKeys, goalValue, logTotals, remaining, toGoText } from "@/lib/plan/totals";
import type { GoalGap, Goals, Plan, PlanIssue } from "@/lib/plan/types";
import type { IndexFile } from "@/lib/types";
import { EmptyState, Notice } from "../Bits";
import { DateChips } from "../Controls";
import { MenuSkeleton } from "../MenuView";
import { AddFoodSheet, whereLabel } from "./AddFoodSheet";
import { GoalsSheet } from "./GoalsSheet";
import { History } from "./History";
import { PlanItemRow } from "./PlanItemRow";
import { SettingsSheet } from "./SettingsSheet";
import { Card, GOAL_META, GoalBar, Icon, n0 } from "./ui";

export function PlanApp() {
  use(browser("Your plan and log live in this browser's localStorage."));
  const index = useIndex();
  if (index.state === "loading") return <MenuSkeleton />;
  if (index.state === "error") return <Notice tone="warn">Menus couldn&apos;t load ({index.error}).</Notice>;
  if (!index.data) return <EmptyState title="No menus yet" />;
  return <PlanBody index={index.data} />;
}

function PlanBody({ index }: { index: IndexFile }) {
  const data = usePlanData();
  const [today] = useState(() => etDateString());
  const [sheet, setSheet] = useState<"goals" | "settings" | null>(null);
  const [tab, setTab] = useState<"plan" | "history">("plan");
  const [autoBuild, setAutoBuild] = useState(false);
  const dates = index.dates.filter((d) => d >= today);
  const [date, setDate] = useState(() => (dates.includes(today) ? today : (dates[0] ?? today)));

  if (!data.goals)
    return (
      <>
        <Welcome onStart={() => setSheet("goals")} />
        {sheet === "goals" && (
          <GoalsSheet
            index={index}
            goals={null}
            settings={data.settings}
            firstTime
            onClose={() => setSheet(null)}
            onSaved={() => setAutoBuild(true)}
          />
        )}
      </>
    );

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex rounded-full bg-surface-2 p-1" role="tablist" aria-label="My Plan view">
          {(
            [
              ["plan", "Plan"],
              ["history", "History"],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={tab === k}
              onClick={() => setTab(k)}
              className={`rounded-full px-4 py-2 text-sm font-semibold transition-colors ${tab === k ? "bg-surface text-ink shadow-sm" : "text-ink-2"}`}
            >
              {label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setSheet("settings")}
          aria-label="My Plan settings"
          className="press flex size-11 items-center justify-center rounded-full border border-line bg-surface"
        >
          {Icon.gear()}
        </button>
      </div>

      {tab === "plan" ? (
        <>
          {dates.length > 1 && <DateChips dates={dates} today={today} value={date} onChange={setDate} />}
          <PlanDay key={date} index={index} data={data} goals={data.goals} date={date} today={today} autoBuild={autoBuild} />
        </>
      ) : (
        <History data={data} goals={data.goals} today={today} />
      )}

      <p className="pt-2 text-xs leading-relaxed text-ink-2">
        Nutrition values are estimates from Rutgers Dining and can vary by portion. Plans are a starting point, not
        medical advice. Questions about what&apos;s right for you? Rutgers dietitians:{" "}
        <a className="underline" href="mailto:nutrition@dining.rutgers.edu">
          nutrition@dining.rutgers.edu
        </a>
        .
      </p>

      {sheet === "settings" && <SettingsSheet data={data} onClose={() => setSheet(null)} onEditGoals={() => setSheet("goals")} />}
      {sheet === "goals" && (
        <GoalsSheet index={index} goals={data.goals} settings={data.settings} firstTime={false} onClose={() => setSheet(null)} />
      )}
    </div>
  );
}

function Welcome({ onStart }: { onStart: () => void }) {
  return (
    <div className="animate-rise mt-2 overflow-hidden rounded-[28px] bg-surface">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/art/empty.svg" alt="" width={180} height={150} className="mx-auto mt-6" />
      <div className="px-5 pt-2 pb-6">
        <h2 className="text-center text-2xl font-extrabold">A plan from today&apos;s real menus</h2>
        <ol className="mt-4 space-y-3 text-sm">
          {[
            ["Set your goals", "Calories, protein and fat. Takes about 30 seconds."],
            ["Get a plan", "Real plates from your dining halls, close to your goals."],
            ["Tweak and check off", "Swap anything you don't feel like, and tap what you ate."],
          ].map(([t, d], i) => (
            <li key={t} className="flex gap-3">
              <span className="numeral flex size-8 shrink-0 items-center justify-center rounded-full bg-surface-2 text-lg">{i + 1}</span>
              <span>
                <span className="block font-semibold">{t}</span>
                <span className="text-ink-2">{d}</span>
              </span>
            </li>
          ))}
        </ol>
        <button type="button" onClick={onStart} className="press mt-5 w-full rounded-2xl bg-brand py-3.5 text-base font-bold text-white">
          Set my goals
        </button>
        <p className="mt-3 text-center text-xs text-ink-2">No account. Everything stays on this device.</p>
      </div>
    </div>
  );
}

const MEAL_NAME = (index: IndexFile, slug: string) => index.meals.find((m) => m.slug === slug)?.name ?? slug;

function PlanDay({
  index,
  data,
  goals,
  date,
  today,
  autoBuild,
}: {
  index: IndexFile;
  data: PlanData;
  goals: Goals;
  date: string;
  today: string;
  autoBuild: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [add, setAdd] = useState<"plan" | "log" | null>(null);
  const s = data.settings;
  const order = useMemo(() => index.meals.map((m) => m.slug), [index]);

  // Every open menu at the user's halls and meals for this day.
  const pairs = useMemo(
    () =>
      s.halls.flatMap((loc) =>
        s.meals
          .filter((meal) => {
            const sum = index.menus[date]?.[loc]?.[meal];
            return !!sum && sum.status !== "closed";
          })
          .map((meal) => ({ loc, meal })),
      ),
    [s.halls, s.meals, index, date],
  );
  const loaded = useMenus(date, pairs);
  const menus: MenuSource[] | null = useMemo(
    () =>
      loaded.state === "ready"
        ? loaded.data.flatMap((f, i) => (f ? [{ hall: pairs[i].loc, meal: pairs[i].meal, status: f.status, stations: f.stations }] : []))
        : null,
    [loaded, pairs],
  );

  const input: Omit<OptimizeInput, "keep" | "seed"> | null = useMemo(
    () =>
      menus
        ? { date, goals, settings: s, menus, favorites: data.favorites.map((f) => f.key), never: data.never.map((f) => f.key) }
        : null,
    [menus, date, goals, s, data.favorites, data.never],
  );

  const plan = data.plans[date];
  const log = data.logs[date] ?? [];
  const eaten = eatenKeys(data, date);
  const eatenTotals = logTotals(log);
  const planned = plan ? planTotals(plan) : null;
  const favs = new Set(data.favorites.map((f) => f.key));

  const build = (fresh = false) => {
    if (!menus) return;
    setBusy(true);
    // Let the button show "Building…" before the (synchronous, ~0.2 s) optimizer runs.
    setTimeout(() => {
      buildPlan(date, menus, order, fresh);
      setBusy(false);
    }, 30);
  };

  // Right after first-time setup, build the first plan without another tap.
  const hasPlan = !!plan;
  useEffect(() => {
    if (autoBuild && !hasPlan && menus) buildPlan(date, menus, order, true);
  }, [autoBuild, hasPlan, menus, date, order]);

  const offPlan = log.filter((e) => !e.planItemKey);
  const isToday = date === today;

  return (
    <div className="space-y-4">
      <Summary goals={goals} eaten={eatenTotals} planned={planned} isToday={isToday} hasLog={log.length > 0} />

      {!plan ? (
        <Card className="p-5 text-center">
          <h2 className="text-xl font-bold">Plan for {isToday ? "today" : longDate(date)}</h2>
          {pairs.length === 0 ? (
            <p className="mt-1 text-sm text-ink-2">
              None of your halls have menus posted for your meals that day. Try another day, or add halls in settings.
            </p>
          ) : (
            <>
              <p className="mt-1 text-sm text-ink-2">Built from what&apos;s actually being served at your halls.</p>
              <button
                type="button"
                onClick={() => build(true)}
                disabled={!menus || busy}
                className="press mt-4 w-full rounded-2xl bg-brand py-3.5 font-bold text-white disabled:opacity-50"
              >
                {busy ? "Building…" : menus ? "Build my plan" : "Loading menus…"}
              </button>
            </>
          )}
          {loaded.state === "error" && <p className="mt-2 text-sm text-ink-2">Menus couldn&apos;t load ({loaded.error}).</p>}
        </Card>
      ) : (
        <>
          <PlanNotes plan={plan} goals={goals} index={index} />
          {plan.meals
            .filter((m) => m.items.length > 0)
            .map((m) => {
              const halls = [...new Set(m.items.map((i) => i.hall))];
              const cal = planTotals({ meals: [m] }).calories;
              return (
                <section key={m.meal} aria-labelledby={`meal-${m.meal}`}>
                  <div className="mb-2 flex items-baseline justify-between gap-2 px-1">
                    <h2 id={`meal-${m.meal}`} className="text-lg font-bold">
                      {MEAL_NAME(index, m.meal)}
                      <span className="font-sans text-sm font-medium text-ink-2">
                        {" "}
                        at {halls.map((h) => whereLabel(index, h, m.meal).split(" · ")[0]).join(" + ")}
                      </span>
                    </h2>
                    <span className="shrink-0 text-sm text-ink-2 tabular-nums">{n0(cal)} cal</span>
                  </div>
                  <ul className="divide-y divide-line overflow-hidden rounded-[24px] border border-line bg-surface">
                    {m.items.map((item) => (
                      <PlanItemRow
                        key={item.key}
                        date={date}
                        item={item}
                        plan={plan}
                        input={input}
                        mealOrder={order}
                        eaten={eaten.has(item.key)}
                        favorite={favs.has(nameKey(item.name))}
                        where={whereLabel(index, item.hall, item.meal)}
                      />
                    ))}
                  </ul>
                </section>
              );
            })}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setAdd("plan")}
              disabled={!menus}
              className="press flex items-center justify-center gap-1.5 rounded-2xl border border-line bg-surface py-3 font-semibold disabled:opacity-50"
            >
              {Icon.plus()} Add food
            </button>
            <button
              type="button"
              onClick={() => build(false)}
              disabled={!menus || busy}
              className="press flex items-center justify-center gap-1.5 rounded-2xl border border-line bg-surface py-3 font-semibold disabled:opacity-50"
            >
              {Icon.refresh()} {busy ? "Building…" : "Regenerate"}
            </button>
          </div>
          <p className="-mt-2 text-center text-xs text-ink-2">Regenerate keeps locked items and anything you&apos;ve checked off.</p>
        </>
      )}

      <section aria-labelledby="also-h" className="space-y-2">
        <div className="flex items-center justify-between px-1">
          <h2 id="also-h" className="text-lg font-bold">
            {offPlan.length ? "Also eaten" : "Ate something else?"}
          </h2>
          <button type="button" onClick={() => setAdd("log")} className="press flex items-center gap-1 rounded-full bg-surface-2 px-3.5 py-2 text-sm font-semibold">
            {Icon.plus()} Log it
          </button>
        </div>
        {offPlan.length > 0 && (
          <ul className="divide-y divide-line overflow-hidden rounded-[24px] border border-line bg-surface">
            {offPlan.map((e) => (
              <li key={e.id} className="flex items-center gap-3 py-2.5 pr-2.5 pl-4">
                <span className="min-w-0 flex-1">
                  <span className="block leading-snug font-semibold">{e.name}</span>
                  <span className="text-xs text-ink-2">
                    {e.servings !== 1 ? `${e.servings} servings · ` : ""}
                    {e.where}
                  </span>
                </span>
                <span className="numeral text-xl">{e.nutrition.calories === null ? "–" : n0(e.nutrition.calories * e.servings)}</span>
                <button
                  type="button"
                  aria-label={`Remove ${e.name} from your log`}
                  onClick={() => removeLog(date, e.id)}
                  className="press flex size-9 items-center justify-center rounded-full text-ink-2 hover:bg-surface-2"
                >
                  {Icon.trash()}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {add && <AddFoodSheet mode={add} date={date} index={index} menus={menus ?? []} settings={s} onClose={() => setAdd(null)} />}
    </div>
  );
}

function Summary({
  goals,
  eaten,
  planned,
  isToday,
  hasLog,
}: {
  goals: Goals;
  eaten: ReturnType<typeof logTotals>;
  planned: ReturnType<typeof planTotals> | null;
  isToday: boolean;
  hasLog: boolean;
}) {
  const rem = remaining(goals, eaten);
  const left = rem.filter((r) => r.left > 0 && (r.key === "calories" || r.key === "protein"));
  return (
    <Card className="p-4">
      <div className="flex items-baseline justify-between">
        <h2 className="text-lg font-bold">{isToday ? "Today" : "That day"}</h2>
        <span className="flex items-center gap-3 text-[11px] text-ink-2">
          <span className="flex items-center gap-1">
            <span className="h-2 w-3 rounded-full bg-ink" aria-hidden /> eaten
          </span>
          {planned && (
            <span className="flex items-center gap-1">
              <span className="h-2 w-3 rounded-full bg-ink opacity-25" aria-hidden /> planned
            </span>
          )}
        </span>
      </div>
      <dl className="mt-3 space-y-3">
        {goalKeys(goals).map((k) => {
          const goal = goalValue(goals, k);
          const r = rem.find((x) => x.key === k)!;
          const unit = GOAL_META[k].unit;
          return (
            <div key={k}>
              <div className="mb-1 flex items-baseline justify-between text-sm">
                <dt className="flex items-center gap-1.5 font-semibold">
                  <span className={`size-2.5 rounded-full ${GOAL_META[k].dot}`} aria-hidden />
                  {GOAL_META[k].label}
                </dt>
                <dd className="text-ink-2 tabular-nums">
                  <span className="font-semibold text-ink">{n0(eaten[k])}</span> / {n0(goal)} {unit}
                  {planned && <span className="text-xs"> · plan {n0(planned[k])}</span>}
                </dd>
              </div>
              <GoalBar goal={goal} eaten={eaten[k]} planned={planned ? planned[k] : null} barClass={GOAL_META[k].bar} />
              {r.over > 0 && (
                <p className="mt-1 text-xs text-ink-2">
                  {n0(r.over)} {unit} past your goal
                </p>
              )}
            </div>
          );
        })}
      </dl>
      <p className="mt-3 text-sm font-semibold" aria-live="polite">
        {!hasLog
          ? "Tap the circle next to anything you eat to track it here."
          : left.length
            ? left.map(toGoText).join(" · ")
            : "That's your calorie and protein goals covered. Nice."}
      </p>
    </Card>
  );
}

const GOAL_WORD: Record<string, string> = { calories: "Calories", protein: "Protein", fat: "Fat", carbs: "Carbs" };

function gapText(g: GoalGap) {
  const diff = Math.abs(Math.round(g.actual - g.goal));
  const unit = g.key === "calories" ? " cal" : " g";
  return `${GOAL_WORD[g.key]} lands about ${diff.toLocaleString("en-US")}${unit} ${g.actual < g.goal ? "under" : "over"} your goal`;
}

function issueText(i: PlanIssue, index: IndexFile) {
  switch (i.kind) {
    case "no-open-halls":
      return "None of your halls are serving your meals that day.";
    case "meal-closed":
      return `None of your halls serve ${MEAL_NAME(index, i.meal).toLowerCase()} that day, so it's left out.`;
    case "no-main":
      return `Nothing at ${MEAL_NAME(index, i.meal).toLowerCase()} fits your preferences as a main, so it's sides only.`;
  }
}

function PlanNotes({ plan, goals, index }: { plan: Plan; goals: Goals; index: IndexFile }) {
  const off = gaps(goals, planTotals(plan)).filter((g) => !g.within);
  if (off.length === 0 && plan.issues.length === 0) return null;
  return (
    <Notice>
      {off.length > 0 && (
        <p>
          {off.map(gapText).join(". ")} with what&apos;s being served. This is as close as today&apos;s menus get.
        </p>
      )}
      {plan.issues.map((i, n) => (
        <p key={n} className={off.length || n ? "mt-1" : ""}>
          {issueText(i, index)}
        </p>
      ))}
    </Notice>
  );
}
