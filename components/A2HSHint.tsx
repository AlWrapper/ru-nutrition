"use client";

import { use, useEffect, useState } from "react";
import { browser } from "react-dom";

const KEY = "ru-eats:a2hs-dismissed";

type InstallPrompt = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

/** A one-time "Add to Home Screen" hint for first-time mobile visitors. */
export function A2HSHint() {
  use(browser("Checks the device, install state and localStorage."));
  const [visible, setVisible] = useState(false);
  const [installEvent, setInstallEvent] = useState<InstallPrompt | null>(null);
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);

  useEffect(() => {
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true;
    const mobile = window.matchMedia("(pointer: coarse)").matches && window.innerWidth < 900;
    if (standalone || !mobile || localStorage.getItem(KEY)) return;

    const onPrompt = (e: Event) => {
      e.preventDefault();
      setInstallEvent(e as InstallPrompt);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    const t = setTimeout(() => {
      setVisible(true);
      localStorage.setItem(KEY, "1"); // shown once, even if not dismissed
    }, 2500);
    return () => {
      clearTimeout(t);
      window.removeEventListener("beforeinstallprompt", onPrompt);
    };
  }, []);

  if (!visible) return null;
  const close = () => setVisible(false);

  return (
    <div
      role="dialog"
      aria-label="Install RU Eats"
      className="animate-rise fixed inset-x-3 bottom-[calc(max(1rem,env(safe-area-inset-bottom))+4.75rem)] z-40 mx-auto flex max-w-md items-center gap-3 rounded-3xl border border-line bg-surface p-3 shadow-xl"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/art/logo.svg" alt="" width={44} height={44} className="rounded-xl" />
      <div className="min-w-0 flex-1 text-sm">
        <p className="font-bold">Keep RU Eats on your home screen</p>
        <p className="text-ink-2">
          {installEvent
            ? "It opens like an app and works offline."
            : isIOS
              ? "Tap Share, then Add to Home Screen."
              : "Open your browser menu, then Add to Home screen."}
        </p>
      </div>
      {installEvent ? (
        <button
          type="button"
          className="press rounded-full bg-brand px-4 py-2 text-sm font-bold text-white"
          onClick={async () => {
            await installEvent.prompt();
            close();
          }}
        >
          Install
        </button>
      ) : null}
      <button type="button" onClick={close} aria-label="Dismiss" className="press flex size-9 items-center justify-center rounded-full bg-surface-2">
        <svg viewBox="0 0 20 20" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden>
          <path d="M5 5l10 10M15 5L5 15" />
        </svg>
      </button>
    </div>
  );
}
