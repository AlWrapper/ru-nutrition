// Visual check: node scripts/screenshots.mjs <outDir> [baseUrl]
// Captures the main screens at phone (390px) and desktop (1280px) widths, light and dark.
// Env: SCHEMES=light,dark  VIEWPORTS=phone,desktop  ONLY=plan (shots whose name contains it)
import { mkdirSync } from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

const out = process.argv[2] ?? "screenshots";
const base = process.argv[3] ?? "http://localhost:3000";
mkdirSync(out, { recursive: true });

const GOALS = {
  version: 1,
  goals: { calories: 2200, protein: 140, fat: 70, carbs: null },
  settings: {
    vegan: false,
    vegetarian: false,
    noGluten: false,
    exclude: [],
    halls: ["busch-dining-hall", "livingston-dining-commons", "neilson-dining-hall", "the-atrium"],
    meals: ["breakfast", "lunch", "dinner"],
  },
  favorites: [],
  never: [],
  plans: {},
  logs: {},
};

/** A week of made-up log entries so History has something to show. */
function withHistory(today) {
  const d = structuredClone(GOALS);
  const day = (n) => {
    const t = new Date(`${today}T12:00:00Z`);
    t.setUTCDate(t.getUTCDate() - n);
    return t.toISOString().slice(0, 10);
  };
  const cal = [2050, 2380, 0, 1900, 2150, 2240];
  cal.forEach((c, i) => {
    if (!c) return;
    const date = day(i + 1);
    d.logs[date] = [
      { id: `a${i}`, date, name: "Lunch", servings: 1, nutrition: { calories: c * 0.45, protein: 60 + i * 3, fat: 30, carbs: 100 }, source: "custom", at: "" },
      { id: `b${i}`, date, name: "Dinner", servings: 1, nutrition: { calories: c * 0.55, protein: 70 - i, fat: 38, carbs: 120 }, source: "custom", at: "" },
    ];
  });
  return d;
}

const setPlan = (data) => (page) => page.evaluate((v) => localStorage.setItem("ru-eats:plan", JSON.stringify(v)), data);

async function buildPlan(page) {
  await setPlan(GOALS)(page);
  await page.reload({ waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Build my plan" }).click();
  await page.getByRole("checkbox").first().waitFor();
}

const menu = "/?date=2026-12-14&loc=busch-dining-hall&meal=dinner";
const shots = [
  { name: "home", url: menu },
  { name: "item-sheet", url: `${menu}&item=1926620` },
  { name: "closed", url: "/?date=2026-12-13&loc=busch-dining-hall&meal=breakfast" },
  { name: "search", url: "/search?q=grilled%20chicken" },
  {
    name: "plate",
    url: menu,
    async setup(page) {
      const add = page.getByRole("button", { name: /^Add .* to (my )?plate$/i });
      await add.nth(1).click();
      await add.nth(2).click();
      await page.waitForTimeout(300);
      await page.getByRole("button", { name: /my plate/i }).first().click();
    },
  },
  { name: "plan-empty", url: "/plan" },
  {
    name: "plan-setup",
    url: "/plan",
    async setup(page) {
      await page.getByRole("button", { name: "Set my goals" }).click();
      await page.getByRole("spinbutton").first().fill("1100");
    },
  },
  { name: "plan-generated", url: "/plan", setup: buildPlan },
  {
    name: "plan-generated-scrolled",
    url: "/plan",
    async setup(page) {
      await buildPlan(page);
      await page.getByRole("button", { name: "Regenerate" }).scrollIntoViewIfNeeded();
    },
  },
  {
    name: "plan-swap",
    url: "/plan",
    async setup(page) {
      await buildPlan(page);
      await page.getByRole("button", { name: "Swap" }).nth(1).click();
    },
  },
  {
    name: "plan-more",
    url: "/plan",
    async setup(page) {
      await buildPlan(page);
      await page.getByRole("button", { name: /^More options/ }).first().click();
    },
  },
  {
    name: "plan-logged",
    url: "/plan",
    async setup(page) {
      await buildPlan(page);
      const boxes = page.getByRole("checkbox");
      await boxes.nth(0).click();
      await boxes.nth(1).click();
      await boxes.nth(2).click();
      await page.getByRole("button", { name: /More servings of/ }).first().click();
      await page.getByRole("button", { name: "Log it" }).click();
      await page.getByRole("tab", { name: "Quick entry" }).click();
      await page.getByPlaceholder(/Turkey sandwich/).fill("Iced latte");
      await page.getByRole("spinbutton", { name: /Calories/ }).fill("190");
      await page.getByRole("spinbutton", { name: /Protein/ }).fill("9");
      await page.getByRole("spinbutton", { name: /Fat/ }).fill("7");
      await page.getByRole("button", { name: "Log it" }).last().click();
      await page.waitForTimeout(400);
      await page.evaluate(() => window.scrollTo(0, 0));
    },
  },
  {
    name: "plan-add-food",
    url: "/plan",
    async setup(page) {
      await buildPlan(page);
      await page.getByRole("button", { name: "Add food" }).click();
      await page.getByRole("searchbox").fill("chicken");
    },
  },
  {
    name: "plan-history",
    url: "/plan",
    async setup(page) {
      const today = await page.evaluate(() =>
        new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(new Date()),
      );
      await setPlan(withHistory(today))(page);
      await page.reload({ waitUntil: "networkidle" });
      await page.getByRole("tab", { name: "History" }).click();
    },
  },
  {
    name: "plan-settings",
    url: "/plan",
    async setup(page) {
      await setPlan({ ...GOALS, favorites: [{ key: "rotisserie chicken", name: "Rotisserie Chicken" }], never: [{ key: "tuna salad", name: "Tuna Salad" }] })(page);
      await page.reload({ waitUntil: "networkidle" });
      await page.getByRole("button", { name: "My Plan settings" }).click();
      await page.getByRole("button", { name: "Delete all my data" }).click();
    },
  },
];
const viewports = [
  { tag: "phone", width: 390, height: 844, isMobile: true, deviceScaleFactor: 2 },
  { tag: "desktop", width: 1280, height: 860, isMobile: false, deviceScaleFactor: 1 },
].filter((v) => !process.env.VIEWPORTS || process.env.VIEWPORTS.split(",").includes(v.tag));
const schemes = (process.env.SCHEMES ?? "light").split(",");
const only = process.env.ONLY;

const browser = await chromium.launch();
for (const scheme of schemes)
  for (const vp of viewports) {
    const ctx = await browser.newContext({
      viewport: { width: vp.width, height: vp.height },
      isMobile: vp.isMobile,
      hasTouch: vp.isMobile,
      deviceScaleFactor: vp.deviceScaleFactor,
      colorScheme: scheme,
      timezoneId: "America/New_York",
    });
    // Hide first-visit hints so screenshots show the app itself.
    await ctx.addInitScript(() => localStorage.setItem("ru-eats:a2hs-dismissed", "1"));
    const page = await ctx.newPage();
    for (const s of shots) {
      if (only && !s.name.includes(only)) continue;
      await page.goto(base + s.url, { waitUntil: "networkidle" });
      if (s.setup) await s.setup(page);
      await page.waitForTimeout(900);
      const file = path.join(out, `${vp.tag}-${scheme}-${s.name}.png`);
      await page.screenshot({ path: file });
      console.log("saved", file);
      // Start every shot from a clean slate.
      await page.evaluate(() => {
        for (const k of Object.keys(localStorage)) if (k !== "ru-eats:a2hs-dismissed") localStorage.removeItem(k);
      });
    }
    await ctx.close();
  }
await browser.close();
