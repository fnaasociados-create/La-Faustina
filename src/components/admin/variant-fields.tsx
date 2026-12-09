import type { Variant } from "@/lib/types";
import { centsToInput } from "@/lib/format";
import { field } from "@/components/ui/styles";
import type { VariantCost } from "@/lib/data/types";
import { PriceCalc } from "./price-calc";

const kgToInput = (g: number | null | undefined) => (g ? String(g / 1000).replace(".", ",") : "");

/** Campos de un talle/color: nombre, precio y stock a la vista; lo demás plegado. */
export function VariantFields({ variant, idPrefix, defaultPrice, cost }: { variant?: Variant; idPrefix: string; defaultPrice?: number; cost?: VariantCost | null }) {
  return (
    <div className="space-y-2">
      <input type="hidden" name="sku" defaultValue={variant?.sku ?? ""} />
      <div className="grid gap-2 sm:grid-cols-[1fr_0.6fr_auto] sm:items-end">
        <div>
          <label htmlFor={`${idPrefix}-name`} className="text-xs text-carbon-500">Talle / color *</label>
          <input id={`${idPrefix}-name`} name="name" required defaultValue={variant?.name} placeholder="M, L, Negro…" className={field} />
        </div>
        <div>
          <label htmlFor={`${idPrefix}-stock`} className="text-xs text-carbon-500">Stock *</label>
          <input id={`${idPrefix}-stock`} name="stock" required type="number" min={0} step={1} defaultValue={variant?.stock ?? 1} className={field} />
        </div>
        <label className="flex items-center gap-1.5 pb-2 text-xs">
          <input type="checkbox" name="active" defaultChecked={variant?.active ?? true} className="accent-cuero" /> A la venta
        </label>
      </div>
      <PriceCalc idPrefix={idPrefix} price={variant?.price ?? defaultPrice} cost={cost?.cost} margin={cost?.margin_pct ?? null} compact />
      <details>
        <summary className="cursor-pointer text-xs text-carbon-500">Más opciones (precio tachado, peso para el envío)</summary>
        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-5">
          <div>
            <label htmlFor={`${idPrefix}-compare`} className="text-xs text-carbon-500">Precio anterior $</label>
            <input id={`${idPrefix}-compare`} name="compare_at_price" inputMode="decimal" defaultValue={centsToInput(variant?.compare_at_price)} placeholder="Opcional" className={field} />
          </div>
          <div>
            <label htmlFor={`${idPrefix}-weight`} className="text-xs text-carbon-500">Peso embalado (kg)</label>
            <input id={`${idPrefix}-weight`} name="weight_kg" inputMode="decimal" defaultValue={kgToInput(variant?.weight_g)} placeholder="0,45" className={field} />
          </div>
          <div>
            <label htmlFor={`${idPrefix}-length`} className="text-xs text-carbon-500">Largo (cm)</label>
            <input id={`${idPrefix}-length`} name="length_cm" type="number" min={1} max={200} defaultValue={variant?.length_cm ?? ""} placeholder="20" className={field} />
          </div>
          <div>
            <label htmlFor={`${idPrefix}-width`} className="text-xs text-carbon-500">Ancho (cm)</label>
            <input id={`${idPrefix}-width`} name="width_cm" type="number" min={1} max={200} defaultValue={variant?.width_cm ?? ""} placeholder="15" className={field} />
          </div>
          <div>
            <label htmlFor={`${idPrefix}-height`} className="text-xs text-carbon-500">Alto (cm)</label>
            <input id={`${idPrefix}-height`} name="height_cm" type="number" min={1} max={200} defaultValue={variant?.height_cm ?? ""} placeholder="12" className={field} />
          </div>
        </div>
      </details>
    </div>
  );
}
