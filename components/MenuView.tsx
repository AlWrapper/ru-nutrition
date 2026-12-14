"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { use, useCallback, useMemo, useState } from "react";
import { browser } from "react-dom";
import { useIndex, useMenu } from "@/lib/client-data";
import { etDateString, longDate, shortDate } from "@/lib/dates";
import { buildView } from "@/lib/filters";
import { rightNow } from "@/lib/now";
import { prefsStore } from "@/lib/store";
import type { FoodItem, IndexFile, MenuSummary } from "@/lib/types";
import { EmptyState, Notice } from "./Bits";
import { DateChips, FiltersBar, HallChips, MealTabs, shortLocation } from "./Controls";
import { ItemRow } from "./ItemRow";
import { ItemSheet } from "./ItemSheet";
import { formatUpdated } from "./LastUpdated";
import { useHall } from "./RightNow";
import { StationCard } from "./StationCard";

const STALE_MS = 36 * 60 * 60 * 1000;

export { Notice };

export function MenuSkeleton() {
  return (
    <div className="mt-4 space-y-3" aria-busy="true" aria-label="Loading menu">
      <div className="flex gap-1.5">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="skeleton h-12 w-14 rounded-2xl" />
        ))}
      </div>
      <div className="flex gap-1.5">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="skeleton h-10 w-24 rounded-full" />
        ))}
      </div>
      <div className="skeleton h-9 w-full rounded-xl" />
      {Array.from({ length: 4 }, (_, i) => (
        <div key={i} className="rounded-[24px] border border-line bg-surface p-3.5">
          <div className="flex items-center gap-3">
            <div className="skeleton size-11 rounded-2xl" />
            <div className="skeleton h-5 w-36 rounded-full" />
          </div>
          <div className="mt-4 space-y-3">
            <div className="skeleton h-4 w-3/4 rounded-full" />
            <div className="skeleton h-4 w-1/2 rounded-full" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function MenuView() {
  use(browser("Reads today's date in Eastern Time and saved preferences from localStorage."));
  const index = useIndex();
  if (index.state === "loading") return <MenuSkeleton />;
  if (index.state === "error")
    return (
      <div className="mt-4">
        <Notice tone="warn">Menus couldn&apos;t load ({index.error}). Check your connection and pull to refresh.</Notice>
      </div>
    );
  if (!index.data) return <EmptyState title="No menus yet">Menu data hasn&apos;t been downloaded. Run npm run fetch.</EmptyState>;
  return <MenuBody index={index.data} />;
}

function MenuBody({ index }: { index: IndexFile }) {
  const sp = useSearchParams();
  const router = useRouter();
  const prefs = prefsStore.use();
  const [now] = useState(() => new Date());
  const today = etDateString(now);
  const loc = useHall(index);
  const rn = rightNow(index, loc, now);

  const setParams = useCallback(
    (patch: Record<string, string | null>) => {
      const next = new URLSearchParams(sp.toString());
      for (const [k, v] of Object.entries(patch)) {
        if (v === null) next.delete(k);
        else next.set(k, v);
      }
      router.replace(`/?${next.toString()}`, { scroll: false });
    },
    [sp, router],
  );

  // ---- Resolve date / meal: URL first, then "right now" ----
  const dates = index.dates;
  const urlDate = sp.get("date");
  const date =
    urlDate && dates.includes(urlDate)
      ? urlDate
      : dates.includes(rn.date)
        ? rn.date
        : (dates.find((d) => d >= today) ?? dates[dates.length - 1]);
  const dayMenus: Record<string, MenuSummary> = index.menus[date]?.[loc] ?? {};
  const isOpen = (m: string) => !!dayMenus[m] && dayMenus[m].status !== "closed";
  const mealSlugs = index.meals.map((m) => m.slug);
  const urlMeal = sp.get("meal");
  const meal =
    urlMeal && mealSlugs.includes(urlMeal)
      ? urlMeal
      : date === rn.date && rn.meal
        ? rn.meal
        : (["lunch", ...mealSlugs].find(isOpen) ?? null);
  const summary = meal ? dayMenus[meal] : undefined;

  const menu = useMenu(date, loc, meal && isOpen(meal) ? meal : null);
  const hall = index.locations.find((l) => l.slug === loc)!;
  const mealInfo = index.meals.find((m) => m.slug === meal);
  const where = `${shortLocation(hall.name)}, ${mealInfo?.name ?? ""}, ${shortDate(date)}`;

  const stations = useMemo(() => (menu.state === "ready" && menu.data ? menu.data.stations : []), [menu]);
  const { view, shown, total } = useMemo(() => buildView(stations, prefs), [stations, prefs]);

  const itemId = Number(sp.get("item"));
  const openItem: FoodItem | undefined = itemId ? stations.flatMap((s) => s.items).find((i) => i.id === itemId) : undefined;
  const openSheet = (item: FoodItem) => setParams({ item: String(item.id) });
  const closeSheet = useCallback(() => setParams({ item: null }), [setParams]);

  const stale = now.getTime() - new Date(index.lastUpdated).getTime() > STALE_MS;
  const mealTabs = index.meals
    .filter((m) => isOpen(m.slug) || m.slug === meal)
    .map((m) => ({ value: m.slug, label: m.name, now: date === rn.date && m.slug === rn.meal && rn.state.kind === "open", closed: !isOpen(m.slug) }));
  const menuKey = `${date}/${loc}/${meal}`;

  return (
    <div className="space-y-4">
      {/* Sticky picker: day, hall, meal */}
      <div className="sticky top-0 z-30 -mx-4 space-y-2 border-b border-line/0 bg-paper/90 px-4 pt-3 backdrop-blur-md [@supports(backdrop-filter:blur(0))]:bg-paper/80">
        <DateChips dates={dates} today={today} value={date} onChange={(d) => setParams({ date: d, meal: null, item: null })} />
        <HallChips
          value={loc}
          options={index.locations.map((l) => ({ value: l.slug, label: shortLocation(l.name) }))}
          onChange={(l) => {
            prefsStore.set((p) => ({ ...p, location: l }));
            setParams({ loc: l, meal: null, item: null });
          }}
        />
        {mealTabs.length > 0 ? (
          <MealTabs options={mealTabs} value={meal} onChange={(m) => setParams({ meal: m, item: null })} />
        ) : (
          <div className="border-b border-line" />
        )}
      </div>

      {stale && (
        <Notice tone="warn">
          These menus were last updated {formatUpdated(index.lastUpdated)} and may be out of date.
          {!dates.includes(today) && " Today's menu isn't available yet."}
        </Notice>
      )}

      {!meal || !summary || summary.status === "closed" ? (
        <EmptyState title={mealTabs.length === 0 ? `${shortLocation(hall.name)} is resting` : "No menu for this meal"}>
          {mealTabs.length === 0
            ? `Nothing is posted for ${longDate(date)}. The hall may be closed for a break or holiday, or the menu isn't up yet.`
            : "Pick another meal or day above."}
        </EmptyState>
      ) : (
        <>
          {summary.status === "limited" && (
            <Notice tone="warn">
              Only the everyday items (salad bar, fruit, breads) are posted for this meal, so {shortLocation(hall.name)} may be
              closed or on a short schedule.
            </Notice>
          )}
          {summary.sameAs && (
            <Notice>Same menu as {index.meals.find((m) => m.slug === summary.sameAs)?.name ?? summary.sameAs} today.</Notice>
          )}

          <FiltersBar prefs={prefs} shown={shown} total={total} />

          {menu.state === "loading" ? (
            <MenuSkeleton />
          ) : menu.state === "error" ? (
            <Notice tone="warn">This menu couldn&apos;t load ({menu.error}). You may be offline.</Notice>
          ) : total === 0 ? (
            <EmptyState title="Nothing listed">This meal has no items posted.</EmptyState>
          ) : shown === 0 ? (
            <EmptyState title="Nothing matches your filters">Try removing a filter to see more of the menu.</EmptyState>
          ) : view.kind === "stations" ? (
            <div key={menuKey} className="space-y-3">
              {view.stations.map((s, i) => {
                // Only the first ~10 rows render up front; the rest render as they scroll into view.
                const rowsBefore = view.stations.slice(0, i).reduce((n, x) => n + x.items.length, 0);
                return (
                  <StationCard
                    key={s.name}
                    station={s}
                    where={where}
                    onOpen={openSheet}
                    index={i}
                    initialRows={Math.max(0, 10 - rowsBefore)}
                  />
                );
              })}
            </div>
          ) : (
            <ul key={`${menuKey}/${prefs.sort}`} className="animate-rise divide-y divide-line overflow-hidden rounded-[24px] border border-line bg-surface">
              {view.items.map(({ item, station }) => (
                <ItemRow key={`${station}:${item.id}`} item={item} station={station} where={where} onOpen={openSheet} />
              ))}
            </ul>
          )}
        </>
      )}

      {openItem && <ItemSheet key={openItem.id} item={openItem} where={where} onClose={closeSheet} />}
    </div>
  );
}
