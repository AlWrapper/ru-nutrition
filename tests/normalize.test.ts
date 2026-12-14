import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { addDays, weekStart } from "../lib/dates";
import {
  buildStations,
  dayStatus,
  detectRotatingMenu,
  normalizeFood,
  proteinPer100Cal,
  scanGluten,
  servingLabel,
  tidyName,
  type RawDay,
  type RawFood,
} from "../lib/normalize";

const SAMPLES = path.join(__dirname, "..", "samples");
const sample = (name: string) =>
  JSON.parse(readFileSync(path.join(SAMPLES, name), "utf8")) as { days: RawDay[] };

describe("normalizeFood", () => {
  it("keeps missing nutrition as null", () => {
    const f = normalizeFood({ id: 1, name: "MYSTERY", rounded_nutrition_info: { calories: 120, g_protein: null } });
    expect(f.nutrition.calories).toBe(120);
    expect(f.nutrition.protein).toBeNull();
    expect(f.nutrition.sodium).toBeNull();
    expect(f.hasNutrition).toBe(true);
  });

  it("marks items with no nutrition at all", () => {
    const f = normalizeFood({ id: 2, name: "x", has_nutrition_info: false, rounded_nutrition_info: null });
    expect(f.hasNutrition).toBe(false);
  });

  it("counts vegan as vegetarian and reads allergens", () => {
    const raw: RawFood = {
      id: 3,
      name: "TOFU BOWL",
      icons: {
        food_icons: [
          { slug: "vegan", behavior: 2 },
          { slug: "soy", behavior: 1 },
          { slug: "low-carbon-footprint", behavior: 2 },
        ],
      },
      ingredients: "TOFU, RICE",
    };
    const f = normalizeFood(raw);
    expect(f.vegan).toBe(true);
    expect(f.vegetarian).toBe(true);
    expect(f.allergens).toEqual(["soy"]);
    expect(f.carbon).toBe("low");
    expect(f.name).toBe("Tofu Bowl");
  });
});

describe("scanGluten", () => {
  it("flags the wheat allergen first", () => {
    expect(scanGluten(["wheat"], "FLOUR").gluten).toBe("wheat-allergen");
  });
  it("flags malt vinegar but not maltodextrin or buckwheat", () => {
    expect(scanGluten([], "POTATOES, MALT VINEGAR").gluten).toBe("ingredients");
    expect(scanGluten([], "CORN, MALTODEXTRIN, SALT").gluten).toBeNull();
    expect(scanGluten([], "BUCKWHEAT NOODLES").gluten).toBeNull();
  });
  it("flags barley, rye and soy sauce", () => {
    expect(scanGluten([], "PEARL BARLEY").glutenMatches).toContain("barley");
    expect(scanGluten([], "RYE BREAD").glutenMatches).toContain("rye");
    expect(scanGluten([], "SOY SAUCE (WATER, SOYBEANS)").glutenMatches).toContain("soy sauce");
  });
  it("treats oats and missing ingredients as uncertain", () => {
    expect(scanGluten([], "ROLLED OATS, HONEY").gluten).toBe("oats");
    expect(scanGluten([], null).gluten).toBe("no-ingredients");
  });
});

describe("helpers", () => {
  it("protein per 100 calories", () => {
    expect(proteinPer100Cal({ protein: 20, calories: 200 })).toBe(10);
    expect(proteinPer100Cal({ protein: 0, calories: 0 })).toBeNull();
    expect(proteinPer100Cal({ protein: 5, calories: null })).toBeNull();
  });
  it("serving labels", () => {
    expect(servingLabel("8", "ozl")).toBe("8 fl oz");
    expect(servingLabel(null, null)).toBeNull();
  });
  it("tidies names", () => {
    expect(tidyName("CREAM OF SPINACH SOUP")).toBe("Cream of Spinach Soup");
    expect(tidyName("Already Nice")).toBe("Already Nice");
  });
  it("dates", () => {
    expect(weekStart("2026-12-17")).toBe("2026-12-13");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });
});

// Raw samples are gitignored; these tests run only where they exist locally.
describe.skipIf(!existsSync(SAMPLES))("real Nutrislice samples", () => {
  let normal: { days: RawDay[] };
  let breakWeek: { days: RawDay[] };
  beforeAll(() => {
    normal = sample("busch-dining-hall_dinner_2026-12-13.json");
    breakWeek = sample("busch-dining-hall_dinner_week-of-2026-12-20_break.json");
  });

  it("groups a real day into stations", () => {
    const stations = buildStations(normal.days[0].menu_items ?? []);
    expect(stations.length).toBe(20);
    expect(stations[0].name).toBe("Soups");
    expect(stations.reduce((n, s) => n + s.items.length, 0)).toBe(186);
  });

  it("detects the rotating menu and limited (break) days", () => {
    const rotating = detectRotatingMenu(normal.days);
    expect(rotating).toBe(287974);
    const byDate = Object.fromEntries(breakWeek.days.map((d) => [d.date, dayStatus(d, [rotating!])]));
    expect(byDate["2026-12-22"]).toBe("open");
    expect(byDate["2026-12-23"]).toBe("limited");
    expect(byDate["2026-12-25"]).toBe("limited");
  });

  it("reports empty days as closed", () => {
    expect(dayStatus({ date: "2027-01-17", menu_items: [] }, [287974])).toBe("closed");
  });
});
