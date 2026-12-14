"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { use, useState } from "react";
import { browser } from "react-dom";
import { useIndex } from "@/lib/client-data";
import { longDate } from "@/lib/dates";
import { formatClock, rightNow } from "@/lib/now";
import { prefsStore } from "@/lib/store";
import type { IndexFile } from "@/lib/types";
import { shortLocation } from "./Controls";

export function RightNowFallback() {
  return (
    <div aria-hidden>
      <div className="skeleton h-4 w-24 rounded-full" />
      <div className="skeleton mt-3 h-8 w-56 rounded-xl" />
      <div className="skeleton mt-2 h-4 w-40 rounded-full" />
    </div>
  );
}

/** Resolves the hall the user is looking at: URL first, then their last-used hall, then the first hall. */
export function useHall(index: IndexFile): string {
  const sp = useSearchParams();
  const prefs = prefsStore.use();
  const slugs = index.locations.map((l) => l.slug);
  const fromUrl = sp.get("loc");
  if (fromUrl && slugs.includes(fromUrl)) return fromUrl;
  if (prefs.location && slugs.includes(prefs.location)) return prefs.location;
  return slugs[0];
}

export function RightNow() {
  use(browser("Depends on the current time in Eastern Time."));
  const index = useIndex();
  if (index.state !== "ready" || !index.data) return <RightNowFallback />;
  return <RightNowBody index={index.data} />;
}

function RightNowBody({ index }: { index: IndexFile }) {
  const router = useRouter();
  const sp = useSearchParams();
  const loc = useHall(index);
  const [now] = useState(() => new Date());
  const rn = rightNow(index, loc, now);
  const hall = index.locations.find((l) => l.slug === loc)!;
  const mealName = index.meals.find((m) => m.slug === rn.meal)?.name;
  const count = rn.meal ? (index.menus[rn.date]?.[loc]?.[rn.meal]?.count ?? 0) : 0;

  const viewing = { date: sp.get("date"), meal: sp.get("meal") };
  const away = (viewing.date && viewing.date !== rn.date) || (viewing.meal && viewing.meal !== rn.meal);

  let eyebrow: string;
  let headline: string;
  let detail: string;
  const name = shortLocation(hall.name);
  switch (rn.state.kind) {
    case "open":
      eyebrow = "Serving now";
      headline = mealName ? `${mealName} at ${name}` : `${name} is open`;
      detail = `Open until ${formatClock(rn.state.closes)}`;
      break;
    case "before":
      eyebrow = "Up next";
      headline = mealName ? `${mealName} at ${name}` : `${name} opens soon`;
      detail = `Doors open at ${formatClock(rn.state.opens)}`;
      break;
    case "after":
      eyebrow = rn.rolledToTomorrow ? "Tomorrow" : "Closed for tonight";
      headline = mealName ? `${mealName} at ${name}` : `${name} is closed`;
      detail = rn.rolledToTomorrow ? `${name} is closed for the night` : "Check back tomorrow";
      break;
    default:
      eyebrow = "Today";
      headline = `${name} is closed today`;
      detail = `No hours posted for ${longDate(rn.date)}`;
  }
  if (!rn.meal && rn.state.kind !== "closed-today") detail = "No menu posted yet";

  return (
    <div className="animate-fade flex items-end justify-between gap-4">
      <div className="min-w-0">
        <p className="flex items-center gap-1.5 text-sm font-semibold text-scarlet">
          {rn.state.kind === "open" && (
            <span className="relative flex size-2" aria-hidden>
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-scarlet opacity-60 motion-reduce:hidden" />
              <span className="relative inline-flex size-2 rounded-full bg-scarlet" />
            </span>
          )}
          {eyebrow}
        </p>
        <h1 className="mt-0.5 text-[1.65rem] leading-tight font-extrabold sm:text-3xl">{headline}</h1>
        <p className="mt-1 text-sm text-ink-2">
          {detail}
          {count > 0 && <>. {count} items on the menu</>}
        </p>
      </div>
      {away && rn.meal && (
        <button
          type="button"
          onClick={() => router.replace(`/?loc=${loc}&date=${rn.date}&meal=${rn.meal}`, { scroll: false })}
          className="press shrink-0 rounded-full bg-brand px-4 py-2.5 text-sm font-bold text-white"
        >
          Show now
        </button>
      )}
    </div>
  );
}
