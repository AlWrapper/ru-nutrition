"use client";

import { useEffect, useState } from "react";
import type { IndexFile, MenuFile, SearchEntry } from "./types";

const cache = new Map<string, Promise<unknown>>();

/** Fetches a static JSON file from /public/data once per page session. 404 resolves to null. */
function load<T>(url: string): Promise<T | null> {
  let p = cache.get(url) as Promise<T | null> | undefined;
  if (!p) {
    p = fetch(url).then(async (res) => {
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`Could not load ${url} (HTTP ${res.status})`);
      return (await res.json()) as T;
    });
    p.catch(() => cache.delete(url));
    cache.set(url, p);
  }
  return p;
}

export type Loadable<T> =
  | { state: "loading" }
  | { state: "error"; error: string }
  | { state: "ready"; data: T };

function useJson<T>(url: string | null): Loadable<T | null> {
  const [result, setResult] = useState<{ url: string | null; value: Loadable<T | null> }>({
    url: null,
    value: { state: "loading" },
  });
  useEffect(() => {
    if (!url) return;
    let alive = true;
    load<T>(url).then(
      (data) => alive && setResult({ url, value: { state: "ready", data } }),
      (err: Error) => alive && setResult({ url, value: { state: "error", error: err.message } }),
    );
    return () => {
      alive = false;
    };
  }, [url]);
  if (!url) return { state: "ready", data: null };
  return result.url === url ? result.value : { state: "loading" };
}

export const useIndex = () => useJson<IndexFile>("/data/index.json");

export const useMenu = (date: string | null, loc: string | null, meal: string | null) =>
  useJson<MenuFile>(date && loc && meal ? `/data/menus/${date}/${loc}/${meal}.json` : null);

/** Loads several menus for one day in parallel. Missing files come back as null. */
export function useMenus(date: string | null, pairs: { loc: string; meal: string }[]): Loadable<(MenuFile | null)[]> {
  const urls = date ? pairs.map((p) => `/data/menus/${date}/${p.loc}/${p.meal}.json`) : [];
  const key = urls.join("|");
  const [result, setResult] = useState<{ key: string; value: Loadable<(MenuFile | null)[]> } | null>(null);
  useEffect(() => {
    let alive = true;
    Promise.all(key ? key.split("|").map((u) => load<MenuFile>(u)) : []).then(
      (data) => alive && setResult({ key, value: { state: "ready", data } }),
      (err: Error) => alive && setResult({ key, value: { state: "error", error: err.message } }),
    );
    return () => {
      alive = false;
    };
  }, [key]);
  return result?.key === key ? result.value : { state: "loading" };
}

export const useSearchIndex = (date: string | null) =>
  useJson<SearchEntry[]>(date ? `/data/search/${date}.json` : null);
