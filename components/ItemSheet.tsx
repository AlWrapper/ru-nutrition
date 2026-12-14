"use client";

import { useState } from "react";
import { fmt } from "@/lib/filters";
import { proteinPer100Cal } from "@/lib/normalize";
import { addToPlate } from "@/lib/store";
import { allergenLabel, type FoodItem, type Nutrition } from "@/lib/types";
import { CountUp, MacroRing } from "./Bits";
import { DietTag } from "./ItemRow";
import { Sheet } from "./Sheet";

// FDA reference daily values, for the %DV column.
const DV: Partial<Record<keyof Nutrition, number>> = {
  fat: 78,
  satFat: 20,
  cholesterol: 300,
  sodium: 2300,
  carbs: 275,
  fiber: 28,
  addedSugar: 50,
  protein: 50,
  calcium: 1300,
  iron: 18,
  potassium: 4700,
};

function Row({
  label,
  value,
  unit,
  k,
  bold,
  indent,
  thick,
}: {
  label: string;
  value: number | null;
  unit: string;
  k?: keyof Nutrition;
  bold?: boolean;
  indent?: boolean;
  thick?: boolean;
}) {
  const dv = k && DV[k] && value !== null ? Math.round((value / DV[k]!) * 100) : null;
  return (
    <div
      className={`flex justify-between border-t py-[3px] ${thick ? "border-t-[5px]" : ""} border-[#1e1a17] ${indent ? "pl-4" : ""}`}
    >
      <span>
        <span className={bold ? "font-black" : ""}>{label}</span> <span className="tabular-nums">{fmt(value, unit)}</span>
      </span>
      <span className="font-black tabular-nums">{dv !== null ? `${dv}%` : ""}</span>
    </div>
  );
}

const GLUTEN_NOTES: Record<NonNullable<FoodItem["gluten"]>, string> = {
  "wheat-allergen": "tagged as containing wheat.",
  ingredients: "the ingredients list gluten sources",
  oats: "contains oats, which are often cross-contaminated.",
  "no-ingredients": "no ingredient list was posted, so it can't be checked.",
};

/** Item detail: macro ring summary, FDA-style label, allergens, ingredients. */
export function ItemSheet({ item, where, onClose }: { item: FoodItem; where: string; onClose: () => void }) {
  const [sizeIdx, setSizeIdx] = useState(-1); // -1 = default serving
  const [added, setAdded] = useState(0);
  const size = sizeIdx >= 0 ? item.sizes[sizeIdx] : null;
  const n = size ? size.nutrition : item.nutrition;
  const servingLabel = size ? size.label : item.serving;
  const ppc = proteinPer100Cal(n);

  return (
    <Sheet
      title={item.name}
      onClose={onClose}
      header={
        <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-ink-2">
          {where}
          <DietTag item={item} />
        </p>
      }
      footer={
        <button
          type="button"
          onClick={() => {
            addToPlate({ foodId: item.id, name: item.name, size: servingLabel ?? null, nutrition: n, where });
            setAdded((a) => a + 1);
          }}
          className="press w-full rounded-2xl bg-brand py-3.5 text-base font-bold text-white"
        >
          {added ? `Added ${added === 1 ? "" : `${added}× `}✓  Add another` : `Add to plate${servingLabel ? ` (${servingLabel})` : ""}`}
        </button>
      }
    >
      <div className="space-y-5 text-sm">
        {item.description && <p className="text-ink-2">{item.description}</p>}

        {item.sizes.length > 0 && (
          <div className="no-scrollbar -mx-5 flex gap-1.5 overflow-x-auto px-5" role="radiogroup" aria-label="Portion size">
            <button type="button" role="radio" aria-checked={sizeIdx === -1} className={`chip ${sizeIdx === -1 ? "chip-on" : ""}`} onClick={() => setSizeIdx(-1)}>
              {item.serving ?? "Standard"}
            </button>
            {item.sizes.map((s, i) =>
              s.label === item.serving ? null : (
                <button key={s.label} type="button" role="radio" aria-checked={sizeIdx === i} className={`chip ${sizeIdx === i ? "chip-on" : ""}`} onClick={() => setSizeIdx(i)}>
                  {s.label}
                </button>
              ),
            )}
          </div>
        )}

        {item.hasNutrition ? (
          <>
            {/* At a glance */}
            <div className="flex items-center gap-4 rounded-3xl bg-surface p-4">
              <MacroRing protein={n.protein} carbs={n.carbs} fat={n.fat} size={104}>
                <span className="numeral text-[2rem]">{n.calories === null ? "–" : <CountUp value={n.calories} />}</span>
                <span className="text-[11px] font-semibold text-ink-2">calories</span>
              </MacroRing>
              <dl className="grid flex-1 gap-2">
                {(
                  [
                    ["Protein", n.protein, "bg-protein"],
                    ["Carbs", n.carbs, "bg-carbs"],
                    ["Fat", n.fat, "bg-fat"],
                  ] as const
                ).map(([label, v, dot]) => (
                  <div key={label} className="flex items-center justify-between gap-2">
                    <dt className="flex items-center gap-2 text-ink-2">
                      <span className={`size-2.5 rounded-full ${dot}`} aria-hidden />
                      {label}
                    </dt>
                    <dd className="numeral text-xl">{fmt(v, "g")}</dd>
                  </div>
                ))}
                {ppc !== null && <div className="text-xs text-ink-2">{fmt(ppc, "g")} protein per 100 cal</div>}
              </dl>
            </div>

            {/* FDA-style label: always black on white, like the real thing */}
            <section
              aria-label="Nutrition facts"
              className="rounded-md border-[1.5px] border-[#1e1a17] bg-white p-2.5 font-sans text-[13px] text-[#1e1a17]"
            >
              <h3 className="font-sans text-[2rem] leading-none font-black tracking-tight" style={{ fontStretch: "condensed" }}>
                Nutrition Facts
              </h3>
              <p className="mt-1 flex justify-between border-b-[10px] border-[#1e1a17] pb-1 text-[15px]">
                <b>Serving size</b> <b>{servingLabel ?? "not listed"}</b>
              </p>
              <div className="flex items-end justify-between border-b-[5px] border-[#1e1a17] pb-0.5">
                <span>
                  <span className="block text-[11px] font-bold">Amount per serving</span>
                  <span className="text-[1.75rem] leading-none font-black">Calories</span>
                </span>
                <span className="text-[2.4rem] leading-none font-black tabular-nums">{fmt(n.calories)}</span>
              </div>
              <p className="py-0.5 text-right text-[11px] font-black">% Daily Value*</p>
              <Row label="Total Fat" value={n.fat} unit="g" k="fat" bold />
              <Row label="Saturated Fat" value={n.satFat} unit="g" k="satFat" indent />
              <Row label="Trans Fat" value={n.transFat} unit="g" indent />
              <Row label="Cholesterol" value={n.cholesterol} unit="mg" k="cholesterol" bold />
              <Row label="Sodium" value={n.sodium} unit="mg" k="sodium" bold />
              <Row label="Total Carbohydrate" value={n.carbs} unit="g" k="carbs" bold />
              <Row label="Dietary Fiber" value={n.fiber} unit="g" k="fiber" indent />
              <Row label="Total Sugars" value={n.sugar} unit="g" indent />
              {n.addedSugar !== null && <Row label="Includes Added Sugars" value={n.addedSugar} unit="g" k="addedSugar" indent />}
              <Row label="Protein" value={n.protein} unit="g" k="protein" bold />
              <div className="border-t-[10px] border-[#1e1a17]" />
              {n.calcium !== null && <Row label="Calcium" value={n.calcium} unit="mg" k="calcium" />}
              {n.iron !== null && <Row label="Iron" value={n.iron} unit="mg" k="iron" />}
              {n.potassium !== null && <Row label="Potassium" value={n.potassium} unit="mg" k="potassium" />}
              <p className="border-t-[5px] border-[#1e1a17] pt-1 text-[11px] leading-snug">
                * The % Daily Value tells you how much a nutrient in a serving contributes to a daily diet. 2,000 calories a
                day is used for general nutrition advice. “—” means Rutgers Dining didn&apos;t post the value.
              </p>
            </section>
          </>
        ) : (
          <p className="rounded-2xl bg-surface-2 p-4 text-ink">Nutrition information isn&apos;t posted for this item.</p>
        )}

        <section>
          <h3 className="mb-1.5 text-base font-bold">Allergens</h3>
          {item.allergens.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {item.allergens.map((a) => (
                <span key={a} className="rounded-full border border-line bg-surface px-3 py-1 text-xs font-semibold">
                  {allergenLabel(a)}
                </span>
              ))}
            </div>
          ) : (
            <p className="text-ink-2">No allergens tagged.</p>
          )}
          {item.gluten && (
            <p className="mt-2 text-ink-2">
              Gluten: {GLUTEN_NOTES[item.gluten]}
              {item.gluten === "ingredients" && <> ({item.glutenMatches.join(", ")}).</>}
            </p>
          )}
          <p className="mt-3 rounded-2xl bg-surface-2 p-3 text-xs text-ink">
            Tags can be incomplete and recipes change. Always confirm allergens with a chef or manager on duty.
          </p>
        </section>

        <section>
          <h3 className="mb-1.5 text-base font-bold">Ingredients</h3>
          <p className="text-xs leading-relaxed text-ink-2">{item.ingredients ?? "No ingredient list posted."}</p>
        </section>
      </div>
    </Sheet>
  );
}
