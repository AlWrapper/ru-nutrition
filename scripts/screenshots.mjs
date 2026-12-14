// Visual check: node scripts/screenshots.mjs <outDir> [baseUrl]
// Captures the main screens at phone (390px) and desktop (1280px) widths, light and dark.
import { mkdirSync } from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

const out = process.argv[2] ?? "screenshots";
const base = process.argv[3] ?? "http://localhost:3000";
mkdirSync(out, { recursive: true });

const menu = "/?date=2026-12-14&loc=busch-dining-hall&meal=dinner";
const shots = [
  { name: "home", url: menu },
  { name: "item-sheet", url: `${menu}&item=1926620` },
  { name: "closed", url: "/?date=2026-12-13&loc=busch-dining-hall&meal=breakfast" },
  { name: "search", url: "/search?q=grilled%20chicken" },
  { name: "plate", url: menu, plate: true },
];
const viewports = [
  { tag: "phone", width: 390, height: 844, isMobile: true, deviceScaleFactor: 2 },
  { tag: "desktop", width: 1280, height: 860, isMobile: false, deviceScaleFactor: 1 },
];
const schemes = (process.env.SCHEMES ?? "light").split(",");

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
      await page.goto(base + s.url, { waitUntil: "networkidle" });
      if (s.plate) {
        const add = page.getByRole("button", { name: /^Add .* to (my )?plate$/i });
        await add.nth(1).click();
        await add.nth(2).click();
        await page.waitForTimeout(300);
        await page.getByRole("button", { name: /my plate/i }).first().click();
      }
      await page.waitForTimeout(900);
      const file = path.join(out, `${vp.tag}-${scheme}-${s.name}.png`);
      await page.screenshot({ path: file });
      console.log("saved", file);
      if (s.plate) await page.evaluate(() => localStorage.removeItem("ru-eats:plate"));
    }
    await ctx.close();
  }
await browser.close();
