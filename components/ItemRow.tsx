"use client";

import { useEffect, useState } from "react";
import { fmt } from "@/lib/filters";
import { addToPlate } from "@/lib/store";
import { allergenLabel, type FoodItem } from "@/lib/types";
import { MacroPills } from "./Bits";

export function DietTag({ item }: { item: FoodItem }) {
  if (item.vegan)
    return <span className="rounded-md bg-protein-bg px-1.5 py-px text-[11px] font-bold text-ink">Vegan</span>;
  if (item.vegetarian)
    return <span className="rounded-md bg-protein-bg px-1.5 py-px text-[11px] font-bold text-ink">Vegetarian</span>;
  return null;
}

export function AddButton({ item, where, size = "md" }: { item: FoodItem; where: string; size?: "md" | "lg" }) {
  const [added, setAdded] = useState(0);
  useEffect(() => {
    if (!added) return;
    const t = setTimeout(() => setAdded(0), 900);
    return () => clearTimeout(t);
  }, [added]);
  return (
    <button
      type="button"
      aria-label={`Add ${item.name} to plate`}
      onClick={() => {
        addToPlate({ foodId: item.id, name: item.name, size: item.serving, nutrition: item.nutrition, where });
        setAdded((n) => n + 1);
      }}
      className={`press flex shrink-0 items-center justify-center rounded-full border-2 transition-colors ${
        added ? "border-brand bg-brand text-white" : "border-line text-ink hover:border-scarlet hover:text-scarlet"
      } ${size === "lg" ? "size-12" : "size-10"}`}
    >
      <svg key={added} viewBox="0 0 20 20" className={`size-4.5 ${added ? "animate-pop" : ""}`} fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        {added ? <path d="M4.5 10.5l3.5 3.5 7.5-8" /> : <path d="M10 4v12M4 10h12" />}
      </svg>
    </button>
  );
}

export function ItemRow({
  item,
  where,
  station,
  onOpen,
}: {
  item: FoodItem;
  where: string;
  station?: string;
  onOpen: (item: FoodItem) => void;
}) {
  const n = item.nutrition;
  const meta = [item.serving, station].filter(Boolean).join(", ");
  return (
    <li className="flex items-center gap-3 py-3 pr-3 pl-4">
      <button type="button" onClick={() => onOpen(item)} className="group flex min-w-0 flex-1 items-center gap-3 text-left">
        <span className="min-w-0 flex-1">
          <span className="block leading-snug font-semibold group-hover:underline group-hover:decoration-line group-hover:underline-offset-4">
            {item.name}
          </span>
          <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-ink-2">
            {meta && <span>{meta}</span>}
            <DietTag item={item} />
            {item.allergens.length > 0 && (
              <span className="truncate">Contains {item.allergens.map(allergenLabel).join(", ").toLowerCase()}</span>
            )}
          </span>
          {item.hasNutrition ? (
            <span className="mt-1.5 block">
              <MacroPills protein={n.protein} carbs={n.carbs} fat={n.fat} />
            </span>
          ) : (
            <span className="mt-1 block text-xs text-ink-2 italic">Nutrition not posted</span>
          )}
        </span>
        <span className="w-14 shrink-0 text-right">
          <span className="numeral block text-[1.85rem]">{item.hasNutrition ? fmt(n.calories) : "–"}</span>
          <span className="text-[11px] font-semibold text-ink-2">cal</span>
        </span>
      </button>
      <AddButton item={item} where={where} />
    </li>
  );
}
