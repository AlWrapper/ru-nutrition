// Decides what part a menu item can play on a plate: a main, a side, fruit/veg, or nothing
// (condiments, garnishes, build-your-own placeholders and items with no usable nutrition).
import type { FoodItem } from "../types";
import type { Role } from "./types";

export type ItemClass = Role | "condiment" | "skip";

/** Stations that only hold sauces, dressings or toppings. "Sides & Sauces" mixes in real sides, so it isn't one. */
const CONDIMENT_STATION = /dressing|accompaniments|toppings$|(?<!sides & )sauces$|sushi sides/i;

/** Item names that are condiments or garnishes when they are the whole name (or close to it). */
const CONDIMENT_END =
  /\b(sauce|dressing|vinaigrette|vinagrette|vinegar|mayo|mayonnaise|ketchup|mustard|relish|oil|oil blend|syrup|gravy|salsa|pico de gallo|wasabi|glaze|aioli|tzatziki|guacamole|hot honey|honey|crunch|sprinkles|croutons|butter|margarine|jelly|jam|cream cheese|sour cream|whipped cream|bacon bits|seasoning|garnish|cup)\)?$/i;

const GARNISH =
  /^(lime|lemon) wedges?$|pickled ginger|^chopped (cilantro|garlic|ginger|onions?|parsley|scallions?)$|^(diced|sliced|chopped) (onions?|tomatoes|peppers?|jalape\w*)|^red onion$|pickle chips|banana peppers|olives|^(shredded|sliced|yellow american|vegan) .*cheese|cheese slices$|^herbed feta|^queso|^shredded lettuce|^lettuce leaves|coconut milk|broth$|^tamari|avocado mash/i;

const PLACEHOLDER = /^(build|create) your own|station$|^chef'?s special$/i;

/** Stations whose dishes are meals on their own. */
const MAIN_STATION =
  /entree|rotisserie|grill|pizza|^pub$|burger bar|proteins|sushi & poke|^scarlet ginger$|specialty|grab|takeout|^kings? hawaiian$|^cantina$|asian inspired|plant-based|sandwich/i;

/** Stations that never hold a main, even when an item is high in protein. */
const NEVER_MAIN_STATION = /yogurt|fruit|^salad bar$|bread|bagel|soup|cereal|bakery|waffle/i;

/** Build-your-own bars: their items are ingredients (raw noodles, omelet fillings, pizza toppings), not plates. */
const COMPONENT_STATION =
  /omelet bar|noodle bar|pasta station|build your own pizza|wok|mongolian|cook to order|custom deli|^deli bar$|bowl (broths|proteins|toppings)|bases$/i;

const PRODUCE_STATION = /fruit|roasted vegetables/i;
const PRODUCE_NAME =
  /greens|lettuce|romaine|spinach|broccoli|vegetable|carrot|green beans|brussel|cauliflower|zucchini|collard|kale|cabbage|cucumber|apple|banana|orange|grapes|melon|berr|strawberr|pineapple|grapefruit|canteloupe|cantaloupe|honeydew|pear|peach|plum|kiwi|edamame|corn|peas|squash|asparagus/i;

/** What sort of side something is, so a plate doesn't end up as three kinds of bread. */
export type SideKind = "bread" | "starch" | "sweet" | "drink" | "fruit" | "other";
const KIND_RULES: [RegExp, SideKind][] = [
  [/apple|banana|orange|grape(s|fruit)?\b|melon|berr(y|ies)|pineapple|canteloupe|cantaloupe|honeydew|pear|peach|plum|kiwi|clementine/i, "fruit"],
  [/bread|roll|bagel|wrap|tortilla|bun\b|muffin|croissant|naan|pita|biscuit|toast|english muffin/i, "bread"],
  [/rice|pasta|penne|ziti|potato|fries|noodle|quinoa|couscous|grits|oatmeal|cereal|mac(aroni)?\b|plantain|bulgur|barley/i, "starch"],
  [/cookie|cake|brownie|donut|pie\b|pudding|ice cream|dessert|danish|pastry|waffle|pancake|french toast/i, "sweet"],
  [/milk|juice|smoothie/i, "drink"],
];
const kindCache = new Map<string, SideKind>();
export function sideKind(name: string): SideKind {
  let k = kindCache.get(name);
  if (!k) {
    k = KIND_RULES.find(([re]) => re.test(name))?.[1] ?? "other";
    kindCache.set(name, k);
  }
  return k;
}

/** One menu serving above this is a tray or a whole roll platter, not a portion. */
const MAX_PORTION_CAL = 1100;
const MIN_FOOD_CAL = 15;

const words = (s: string) => s.trim().split(/\s+/).length;

export function classify(item: Pick<FoodItem, "name" | "nutrition">, station: string): ItemClass {
  const { calories, protein } = item.nutrition;
  const name = item.name.trim();
  if (calories === null || calories < MIN_FOOD_CAL || calories > MAX_PORTION_CAL) return "skip";
  if (/cto master/i.test(station) || PLACEHOLDER.test(name)) return "skip";

  // Sauces and toppings are never "food" on their own. A long name ending in "sauce"
  // ("Garlicky Chickpeas in a Zesty Tomato Sauce") is a dish, so only short names count.
  const isDish = /\b(in|with|w\/)\b/i.test(name) || words(name) > 4;
  if (CONDIMENT_STATION.test(station) && !/sides/i.test(station)) return "condiment";
  if (CONDIMENT_END.test(name) && !isDish) return "condiment";
  if (GARNISH.test(name)) return "condiment";

  const p = protein ?? 0;
  if (COMPONENT_STATION.test(station)) {
    // Cooked-to-order eggs and rice are real foods; raw fillings and bits are not.
    if (/^scrambled eggs|rice|noodles$|lo mein|^grilled /i.test(name) && calories >= 60) return p >= 12 ? "main" : "side";
    return "condiment";
  }
  if (!NEVER_MAIN_STATION.test(station)) {
    if (p >= 12 && calories >= 100) return "main";
    // A big plain starch (rice, a roll) at an entree station is still a side.
    const plainStarch = ["bread", "starch"].includes(sideKind(name)) && !isDish;
    if (MAIN_STATION.test(station) && calories >= 200 && !plainStarch) return "main";
  }
  if ((PRODUCE_STATION.test(station) || PRODUCE_NAME.test(name)) && calories < 200 && p < 12) return "produce";
  return "side";
}
