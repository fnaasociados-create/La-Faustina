import type { Variant } from "@/lib/types";
import { centsToInput } from "@/lib/format";
import { field } from "@/components/ui/styles";

const kgToInput = (g: number | null | undefined) => (g ? String(g / 1000).replace(".", ",") : "");

export function VariantFields({ variant, idPrefix }: { variant?: Variant; idPrefix: string }) {
  return (
    <div className="space-y-2">
    <div className="grid gap-2 sm:grid-cols-[1.4fr_1fr_1fr_1fr_0.7fr_auto] sm:items-end">
      <div>
        <label htmlFor={`${idPrefix}-name`} className="text-xs text-carbon-500">Variante *</label>
        <input id={`${idPrefix}-name`} name="name" required defaultValue={variant?.name} placeholder="Único, Grande, Negro…" className={field} />
      </div>
      <div>
        <label htmlFor={`${idPrefix}-sku`} className="text-xs text-carbon-500">SKU</label>
        <input id={`${idPrefix}-sku`} name="sku" defaultValue={variant?.sku ?? ""} className={field} />
      </div>
      <div>
        <label htmlFor={`${idPrefix}-price`} className="text-xs text-carbon-500">Precio $ *</label>
        <input id={`${idPrefix}-price`} name="price" required inputMode="decimal" defaultValue={centsToInput(variant?.price)} placeholder="12500" className={field} />
      </div>
      <div>
        <label htmlFor={`${idPrefix}-compare`} className="text-xs text-carbon-500">Precio anterior $</label>
        <input id={`${idPrefix}-compare`} name="compare_at_price" inputMode="decimal" defaultValue={centsToInput(variant?.compare_at_price)} placeholder="Opcional" className={field} />
      </div>
      <div>
        <label htmlFor={`${idPrefix}-stock`} className="text-xs text-carbon-500">Stock *</label>
        <input id={`${idPrefix}-stock`} name="stock" required type="number" min={0} step={1} defaultValue={variant?.stock ?? 0} className={field} />
      </div>
      <label className="flex items-center gap-1.5 pb-2 text-xs">
        <input type="checkbox" name="active" defaultChecked={variant?.active ?? true} className="accent-cuero" /> Activa
      </label>
    </div>
    {/* Paquete listo para despachar: lo usa el Correo para cotizar. Si queda vacío se usa 0,8 kg y 25×20×12 cm. */}
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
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
    </div>
  );
}
