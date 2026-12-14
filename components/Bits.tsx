"use client";

import type { ReactNode } from "react";
import { fmt } from "@/lib/filters";
import type { StationIcon as IconName } from "@/lib/stations";
import { useCountUp } from "@/lib/useCountUp";

export function StationIcon({ name, className = "size-11" }: { name: IconName; className?: string }) {
  return (
    <span className={`flex shrink-0 items-center justify-center rounded-2xl bg-[#f4e6d8] ${className}`} aria-hidden>
      <svg viewBox="0 0 48 48" className="size-[78%]">
        <use href={`/art/stations.svg#${name}`} />
      </svg>
    </span>
  );
}

const MACROS = {
  protein: { label: "Protein", short: "P", dot: "bg-protein", bg: "bg-protein-bg" },
  carbs: { label: "Carbs", short: "C", dot: "bg-carbs", bg: "bg-carbs-bg" },
  fat: { label: "Fat", short: "F", dot: "bg-fat", bg: "bg-fat-bg" },
} as const;
export type Macro = keyof typeof MACROS;

/** A small colored pill: "● P 11g". Color is a key, not a judgement. */
export function MacroPill({ macro, grams }: { macro: Macro; grams: number | null }) {
  const m = MACROS[macro];
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums ${m.bg}`}>
      <span className={`size-1.5 rounded-full ${m.dot}`} aria-hidden />
      <span className="sr-only">{m.label}</span>
      <span aria-hidden className="text-ink-2">
        {m.short}
      </span>
      {fmt(grams, "g")}
    </span>
  );
}

export function MacroPills({ protein, carbs, fat }: { protein: number | null; carbs: number | null; fat: number | null }) {
  return (
    <span className="flex flex-wrap gap-1">
      <MacroPill macro="protein" grams={protein} />
      <MacroPill macro="carbs" grams={carbs} />
      <MacroPill macro="fat" grams={fat} />
    </span>
  );
}

/** Donut of where the calories come from (protein 4, carbs 4, fat 9 kcal per gram). */
export function MacroRing({
  protein,
  carbs,
  fat,
  size = 96,
  children,
}: {
  protein: number | null;
  carbs: number | null;
  fat: number | null;
  size?: number;
  children?: ReactNode;
}) {
  const kcal = [(protein ?? 0) * 4, (carbs ?? 0) * 4, (fat ?? 0) * 9];
  const total = kcal.reduce((a, b) => a + b, 0);
  const r = 40;
  const c = 2 * Math.PI * r;
  const colors = ["var(--protein)", "var(--carbs)", "var(--fat)"];
  let offset = 0;
  const label =
    total > 0
      ? `Calories from protein ${Math.round((kcal[0] / total) * 100)}%, carbs ${Math.round((kcal[1] / total) * 100)}%, fat ${Math.round((kcal[2] / total) * 100)}%`
      : "Macro breakdown not available";
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} role="img" aria-label={label}>
      <svg viewBox="0 0 100 100" className="size-full -rotate-90">
        <circle cx="50" cy="50" r={r} fill="none" stroke="var(--surface-2)" strokeWidth="12" />
        {total > 0 &&
          kcal.map((k, i) => {
            const len = (k / total) * c;
            const seg = (
              <circle
                key={i}
                cx="50"
                cy="50"
                r={r}
                fill="none"
                stroke={colors[i]}
                strokeWidth="12"
                strokeDasharray={`${Math.max(0, len - 1.5)} ${c}`}
                strokeDashoffset={-offset}
                className="transition-[stroke-dasharray,stroke-dashoffset] duration-500"
              />
            );
            offset += len;
            return seg;
          })}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">{children}</div>
    </div>
  );
}

export function CountUp({ value, decimals = 0 }: { value: number; decimals?: number }) {
  const v = useCountUp(value);
  return <>{decimals ? v.toFixed(decimals) : Math.round(v).toLocaleString()}</>;
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="animate-rise flex flex-col items-center px-6 py-10 text-center">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/art/empty.svg" alt="" width={180} height={150} className="mb-3" />
      <h2 className="text-xl font-bold">{title}</h2>
      {children && <div className="mt-1 max-w-xs text-sm text-ink-2">{children}</div>}
    </div>
  );
}

export function Notice({ tone = "info", children }: { tone?: "info" | "warn"; children: ReactNode }) {
  const cls =
    tone === "warn"
      ? "bg-[#fff3d6] text-[#5c4300] dark:bg-[#3a2e12] dark:text-[#f6dd9c]"
      : "bg-surface-2 text-ink";
  return <div className={`rounded-2xl px-4 py-3 text-sm ${cls}`}>{children}</div>;
}
