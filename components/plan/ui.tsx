"use client";

import type { ReactNode } from "react";
import type { GoalKey } from "@/lib/plan/types";

export function formatServings(s: number): string {
  const whole = Math.floor(s);
  const half = s - whole >= 0.5;
  if (whole === 0) return "½";
  return `${whole}${half ? "½" : ""}`;
}

export const GOAL_META: Record<GoalKey, { label: string; unit: string; bar: string; dot: string }> = {
  calories: { label: "Calories", unit: "cal", bar: "bg-ink", dot: "bg-ink" },
  protein: { label: "Protein", unit: "g", bar: "bg-protein", dot: "bg-protein" },
  fat: { label: "Fat", unit: "g", bar: "bg-fat", dot: "bg-fat" },
  carbs: { label: "Carbs", unit: "g", bar: "bg-carbs", dot: "bg-carbs" },
};

export const n0 = (v: number) => Math.round(v).toLocaleString("en-US");

const STROKE = { fill: "none", stroke: "currentColor", strokeWidth: 2.2, strokeLinecap: "round", strokeLinejoin: "round" } as const;

export const Icon = {
  check: (c = "size-4") => (
    <svg viewBox="0 0 20 20" className={c} {...STROKE} strokeWidth={2.8} aria-hidden>
      <path d="M4.5 10.5l3.5 3.5 7.5-8" />
    </svg>
  ),
  lock: (c = "size-4", open = false) => (
    <svg viewBox="0 0 20 20" className={c} {...STROKE} aria-hidden>
      <rect x="4" y="9" width="12" height="8.5" rx="2" />
      <path d={open ? "M7 9V6.5a3 3 0 0 1 5.8-1" : "M7 9V6.5a3 3 0 0 1 6 0V9"} />
    </svg>
  ),
  swap: (c = "size-4") => (
    <svg viewBox="0 0 20 20" className={c} {...STROKE} aria-hidden>
      <path d="M4 7h11l-3-3M16 13H5l3 3" />
    </svg>
  ),
  more: (c = "size-4") => (
    <svg viewBox="0 0 20 20" className={c} fill="currentColor" aria-hidden>
      <circle cx="4.5" cy="10" r="1.7" />
      <circle cx="10" cy="10" r="1.7" />
      <circle cx="15.5" cy="10" r="1.7" />
    </svg>
  ),
  star: (c = "size-4", filled = false) => (
    <svg viewBox="0 0 20 20" className={c} {...STROKE} fill={filled ? "currentColor" : "none"} aria-hidden>
      <path d="M10 2.8l2.2 4.6 5 .7-3.6 3.5.9 5L10 14.2l-4.5 2.4.9-5L2.8 8.1l5-.7z" />
    </svg>
  ),
  gear: (c = "size-5") => (
    <svg viewBox="0 0 24 24" className={c} {...STROKE} aria-hidden>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 2.5v2.2M12 19.3v2.2M4.6 4.6l1.6 1.6M17.8 17.8l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.6 19.4l1.6-1.6M17.8 6.2l1.6-1.6" />
    </svg>
  ),
  plus: (c = "size-4") => (
    <svg viewBox="0 0 20 20" className={c} {...STROKE} strokeWidth={2.6} aria-hidden>
      <path d="M10 4v12M4 10h12" />
    </svg>
  ),
  refresh: (c = "size-4") => (
    <svg viewBox="0 0 20 20" className={c} {...STROKE} aria-hidden>
      <path d="M16 10a6 6 0 1 1-1.8-4.3M16 3.5v3.2h-3.2" />
    </svg>
  ),
  ban: (c = "size-4") => (
    <svg viewBox="0 0 20 20" className={c} {...STROKE} aria-hidden>
      <circle cx="10" cy="10" r="6.5" />
      <path d="M5.5 14.5l9-9" />
    </svg>
  ),
  trash: (c = "size-4") => (
    <svg viewBox="0 0 20 20" className={c} {...STROKE} aria-hidden>
      <path d="M4 6h12M8 6V4h4v2M5.5 6l.8 10h7.4l.8-10" />
    </svg>
  ),
};

export function ServingsStepper({
  value,
  onChange,
  label,
}: {
  value: number;
  onChange: (v: number) => void;
  label: string;
}) {
  return (
    <div className="flex items-center rounded-full bg-surface-2" role="group" aria-label={`Servings of ${label}`}>
      <button
        type="button"
        aria-label={`Fewer servings of ${label}`}
        disabled={value <= 0.5}
        onClick={() => onChange(Math.max(0.5, value - 0.5))}
        className="press flex size-9 items-center justify-center rounded-full text-lg font-bold disabled:opacity-35"
      >
        −
      </button>
      <span className="min-w-9 text-center text-sm font-bold tabular-nums" aria-live="polite">
        {formatServings(value)}
        <span className="sr-only"> servings</span>
      </span>
      <button
        type="button"
        aria-label={`More servings of ${label}`}
        disabled={value >= 2}
        onClick={() => onChange(Math.min(2, value + 0.5))}
        className="press flex size-9 items-center justify-center rounded-full text-lg font-bold disabled:opacity-35"
      >
        +
      </button>
    </div>
  );
}

/**
 * One goal as a bar: solid = eaten, light = planned, a tick at the goal.
 * Anything past the goal is drawn in a neutral ink, never red.
 */
export function GoalBar({
  goal,
  eaten,
  planned,
  barClass,
}: {
  goal: number;
  eaten: number;
  planned: number | null;
  barClass: string;
}) {
  const max = Math.max(goal * 1.15, eaten, planned ?? 0) || 1;
  const pct = (v: number) => `${Math.min(100, (v / max) * 100)}%`;
  const within = Math.min(eaten, goal);
  const over = Math.max(0, eaten - goal);
  return (
    <div className="relative h-3 w-full overflow-hidden rounded-full bg-surface-2" aria-hidden>
      {planned !== null && planned > 0 && (
        <div className={`absolute inset-y-0 left-0 rounded-full opacity-25 ${barClass}`} style={{ width: pct(planned) }} />
      )}
      <div
        className={`absolute inset-y-0 left-0 rounded-full transition-[width] duration-500 ${barClass}`}
        style={{ width: pct(within) }}
      />
      {over > 0 && (
        <div
          className="absolute inset-y-0 rounded-r-full bg-ink-2/60 transition-[width] duration-500"
          style={{ left: pct(goal), width: pct(over) }}
        />
      )}
      <div className="absolute inset-y-0 w-0.5 bg-paper" style={{ left: pct(goal) }} />
    </div>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-[24px] border border-line bg-surface ${className}`}>{children}</div>;
}
