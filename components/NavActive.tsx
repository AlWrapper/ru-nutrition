"use client";

import { usePathname } from "next/navigation";

/** Marks its parent link active. A tiny leaf so the rest of the nav stays in the static shell. */
export function NavActive({ href }: { href: string }) {
  const path = usePathname();
  const on = href === "/" ? path === "/" : path === href || path.startsWith(`${href}/`);
  return on ? <span data-active className="sr-only">(current page)</span> : null;
}
