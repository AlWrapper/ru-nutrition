import type { Metadata } from "next";
import { Suspense } from "react";
import { MenuSkeleton } from "@/components/MenuView";
import { SearchView } from "@/components/SearchView";

export const metadata: Metadata = {
  title: "Search",
};

export default function SearchPage() {
  return (
    <>
      <h1 className="pt-2 text-[1.9rem] leading-tight font-extrabold">Find it on campus</h1>
      <p className="mt-1 text-sm text-ink-2">Every item at Busch, Livingston, Neilson and The Atrium.</p>
      <Suspense fallback={<MenuSkeleton />}>
        <SearchView />
      </Suspense>
    </>
  );
}
