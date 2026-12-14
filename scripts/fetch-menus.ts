/**
 * Fetches Rutgers Dining menus from Nutrislice for today + the next 6 days (US/Eastern)
 * and writes them to public/data in this site's own format (see lib/types.ts).
 *
 * Polite by design: one request at a time, a pause between requests, retries with backoff,
 * and a descriptive User-Agent. Run once a day (see .github/workflows/update-menus.yml).
 *
 *   npm run fetch
 */
import { existsSync } from "node:fs";
import { mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { addDays, etDateString, TIMEZONE, weekStart } from "../lib/dates";
import {
  buildStations,
  dayStatus,
  detectRotatingMenu,
  foodIdSignature,
  type RawDay,
} from "../lib/normalize";
import type {
  IndexFile,
  LocationInfo,
  MealInfo,
  MenuFile,
  MenuSummary,
  SearchEntry,
} from "../lib/types";

const API = "https://rutgers.api.nutrislice.com";
const DAYS = 7;
const DELAY_MS = 1500;
const ROOT = path.resolve(__dirname, "..");
const OUT = path.join(ROOT, "public", "data");
const LEARNING_FILE = path.join(ROOT, "data", "menu-learning.json");

const repo = process.env.GITHUB_REPOSITORY;
const USER_AGENT =
  "RU-Nutrition-Student-Project/1.0 (unofficial student nutrition site; fetches once daily" +
  (repo ? `; +https://github.com/${repo}` : "") +
  ")";

// Friendlier names / stable slugs for the menu types Rutgers uses.
const MEAL_ALIASES: Record<string, { slug: string; name: string }> = {
  breakfast: { slug: "breakfast", name: "Breakfast" },
  "lunch-test": { slug: "lunch", name: "Lunch / Brunch" },
  lunch: { slug: "lunch", name: "Lunch / Brunch" },
  dinner: { slug: "dinner", name: "Dinner" },
  "knight-room-takeout": { slug: "late-knight", name: "Late Knight" },
};

type RawSchool = {
  slug: string;
  name: string;
  address?: string | null;
  operating_status?: string | null;
  [day: string]: unknown;
  active_menu_types?: { slug: string; name: string }[];
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let lastRequest = 0;

async function getJson<T>(url: string): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= 3; attempt++) {
    const wait = lastRequest + DELAY_MS - Date.now();
    if (wait > 0) await sleep(wait);
    lastRequest = Date.now();
    try {
      const res = await fetch(url, {
        headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
        signal: AbortSignal.timeout(60_000),
      });
      if (res.status === 404) throw Object.assign(new Error(`404 ${url}`), { permanent: true });
      if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
      return (await res.json()) as T;
    } catch (err) {
      lastError = err;
      if ((err as { permanent?: boolean }).permanent) break;
      console.warn(`  attempt ${attempt} failed: ${(err as Error).message}`);
      await sleep(DELAY_MS * 2 ** attempt);
    }
  }
  throw lastError;
}

async function readJson<T>(file: string): Promise<T | null> {
  try {
    return JSON.parse(await readFile(file, "utf8")) as T;
  } catch {
    return null;
  }
}

async function writeJson(file: string, data: unknown) {
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, JSON.stringify(data));
}

const menuPath = (date: string, loc: string, meal: string) =>
  path.join(OUT, "menus", date, loc, `${meal}.json`);

async function main() {
  const startedAt = new Date();
  const today = etDateString(startedAt);
  const dates = Array.from({ length: DAYS }, (_, i) => addDays(today, i));
  const weeks = [...new Set(dates.map(weekStart))];
  console.log(`Fetching ${dates[0]} … ${dates[DAYS - 1]} (${weeks.length} Nutrislice week(s))`);
  console.log(`User-Agent: ${USER_AGENT}`);

  const schools = await getJson<RawSchool[]>(`${API}/menu/api/schools/?format=json`);
  // operating_status is "open"/"closed" *right now*, so a 4 am run would see every hall closed.
  // Only drop locations that are switched off; days with no menu already come out as "closed".
  const active = schools.filter((s) => !/inactive/i.test(s.operating_status ?? ""));
  if (active.length === 0) {
    console.error(`No active locations in Nutrislice's list (${schools.length} returned); leaving existing data untouched.`);
    process.exit(1);
  }
  const DAY_KEYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
  const hhmm = (v: unknown) => (typeof v === "string" && /^\d{2}:\d{2}/.test(v) ? v.slice(0, 5) : null);
  const locations: LocationInfo[] = active.map((s) => ({
    slug: s.slug,
    name: s.name,
    address: s.address ?? null,
    hours: DAY_KEYS.map((d) => {
      if (s[`${d}_enabled`] === false) return null;
      if (s[`${d}_is_24_hours`] === true) return { open: "00:00", close: "24:00" };
      const open = hhmm(s[`${d}_start`]);
      const close = hhmm(s[`${d}_end`]);
      return open && close ? { open, close } : null;
    }),
  }));

  const mealMap = new Map<string, MealInfo>();
  for (const s of active)
    for (const m of s.active_menu_types ?? []) {
      const alias = MEAL_ALIASES[m.slug] ?? { slug: m.slug, name: m.name };
      if (!mealMap.has(alias.slug)) mealMap.set(alias.slug, { ...alias, nutrisliceSlug: m.slug });
    }
  const meals = [...mealMap.values()];

  const prevIndex = await readJson<IndexFile>(path.join(OUT, "index.json"));
  const learning = (await readJson<Record<string, number[]>>(LEARNING_FILE)) ?? {};
  const fetchedAt = startedAt.toISOString();

  const menus: IndexFile["menus"] = Object.fromEntries(dates.map((d) => [d, {}]));
  let ok = 0;
  let failed = 0;

  for (const school of active) {
    const loc = school.slug;
    for (const d of dates) menus[d][loc] = {};
    const written: Record<string, Record<string, MenuFile>> = {}; // date -> meal -> file

    for (const mt of school.active_menu_types ?? []) {
      const meal = (MEAL_ALIASES[mt.slug] ?? { slug: mt.slug }).slug;
      const days: RawDay[] = [];
      const failedWeeks = new Set<string>();
      for (const w of weeks) {
        const [y, m, d] = w.split("-");
        const url = `${API}/menu/api/weeks/school/${loc}/menu-type/${mt.slug}/${y}/${m}/${d}/?format=json`;
        try {
          const data = await getJson<{ days?: RawDay[] }>(url);
          days.push(...(data.days ?? []));
          ok++;
        } catch (err) {
          failed++;
          failedWeeks.add(w);
          console.error(`  FAILED ${loc}/${mt.slug} week ${w}: ${(err as Error).message}`);
        }
      }

      // Learn which menu_id is the rotating one, and remember it for weeks when the hall is on break.
      const key = `${loc}/${meal}`;
      const rotating = detectRotatingMenu(days);
      if (rotating !== null)
        learning[key] = [rotating, ...(learning[key] ?? []).filter((id) => id !== rotating)].slice(0, 5);
      const rotatingIds = learning[key] ?? [];

      const counts: string[] = [];
      for (const date of dates) {
        const file = menuPath(date, loc, meal);
        if (failedWeeks.has(weekStart(date))) {
          // Keep yesterday's copy rather than wiping good data.
          const prev = prevIndex?.menus?.[date]?.[loc]?.[meal];
          if (prev && existsSync(file)) {
            menus[date][loc][meal] = prev;
            const kept = await readJson<MenuFile>(file);
            if (kept) (written[date] ??= {})[meal] = kept;
            counts.push(`${date.slice(5)}:kept`);
          }
          continue;
        }
        const day = days.find((x) => x.date === date) ?? { date, menu_items: [] };
        const stations = buildStations(day.menu_items ?? []);
        const status = stations.length === 0 ? "closed" : dayStatus(day, rotatingIds);
        const menu: MenuFile = { date, location: loc, meal, status, sameAs: null, fetchedAt, stations };
        (written[date] ??= {})[meal] = menu;
        counts.push(`${date.slice(5)}:${stations.reduce((n, s) => n + s.items.length, 0)}${status === "open" ? "" : `(${status})`}`);
      }
      console.log(`${loc} / ${meal}: ${counts.join(" ")}`);
    }

    // Mark identical menus (e.g. The Atrium serves the same menu at lunch and dinner), then write.
    for (const date of dates) {
      const byMeal = written[date] ?? {};
      const seen = new Map<string, string>(); // signature -> first meal
      for (const meal of meals.map((m) => m.slug)) {
        const menu = byMeal[meal];
        if (!menu) continue;
        if (menu.status !== "closed") {
          const sig = foodIdSignature(menu.stations);
          const first = seen.get(sig);
          menu.sameAs = first ?? null;
          if (!first) seen.set(sig, meal);
        }
        const count = menu.stations.reduce((n, s) => n + s.items.length, 0);
        const summary: MenuSummary = { status: menu.status, count, sameAs: menu.sameAs };
        menus[date][loc][meal] = summary;
        if (menu.status === "closed") await rm(menuPath(date, loc, meal), { force: true });
        else await writeJson(menuPath(date, loc, meal), menu);
      }
    }
  }

  if (ok === 0) {
    console.error("Every request failed; leaving existing data untouched.");
    process.exit(1);
  }

  // Search index per date (one row per food per location; meals merged).
  for (const date of dates) {
    const rows = new Map<string, SearchEntry>();
    for (const loc of locations) {
      for (const meal of meals) {
        const summary = menus[date]?.[loc.slug]?.[meal.slug];
        if (!summary || summary.status === "closed") continue;
        const menu = await readJson<MenuFile>(menuPath(date, loc.slug, meal.slug));
        if (!menu) continue;
        for (const st of menu.stations)
          for (const item of st.items) {
            const k = `${loc.slug}:${item.id}`;
            const row = rows.get(k);
            if (row) {
              if (!row.m.includes(meal.slug)) row.m.push(meal.slug);
              continue;
            }
            rows.set(k, {
              id: item.id,
              n: item.name,
              l: loc.slug,
              m: [meal.slug],
              s: st.name,
              c: item.nutrition.calories,
              p: item.nutrition.protein,
              v: item.vegan ? 2 : item.vegetarian ? 1 : 0,
            });
          }
      }
    }
    await writeJson(path.join(OUT, "search", `${date}.json`), [...rows.values()]);
  }

  // Drop dates that fell out of the window.
  for (const sub of ["menus", "search"]) {
    const dir = path.join(OUT, sub);
    if (!existsSync(dir)) continue;
    for (const name of await readdir(dir)) {
      const date = name.replace(/\.json$/, "");
      if (/^\d{4}-\d{2}-\d{2}$/.test(date) && !dates.includes(date))
        await rm(path.join(dir, name), { recursive: true, force: true });
    }
  }

  const index: IndexFile = { lastUpdated: fetchedAt, timezone: TIMEZONE, dates, locations, meals, menus };
  await writeJson(path.join(OUT, "index.json"), index);
  await mkdir(path.dirname(LEARNING_FILE), { recursive: true });
  await writeFile(LEARNING_FILE, JSON.stringify(learning, null, 2) + "\n");

  const secs = ((Date.now() - startedAt.getTime()) / 1000).toFixed(0);
  console.log(`Done in ${secs}s: ${ok} requests ok, ${failed} failed.`);
  // Partial failures keep the previous copy of the affected menus, so the run still succeeds.
  if (failed > 0) console.log(`::warning::${failed} Nutrislice request(s) failed; kept previous data for those menus.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
