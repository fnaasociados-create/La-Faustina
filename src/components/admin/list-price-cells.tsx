"use client";

import { useState } from "react";
import { centsToInput, formatPrice, parsePriceToCents } from "@/lib/format";

const pctTxt = (n: number) => String(Math.round(n * 10) / 10).replace(".", ",");

/**
 * Celdas de la lista de productos: % de ganancia, precio y ganancia en $.
 * Si cambiás el %, se recalcula el precio; si cambiás el precio, el %.
 * Se guarda con el botón "Guardar precios y stock".
 */
export function ListPriceCells({ variantId, name, price, cost }: { variantId: string; name: string; price: number; cost: number | null }) {
  const [priceTxt, setPriceTxt] = useState(centsToInput(price));
  const [pct, setPct] = useState(cost ? pctTxt(((price - cost) / cost) * 100) : "");
  const pr = parsePriceToCents(priceTxt);
  const gain = pr !== null && cost !== null ? pr - cost : null;
  const input = "h-9 rounded-md border border-carbon/15 bg-white px-2 text-sm tabular-nums";

  return (
    <>
      <td className="px-4 py-2">
        {cost ? (
          <span className="flex items-center gap-1">
            <input
              value={pct}
              onChange={(e) => {
                setPct(e.target.value);
                const n = Number(e.target.value.replace(",", "."));
                if (e.target.value.trim() && Number.isFinite(n)) setPriceTxt(centsToInput(Math.max(0, Math.round((cost * (1 + n / 100)) / 100) * 100)));
              }}
              inputMode="decimal"
              aria-label={`% de ganancia de ${name}`}
              className={`${input} w-16`}
            />
            <span className="text-xs text-carbon-500">%</span>
          </span>
        ) : (
          <span className="text-xs text-carbon-500" title="Cargá el costo en el producto para usar el %">—</span>
        )}
      </td>
      <td className="px-4 py-2">
        <input
          name={`price_${variantId}`}
          value={priceTxt}
          onChange={(e) => {
            setPriceTxt(e.target.value);
            const p = parsePriceToCents(e.target.value);
            if (cost && p !== null) setPct(pctTxt(((p - cost) / cost) * 100));
          }}
          inputMode="decimal"
          aria-label={`Precio de ${name}`}
          className={`${input} w-28`}
        />
      </td>
      <td className="whitespace-nowrap px-4 py-2 tabular-nums">
        {gain !== null ? <span className={gain < 0 ? "text-punzo" : "text-campo"}>{formatPrice(gain)}</span> : "—"}
      </td>
    </>
  );
}
