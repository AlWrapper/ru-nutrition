import type { Metadata } from "next";
import { Suspense } from "react";
import { MenuSkeleton } from "@/components/MenuView";
import { PlanApp } from "@/components/plan/PlanApp";

export const metadata: Metadata = {
  title: "My Plan",
  description: "Daily goals, a meal plan from the real Rutgers dining menus, and a simple food log. Stored only on your device.",
};

export default function PlanPage() {
  return (
    <>
      <h1 className="pt-2 text-[1.9rem] leading-tight font-extrabold">My Plan</h1>
      <p className="mt-1 mb-4 text-sm text-ink-2">Your goals, built from what&apos;s actually being served.</p>
      <Suspense fallback={<MenuSkeleton />}>
        <PlanApp />
      </Suspense>
    </>
  );
}
