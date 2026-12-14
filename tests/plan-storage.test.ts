import { describe, expect, it } from "vitest";
import { deleteAll, emptyData, exportAll, LocalPlanRepo, migrate, PLAN_KEY, prune } from "../lib/plan/storage";

class MemoryStorage {
  map = new Map<string, string>();
  get length() {
    return this.map.size;
  }
  key(i: number) {
    return [...this.map.keys()][i] ?? null;
  }
  getItem(k: string) {
    return this.map.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.map.set(k, v);
  }
  removeItem(k: string) {
    this.map.delete(k);
  }
}

describe("plan storage", () => {
  it("round-trips through the local repo", () => {
    const s = new MemoryStorage();
    const repo = new LocalPlanRepo(s);
    expect(repo.load()).toEqual(emptyData());
    const d = { ...emptyData(), goals: { calories: 2000, protein: 120, fat: 65, carbs: null } };
    repo.save(d);
    expect(JSON.parse(s.getItem(PLAN_KEY)!).version).toBe(1);
    expect(repo.load()).toEqual(d);
    repo.clear();
    expect(repo.load()).toEqual(emptyData());
  });

  it("treats corrupt, unknown and newer-version data as empty", () => {
    const s = new MemoryStorage();
    s.setItem(PLAN_KEY, "{not json");
    expect(new LocalPlanRepo(s).load()).toEqual(emptyData());
    expect(migrate(null)).toEqual(emptyData());
    expect(migrate([1, 2])).toEqual(emptyData());
    expect(migrate({ version: 99, goals: { calories: 1, protein: 1, fat: 1 } })).toEqual(emptyData());
  });

  it("migrates a pre-release (unversioned) value and cleans bad fields", () => {
    const d = migrate({
      goals: { calories: 2100, protein: "lots", fat: 70 },
      logs: {
        "2026-12-10": [{ id: "a", name: "Toast", nutrition: { calories: 80 }, servings: 1 }],
        "not-a-date": [],
        "2026-12-11": "garbage",
      },
      settings: { vegan: true, halls: ["busch-dining-hall", 7] },
    });
    expect(d.version).toBe(1);
    expect(d.goals).toBeNull(); // protein wasn't a number
    expect(Object.keys(d.logs)).toEqual(["2026-12-10"]);
    expect(d.settings).toMatchObject({ vegan: true, vegetarian: false, halls: ["busch-dining-hall"], meals: ["breakfast", "lunch", "dinner"] });
  });

  it("prunes old plans but keeps all logs", () => {
    const plan = (date: string) => ({ date, seed: 1, generatedAt: "", meals: [], issues: [] });
    const d = {
      ...emptyData(),
      plans: { "2026-09-01": plan("2026-09-01"), "2026-12-01": plan("2026-12-01") },
      logs: { "2026-09-01": [] },
    };
    const p = prune(d, "2026-12-13");
    expect(Object.keys(p.plans)).toEqual(["2026-12-01"]);
    expect(p.logs).toEqual(d.logs);
    expect(prune(p, "2026-12-13")).toBe(p);
  });

  it("exports and deletes only RU Eats keys", () => {
    const s = new MemoryStorage();
    s.setItem(PLAN_KEY, JSON.stringify(emptyData()));
    s.setItem("ru-eats:plate", '{"items":[]}');
    s.setItem("ru-eats:a2hs-dismissed", "1");
    s.setItem("other-app", "keep me");
    const out = exportAll(s, "2026-12-13T00:00:00Z");
    expect(Object.keys(out.data).sort()).toEqual(["ru-eats:a2hs-dismissed", "ru-eats:plan", "ru-eats:plate"]);
    expect(out.data["ru-eats:a2hs-dismissed"]).toBe(1);
    expect(deleteAll(s)).toBe(3);
    expect([...s.map.keys()]).toEqual(["other-app"]);
  });
});
