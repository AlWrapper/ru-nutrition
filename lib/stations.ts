// Maps Rutgers station names (68 of them) onto the 16 illustrated station icons in /public/art/stations.svg.
export type StationIcon =
  | "soup" | "salad" | "pizza" | "pasta" | "noodles" | "sushi" | "burger" | "sandwich"
  | "taco" | "breakfast" | "bakery" | "fruit" | "yogurt" | "plant" | "entree" | "takeout";

const RULES: [RegExp, StationIcon][] = [
  [/soup|broth/, "soup"],
  [/sushi|poke/, "sushi"],
  [/pizza/, "pizza"],
  [/pasta/, "pasta"],
  [/noodle|wok|mongolian|ginger|asian/, "noodles"],
  [/takeout|grab|kiosk|late knight/, "takeout"],
  [/salad|dressing|mezze bases|mezze toppings/, "salad"],
  [/burger|grill|pub/, "burger"],
  [/deli|sandwich|king'?s hawaiian/, "sandwich"],
  [/cantina|chilies|taco|burrito/, "taco"],
  [/omelet|egg|waffle|cereal|breakfast (entrees|proteins|sides)/, "breakfast"],
  [/bagel|bread|bak(ed|ery)|pastr/, "bakery"],
  [/fruit/, "fruit"],
  [/yogurt|dessert|parfait/, "yogurt"],
  [/plant|vegetable|vegan|veggie/, "plant"],
];

export function stationIcon(name: string): StationIcon {
  const n = name.toLowerCase();
  return RULES.find(([re]) => re.test(n))?.[1] ?? "entree";
}
