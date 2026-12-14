"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { use, useMemo, useState } from "react";
import { browser } from "react-dom";
import { useIndex, useSearchIndex } from "@/lib/client-data";
import { etDateString, longDate } from "@/lib/dates";
import { fmt } from "@/lib/filters";
import { stationIcon } from "@/lib/stations";
import type { IndexFile, SearchEntry } from "@/lib/types";
import { EmptyState, Notice, StationIcon } from "./Bits";
import { DateChips, shortLocation } from "./Controls";
import { MenuSkeleton } from "./MenuView";

const normalize = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

const IDEAS = ["chicken", "tofu", "pancakes", "salmon", "pizza", "oatmeal"];

export function SearchView() {
  use(browser("Reads today's date in Eastern Time."));
  const index = useIndex();
  if (index.state === "loading") return <MenuSkeleton />;
  if (index.state === "error") return <Notice tone="warn">Menus couldn&apos;t load ({index.error}).</Notice>;
  if (!index.data) return <EmptyState title="No menus yet" />;
  return <SearchBody index={index.data} />;
}

function SearchBody({ index }: { index: IndexFile }) {
  const sp = useSearchParams();
  const router = useRouter();
  const [today] = useState(() => etDateString());
  const date =
    (sp.get("date") && index.dates.includes(sp.get("date")!) && sp.get("date")!) ||
    (index.dates.includes(today) ? today : index.dates[0]);
  const [query, setQuery] = useState(sp.get("q") ?? "");
  const rows = useSearchIndex(date);

  const update = (patch: Record<string, string>) => {
    const next = new URLSearchParams(sp.toString());
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    router.replace(`/search?${next.toString()}`, { scroll: false });
  };

  const normalizedQuery = normalize(query);
  const results = useMemo(() => {
    const words = normalizedQuery.split(" ").filter(Boolean);
    if (rows.state !== "ready" || !rows.data || words.length === 0) return [];
    return rows.data.filter((r) => {
      const hay = normalize(`${r.n} ${r.s}`);
      return words.every((t) => hay.includes(t));
    });
  }, [rows, normalizedQuery]);

  const byLocation = useMemo(() => {
    const groups = new Map<string, SearchEntry[]>();
    for (const r of results) groups.set(r.l, [...(groups.get(r.l) ?? []), r]);
    return index.locations.filter((l) => groups.has(l.slug)).map((l) => ({ loc: l, rows: groups.get(l.slug)! }));
  }, [results, index.locations]);

  const mealName = (slug: string) => index.meals.find((m) => m.slug === slug)?.name ?? slug;

  return (
    <div className="space-y-4">
      <div className="sticky top-0 z-30 -mx-4 space-y-3 bg-paper/85 px-4 pt-2 pb-3 backdrop-blur-md">
        <form
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            update({ q: query.trim() });
            (document.activeElement as HTMLElement | null)?.blur();
          }}
          className="relative"
        >
          <label htmlFor="q" className="sr-only">
            Search every dining hall
          </label>
          <svg viewBox="0 0 24 24" className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-ink-2" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden>
            <circle cx="10.5" cy="10.5" r="6.5" />
            <path d="M20 20l-4.8-4.8" />
          </svg>
          <input
            id="q"
            type="search"
            autoFocus
            enterKeyHint="search"
            autoComplete="off"
            placeholder="Grilled chicken, tofu, pancakes…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onBlur={() => update({ q: query.trim() })}
            className="w-full rounded-full border-2 border-line bg-surface py-3.5 pr-4 pl-12 text-base outline-none placeholder:text-ink-2 focus:border-scarlet"
          />
        </form>
        <DateChips dates={index.dates} today={today} value={date} onChange={(d) => update({ date: d, q: query.trim() })} />
      </div>

      {rows.state === "loading" ? (
        <MenuSkeleton />
      ) : rows.state === "error" ? (
        <Notice tone="warn">Search data couldn&apos;t load ({rows.error}).</Notice>
      ) : !rows.data || rows.data.length === 0 ? (
        <EmptyState title="No menus posted">Nothing is posted for {longDate(date)} yet.</EmptyState>
      ) : normalizedQuery === "" ? (
        <div className="space-y-3">
          <p className="text-sm text-ink-2">
            Search {rows.data.length.toLocaleString()} items across all {index.locations.length} dining halls for{" "}
            {longDate(date)}.
          </p>
          <div className="flex flex-wrap gap-1.5">
            {IDEAS.map((idea) => (
              <button
                key={idea}
                type="button"
                className="chip"
                onClick={() => {
                  setQuery(idea);
                  update({ q: idea });
                }}
              >
                {idea}
              </button>
            ))}
          </div>
        </div>
      ) : results.length === 0 ? (
        <EmptyState title={`No “${query.trim()}” on ${longDate(date)}`}>Try a shorter word, like “chicken”, or another day.</EmptyState>
      ) : (
        <div className="space-y-5">
          <p className="text-sm text-ink-2" aria-live="polite">
            {results.length} {results.length === 1 ? "match" : "matches"} in {byLocation.length}{" "}
            {byLocation.length === 1 ? "hall" : "halls"}
          </p>
          {byLocation.map(({ loc, rows: list }, gi) => (
            <section key={loc.slug} className="animate-rise" style={{ animationDelay: `${gi * 60}ms` }}>
              <h2 className="mb-2 text-lg font-bold">
                {shortLocation(loc.name)} <span className="font-sans text-sm font-medium text-ink-2">{list.length}</span>
              </h2>
              <ul className="divide-y divide-line overflow-hidden rounded-[24px] border border-line bg-surface">
                {list.map((r) => (
                  <li key={`${r.l}:${r.id}`}>
                    <Link
                      href={`/?date=${date}&loc=${r.l}&meal=${r.m[0]}&item=${r.id}`}
                      className="flex items-center gap-3 px-3.5 py-3 hover:bg-surface-2"
                    >
                      <StationIcon name={stationIcon(r.s)} className="size-10" />
                      <span className="min-w-0 flex-1">
                        <span className="block leading-snug font-semibold">{r.n}</span>
                        <span className="block truncate text-xs text-ink-2">
                          {r.m.map(mealName).join(" and ")}, {r.s}
                          {r.v === 2 ? ". Vegan" : r.v === 1 ? ". Vegetarian" : ""}
                        </span>
                      </span>
                      <span className="shrink-0 text-right">
                        <span className="numeral block text-[1.6rem]">{fmt(r.c)}</span>
                        <span className="text-[11px] font-semibold text-ink-2">{fmt(r.p, "g")} protein</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
