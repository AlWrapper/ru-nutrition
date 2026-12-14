import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Instrument_Sans } from "next/font/google";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { A2HSHint } from "@/components/A2HSHint";
import { BottomNav } from "@/components/BottomNav";
import { Footer } from "@/components/Footer";
import { PlateFab } from "@/components/PlateFab";
import { ServiceWorker } from "@/components/ServiceWorker";
import "./globals.css";

const display = Bricolage_Grotesque({
  subsets: ["latin"],
  variable: "--font-bricolage",
  axes: ["wdth"],
  display: "swap",
});
const sans = Instrument_Sans({ subsets: ["latin"], variable: "--font-instrument", display: "swap" });

export const metadata: Metadata = {
  title: { default: "RU Eats: what's in the dining hall food", template: "%s · RU Eats" },
  description:
    "Calories, protein, carbs, fat, allergens and ingredients for every meal at Busch, Livingston, Neilson and The Atrium. Unofficial student project.",
  applicationName: "RU Eats",
  appleWebApp: { capable: true, title: "RU Eats", statusBarStyle: "default" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fbf7f2" },
    { media: "(prefers-color-scheme: dark)", color: "#17130f" },
  ],
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en" className={`${display.variable} ${sans.variable}`}>
      <body className="flex min-h-dvh flex-col">
        {/* Every page needs the menu index; start fetching it with the HTML. */}
        <link rel="preload" href="/data/index.json" as="fetch" crossOrigin="anonymous" />
        <a
          href="#main"
          className="sr-only z-50 rounded-lg bg-brand px-3 py-2 text-white focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
        >
          Skip to menu
        </a>
        <header className="mx-auto flex w-full max-w-3xl items-center justify-between px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-2">
          <Link href="/" className="press flex items-center gap-2" aria-label="RU Eats home">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/art/logo.svg" alt="" width={34} height={34} className="rounded-[10px]" />
            <span className="font-display text-[1.45rem] font-extrabold tracking-tight">RU Eats</span>
          </Link>
        </header>
        <main id="main" className="mx-auto w-full max-w-3xl flex-1 px-4 pb-10">
          {children}
        </main>
        <Footer />
        <BottomNav />        <Suspense fallback={null}>
          <PlateFab />
        </Suspense>
        <Suspense fallback={null}>
          <A2HSHint />
        </Suspense>
        <ServiceWorker />
      </body>
    </html>
  );
}
