import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { NavActive } from "./NavActive";

const STROKE = { fill: "none", stroke: "currentColor", strokeWidth: 2.2, strokeLinecap: "round", strokeLinejoin: "round" } as const;

const TABS: { href: string; label: string; icon: ReactNode }[] = [
  {
    href: "/",
    label: "Menus",
    icon: (
      <svg viewBox="0 0 24 24" className="size-6" {...STROKE} aria-hidden>
        <path d="M5 3v7a2 2 0 0 0 2 2v9M5 3v5M9 3v7a2 2 0 0 1-2 2M17 21V3c-2 1.5-3 4.5-3 9h3" />
      </svg>
    ),
  },
  {
    href: "/search",
    label: "Search",
    icon: (
      <svg viewBox="0 0 24 24" className="size-6" {...STROKE} aria-hidden>
        <circle cx="10.5" cy="10.5" r="6.5" />
        <path d="M20 20l-4.8-4.8" />
      </svg>
    ),
  },
  {
    href: "/plan",
    label: "My Plan",
    icon: (
      <svg viewBox="0 0 24 24" className="size-6" {...STROKE} aria-hidden>
        <rect x="4" y="4" width="16" height="17" rx="3" />
        <path d="M8 2.5v3M16 2.5v3M8 11l2 2 4-4M8 17h8" />
      </svg>
    ),
  },
];

/** Bottom tab bar. Links prerender in the static shell; only the active marker reads the URL. */
export function BottomNav() {
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-paper/92 pb-[env(safe-area-inset-bottom)] backdrop-blur-md"
    >
      <ul className="mx-auto flex max-w-md">
        {TABS.map((t) => (
          <li key={t.href} className="flex-1">
            <Link
              href={t.href}
              className="press group flex h-16 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold text-ink-2 has-data-active:text-scarlet"
            >
              <span className="flex h-7 w-14 items-center justify-center rounded-full transition-colors group-has-data-active:bg-surface-2">
                {t.icon}
              </span>
              {t.label}
              <Suspense fallback={null}>
                <NavActive href={t.href} />
              </Suspense>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
