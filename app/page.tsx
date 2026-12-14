import { Suspense } from "react";
import { MenuSkeleton, MenuView } from "@/components/MenuView";
import { RightNow, RightNowFallback } from "@/components/RightNow";

export default function Home() {
  return (
    <>
      {/* The hero art is in the static shell so it paints before any data loads. */}
      <section aria-label="Right now" className="relative mt-1 overflow-hidden rounded-[28px] bg-surface-2">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/art/hero.svg"
          alt=""
          width={1200}
          height={440}
          fetchPriority="high"
          className="h-32 w-full object-cover object-[center_35%] sm:h-44"
        />
        <div className="relative -mt-6 rounded-t-[24px] bg-surface px-5 pt-4 pb-5">
          <Suspense fallback={<RightNowFallback />}>
            <RightNow />
          </Suspense>
        </div>
      </section>
      <Suspense fallback={<MenuSkeleton />}>
        <MenuView />
      </Suspense>
    </>
  );
}
