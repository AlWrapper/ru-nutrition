"use client";

import { useSyncExternalStore } from "react";
import type { Nutrition } from "./types";

/** How a store reads and writes its value. The default is plain JSON in localStorage. */
export type StoreBackend<T> = { load: () => T | null; save: (v: T) => void; clear: () => void };

function localBackend<T>(key: string, initial: T): StoreBackend<T> {
  return {
    load: () => {
      const raw = window.localStorage.getItem(key);
      return raw ? { ...initial, ...JSON.parse(raw) } : null;
    },
    save: (v) => window.localStorage.setItem(key, JSON.stringify(v)),
    clear: () => window.localStorage.removeItem(key),
  };
}

/** A tiny localStorage-backed store that keeps every component (and tab) in sync. */
export function createStore<T>(key: string, initial: T, backend?: () => StoreBackend<T>) {
  let value: T = initial;
  let loaded = false;
  const listeners = new Set<() => void>();
  const io = () => (backend ? backend() : localBackend(key, initial));

  function read(): T {
    if (!loaded && typeof window !== "undefined") {
      loaded = true;
      try {
        value = io().load() ?? initial;
      } catch {
        /* ignore corrupt storage */
      }
    }
    return value;
  }

  function set(next: T | ((prev: T) => T)) {
    value = typeof next === "function" ? (next as (p: T) => T)(read()) : next;
    try {
      io().save(value);
    } catch {
      /* storage full or disabled: keep in memory */
    }
    listeners.forEach((l) => l());
  }

  /** Forget the stored value (used by "Delete all my data"). */
  function reset() {
    value = initial;
    loaded = true;
    try {
      io().clear();
    } catch {
      /* ignore */
    }
    listeners.forEach((l) => l());
  }

  function subscribe(listener: () => void) {
    listeners.add(listener);
    const onStorage = (e: StorageEvent) => {
      if (e.key !== key) return;
      loaded = false;
      listener();
    };
    window.addEventListener("storage", onStorage);
    return () => {
      listeners.delete(listener);
      window.removeEventListener("storage", onStorage);
    };
  }

  function use(): T {
    return useSyncExternalStore(subscribe, read, () => initial);
  }

  return { use, set, get: read, reset };
}

// ---- Filters & sorting ----

export type SortKey = "menu" | "cal-asc" | "cal-desc" | "protein" | "protein-per-cal";

export type Prefs = {
  vegan: boolean;
  vegetarian: boolean;
  noGluten: boolean;
  exclude: string[];
  sort: SortKey;
  location: string | null;
};

export const prefsStore = createStore<Prefs>("ru-eats:prefs", {
  vegan: false,
  vegetarian: false,
  noGluten: false,
  exclude: [],
  sort: "menu",
  location: null,
});

// ---- Build my plate ----

export type PlateItem = {
  key: string; // `${foodId}:${sizeLabel}`
  foodId: number;
  name: string;
  size: string | null;
  qty: number;
  nutrition: Nutrition;
  where: string; // e.g. "Busch · Dinner"
};

export const plateStore = createStore<{ items: PlateItem[] }>("ru-eats:plate", { items: [] });

export function addToPlate(item: Omit<PlateItem, "qty" | "key">) {
  const key = `${item.foodId}:${item.size ?? ""}`;
  plateStore.set((p) => {
    const existing = p.items.find((i) => i.key === key);
    if (existing) return { items: p.items.map((i) => (i.key === key ? { ...i, qty: i.qty + 1 } : i)) };
    return { items: [...p.items, { ...item, key, qty: 1 }] };
  });
}

export function setPlateQty(key: string, qty: number) {
  plateStore.set((p) => ({
    items: qty <= 0 ? p.items.filter((i) => i.key !== key) : p.items.map((i) => (i.key === key ? { ...i, qty } : i)),
  }));
}

export function clearPlate() {
  plateStore.set({ items: [] });
}
