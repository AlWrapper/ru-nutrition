"use client";

import { useEffect, useId, useRef, useState, type CSSProperties } from "react";
import { stationIcon } from "@/lib/stations";
import type { FoodItem, Station } from "@/lib/types";
import { StationIcon } from "./Bits";
import { ItemRow } from "./ItemRow";

export function StationCard({
  station,
  where,
  onOpen,
  index,
  initialRows,
}: {
  station: Station;
  where: string;
  onOpen: (item: FoodItem) => void;
  index: number;
  /** Rows to render right away (the first screenful). The rest render when the card scrolls near. */
  initialRows: number;
}) {
  const [open, setOpen] = useState(true);
  const eager = initialRows > 0;
  const [near, setNear] = useState(initialRows >= station.items.length);
  const sentinel = useRef<HTMLLIElement>(null);
  const bodyId = useId();
  const count = station.items.length;

  useEffect(() => {
    if (near || !sentinel.current) return;
    const io = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && setNear(true), {
      rootMargin: "400px 0px",
    });
    io.observe(sentinel.current);
    return () => io.disconnect();
  }, [near]);

  return (
    <section
      className={`overflow-hidden rounded-[24px] border border-line bg-surface ${index < 6 ? "animate-rise" : ""}`}
      style={
        {
          animationDelay: `${index * 45}ms`,
          contentVisibility: eager ? undefined : "auto",
          containIntrinsicSize: eager ? undefined : `auto ${70 + count * 92}px`,
        } as CSSProperties
      }
    >
      <h2>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={bodyId}
          onClick={() => setOpen((o) => !o)}
          className="flex w-full items-center gap-3 px-3.5 py-3 text-left"
        >
          <StationIcon name={stationIcon(station.name)} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[1.07rem] leading-tight font-bold">{station.name}</span>
            <span className="font-sans text-xs font-medium text-ink-2">
              {count} {count === 1 ? "item" : "items"}
            </span>
          </span>
          <svg
            viewBox="0 0 20 20"
            className={`size-5 shrink-0 text-ink-2 transition-transform duration-200 ${open ? "rotate-180" : ""}`}
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden
          >
            <path d="M5 8l5 5 5-5" />
          </svg>
        </button>
      </h2>
      <div
        id={bodyId}
        className={`grid transition-[grid-template-rows] duration-300 ease-out ${open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}
        inert={!open}
      >
        <ul className="min-h-0 divide-y divide-line overflow-hidden border-t border-line">
          {(near ? station.items : station.items.slice(0, initialRows)).map((item) => (
            <ItemRow key={item.id} item={item} where={where} onOpen={onOpen} />
          ))}
          {!near && <li ref={sentinel} aria-hidden style={{ height: (count - initialRows) * 92 }} />}
        </ul>
      </div>
    </section>
  );
}
