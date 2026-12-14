import { describe, expect, it } from "vitest";
import { classify, sideKind } from "../lib/plan/classify";

const c = (name: string, station: string, calories: number | null, protein: number | null = 0) =>
  classify({ name, nutrition: { calories, protein } as never }, station);

describe("classify (real Rutgers names)", () => {
  it("finds mains", () => {
    expect(c("Rotisserie Lemon Garlic Chicken", "Rotisserie", 310, 31)).toBe("main");
    expect(c("Chinese Salt and Pepper Cod", "Entrees", 138, 25)).toBe("main");
    expect(c("Cheese Pizza", "Pi Pizza", 369, 20)).toBe("main");
    expect(c("Seasoned Chicken Breast", "Salad Bar Proteins", 211, 44)).toBe("main");
    expect(c("Scrambled Eggs", "Cook to Order Bar", 168, 14)).toBe("main");
    expect(c("Vegan Spicy Lentil Stew", "Entrees", 263, 11)).toBe("main");
  });

  it("keeps plain starches and breads as sides", () => {
    expect(c("Baked Brown Rice", "Cantina", 201, 4)).toBe("side");
    expect(c("Jasmine Rice", "Entrees", 210, 4)).toBe("side");
    expect(c("Medium Kaiser Roll", "Breads", 180, 6)).toBe("side");
    expect(c("Plain Greek Chobani Yogurt", "Yogurt Bar", 60, 11)).toBe("side");
    expect(c("Cottage Cheese", "Yogurt Bar", 111, 13)).toBe("side");
  });

  it("finds fruit and vegetables", () => {
    expect(c("Bananas", "Fresh Fruit", 135, 2)).toBe("produce");
    expect(c("Grilled Vegetables", "Rotisserie", 48, 2)).toBe("produce");
    expect(c("Baby Spinach", "Salad Bar", 26, 3)).toBe("produce");
    expect(c("Roasted Cauliflower", "Roasted Vegetables", 55, 3)).toBe("produce");
  });

  it("drops condiments and garnishes", () => {
    for (const [name, station, cal] of [
      ["Ranch Dressing", "Salad Dressing", 103],
      ["Alfredo Sauce", "Pizza & Pasta", 306],
      ["Canola Oil", "Pasta Station", 240],
      ["Lime Wedges", "Cantina Sides", 3],
      ["Wasabi", "Sushi Sides", 13],
      ["Sweet Baby Ray's Barbecue Sauce", "Accompaniments", 54],
      ["Chipotle Mayo", "Pub Sides", 153],
      ["Sliced Provolone Cheese", "Deli Bar Entree", 100],
      ["Granola Oats & Honey", "Yogurt Bar Toppings", 252],
      ["Avocado Mash", "Cantina Sides", 125],
      ["Pork Sausage Crumbles", "Omelet Bar", 190],
      ["Cooked Chicken Strips", "Noodle Bar", 114],
      ["Vegetable Broth", "Soups", 36],
    ] as const)
      // Never food: tiny garnishes are "skip", the rest "condiment".
      expect([name, ["skip", "condiment"].includes(c(name, station, cal, 2))]).toEqual([name, true]);
    expect(c("Ranch Dressing", "Salad Dressing", 103)).toBe("condiment");
  });

  it("keeps dishes whose names happen to end in sauce", () => {
    expect(c("Garlicky Chickpeas in a Zesty Tomato Sauce", "Plant-Based Eats", 78, 4)).not.toBe("condiment");
    expect(c("Penne a La Rosa Sauce", "Grab and Go", 481, 15)).toBe("main");
  });

  it("skips placeholders, missing nutrition, trays and tiny items", () => {
    expect(c("Build Your Own Quesadilla", "CTO Master", 0)).toBe("skip");
    expect(c("Mongolian Station", "CTO Master", 0)).toBe("skip");
    expect(c("Assorted Bagels", "Bagels", null)).toBe("skip");
    expect(c("Bamboo Shoots", "Noodle Bar", 3)).toBe("skip");
    expect(c("Avocado Sushi Rolls", "Sushi", 1488, 23)).toBe("skip");
  });

  it("knows side kinds", () => {
    expect(sideKind("Panini Bread")).toBe("bread");
    expect(sideKind("Jasmine Rice")).toBe("starch");
    expect(sideKind("Belgian Waffles")).toBe("sweet");
    expect(sideKind("8 Oz Skim Milk")).toBe("drink");
    expect(sideKind("Black Beans")).toBe("other");
  });
});
