"use client";

import { useState } from "react";
import { centsToInput, formatPrice, parsePriceToCents } from "@/lib/format";
import { field } from "@/components/ui/styles";

const pctToInput = (n: number | null | undefined) => (n === null || n === undefined ? "" : String(n).replace(".", ","));
const parsePct = (s: string) => {
  const raw = s.trim().replace(",", ".");
  if (!raw) return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
};

/**
 * Costo + % de ganancia = precio de venta. Si cambiás el costo o el %, el precio
 * se calcula solo (redondeado a pesos enteros). Si escribís el precio a mano,
 * se recalcula el %. El costo es privado: nunca se muestra en la tienda.
 */
export function PriceCalc({
  idPrefix,
  price,
  cost,
  margin,
  compact = false,
  priceRequired = true,
  unitLabel = "",
}: {
  idPrefix: string;
  price?: number | null;
  cost?: number | null;
  margin?: number | null;
  compact?: boolean;
  priceRequired?: boolean;
  /** Ej.: " c/u" para las compras. */
  unitLabel?: string;
}) {
  const [costTxt, setCostTxt] = useState(centsToInput(cost));
  // El % se calcula siempre del precio y costo actuales (el precio puede haber cambiado desde otra pantalla).
  const [pctTxt, setPctTxt] = useState(
    pctToInput(price && cost ? Math.round(((price - cost) / cost) * 1000) / 10 : margin),
  );
  const [priceTxt, setPriceTxt] = useState(centsToInput(price));

  function recalcPrice(c: string, p: string) {
    const cc = parsePriceToCents(c);
    const pp = parsePct(p);
    if (cc === null || pp === null) return;
    const cents = Math.round((cc * (1 + pp / 100)) / 100) * 100;
    setPriceTxt(centsToInput(Math.max(0, cents)));
  }

  /** El precio de venta es fijo: si cambia el costo, se ajusta el %; solo si no hay precio, se calcula. */
  function onCost(v: string) {
    setCostTxt(v);
    const cc = parsePriceToCents(v);
    const pr = parsePriceToCents(priceTxt);
    if (pr !== null && pr > 0) {
      if (cc) setPctTxt(pctToInput(Math.round(((pr - cc) / cc) * 1000) / 10));
    } else {
      recalcPrice(v, pctTxt);
    }
  }

  function onPrice(v: string) {
    setPriceTxt(v);
    const cc = parsePriceToCents(costTxt);
    const pr = parsePriceToCents(v);
    if (cc && pr !== null) setPctTxt(pctToInput(Math.round(((pr - cc) / cc) * 1000) / 10));
  }

  const cc = parsePriceToCents(costTxt);
  const pr = parsePriceToCents(priceTxt);
  const gain = cc !== null && pr !== null ? pr - cc : null;
  const lbl = compact ? "text-xs text-carbon-500" : "mb-1 block text-sm font-medium text-carbon-700";

  return (
    <div className="space-y-1">
      <div className="grid grid-cols-3 gap-2">
        <div>
          <label htmlFor={`${idPrefix}-cost`} className={lbl}>Costo{unitLabel} $</label>
          <input
            id={`${idPrefix}-cost`}
            name="cost"
            inputMode="decimal"
            value={costTxt}
            onChange={(e) => onCost(e.target.value)}
            placeholder={priceRequired ? "Opcional" : "10000"}
            required={!priceRequired}
            className={field}
          />
        </div>
        <div>
          <label htmlFor={`${idPrefix}-pct`} className={lbl}>Ganancia %</label>
          <input
            id={`${idPrefix}-pct`}
            name="margin_pct"
            inputMode="decimal"
            value={pctTxt}
            onChange={(e) => { setPctTxt(e.target.value); recalcPrice(costTxt, e.target.value); }}
            placeholder="20"
            className={field}
          />
        </div>
        <div>
          <label htmlFor={`${idPrefix}-price`} className={lbl}>Precio de venta{unitLabel} ${priceRequired ? " *" : ""}</label>
          <input
            id={`${idPrefix}-price`}
            name="price"
            required={priceRequired}
            inputMode="decimal"
            value={priceTxt}
            onChange={(e) => onPrice(e.target.value)}
            placeholder="25000"
            className={`${field} font-semibold`}
          />
        </div>
      </div>
      <p className="text-xs text-carbon-500">
        {gain !== null
          ? <>Ganás <strong className={gain < 0 ? "text-punzo" : "text-campo"}>{formatPrice(gain)}</strong> por unidad. El costo solo lo ven ustedes.</>
          : "Poné el costo y el % de ganancia y el precio se calcula solo. Si después cambia el costo, el precio queda fijo y se ajusta el %."}
      </p>
    </div>
  );
}
