import { Suspense } from "react";
import { LastUpdated } from "./LastUpdated";

export function Footer() {
  return (
    <footer className="border-t border-line pb-28">
      <div className="mx-auto max-w-3xl space-y-2 px-4 py-6 text-xs leading-relaxed text-ink-2">
        <p className="max-w-prose">
          Unofficial student project. Not affiliated with Rutgers Dining Services. Data from Rutgers Dining&apos;s
          public Nutrislice menus. Always confirm allergens with a chef or manager on duty.
        </p>
        <Suspense fallback={<p>Data last updated: checking…</p>}>
          <LastUpdated />
        </Suspense>
      </div>
    </footer>
  );
}
