import type { SupplierOffer } from "@/lib/types";
import { centsToInput } from "@/lib/format";
import { QUALITY_LABEL } from "@/lib/suppliers";
import { field } from "@/components/ui/styles";

export type VariantGroup = { product: string; variants: { id: string; name: string }[] };

/**
 * Campos de una oferta de proveedor. Si se pasa `supplierId`, el proveedor queda fijo;
 * si se pasa `suppliers`, se elige de una lista. Lo mismo con la variante.
 */
export function OfferFields({
  offer,
  idPrefix,
  supplierId,
  suppliers,
  variantGroups,
  variantId,
}: {
  offer?: SupplierOffer;
  idPrefix: string;
  supplierId?: string;
  suppliers?: { id: string; name: string }[];
  variantGroups?: VariantGroup[];
  variantId?: string;
}) {
  const l = "text-xs text-carbon-500";
  return (
    <div className="space-y-2">
      <div className="grid gap-2 sm:grid-cols-[1.6fr_1fr_1fr_0.8fr] sm:items-end">
        {supplierId ? (
          <input type="hidden" name="supplier_id" value={supplierId} />
        ) : (
          <div>
            <label htmlFor={`${idPrefix}-sup`} className={l}>Proveedor *</label>
            <select id={`${idPrefix}-sup`} name="supplier_id" required defaultValue={offer?.supplier_id ?? ""} className={field}>
              <option value="">Elegí un proveedor</option>
              {suppliers?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </div>
        )}
        {variantGroups ? (
          <div className={supplierId ? "sm:col-span-1" : ""}>
            <label htmlFor={`${idPrefix}-var`} className={l}>Nuestro producto</label>
            <select id={`${idPrefix}-var`} name="variant_id" defaultValue={offer?.variant_id ?? variantId ?? ""} className={field}>
              <option value="">Sin vincular (todavía no está en el catálogo)</option>
              {variantGroups.map((g) => (
                <optgroup key={g.product} label={g.product}>
                  {g.variants.map((v) => <option key={v.id} value={v.id}>{g.product} · {v.name}</option>)}
                </optgroup>
              ))}
            </select>
          </div>
        ) : (
          <input type="hidden" name="variant_id" value={offer?.variant_id ?? variantId ?? ""} />
        )}
        <div>
          <label htmlFor={`${idPrefix}-cost`} className={l}>Costo $ *</label>
          <input id={`${idPrefix}-cost`} name="cost" required inputMode="decimal" defaultValue={centsToInput(offer?.cost)} placeholder="8500" className={field} />
        </div>
        <div>
          <label htmlFor={`${idPrefix}-q`} className={l}>Calidad</label>
          <select id={`${idPrefix}-q`} name="quality" defaultValue={offer?.quality ?? ""} className={field}>
            <option value="">—</option>
            {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} · {QUALITY_LABEL[n]}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor={`${idPrefix}-lead`} className={l}>Demora (días)</label>
          <input id={`${idPrefix}-lead`} name="lead_time_days" type="number" min={0} max={365} defaultValue={offer?.lead_time_days ?? ""} placeholder="La del proveedor" className={field} />
        </div>
      </div>
      <div className="grid gap-2 sm:grid-cols-[1.6fr_1fr_0.8fr_auto] sm:items-end">
        <div>
          <label htmlFor={`${idPrefix}-desc`} className={l}>Descripción del proveedor</label>
          <input id={`${idPrefix}-desc`} name="description" defaultValue={offer?.description ?? ""} placeholder="Cómo lo llama el proveedor" className={field} />
        </div>
        <div>
          <label htmlFor={`${idPrefix}-sku`} className={l}>Código del proveedor</label>
          <input id={`${idPrefix}-sku`} name="supplier_sku" defaultValue={offer?.supplier_sku ?? ""} className={field} />
        </div>
        <div>
          <label htmlFor={`${idPrefix}-min`} className={l}>Mínimo (u.)</label>
          <input id={`${idPrefix}-min`} name="min_qty" type="number" min={1} defaultValue={offer?.min_qty ?? ""} className={field} />
        </div>
        <label className="flex items-center gap-1.5 pb-2.5 text-xs">
          <input type="checkbox" name="active" defaultChecked={offer?.active ?? true} className="accent-cuero" /> Vigente
        </label>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <div>
          <label htmlFor={`${idPrefix}-finish`} className={l}>Terminación / acabado</label>
          <input id={`${idPrefix}-finish`} name="finish" defaultValue={offer?.finish ?? ""} placeholder="Ej.: virola prolija, costura pareja" className={field} />
        </div>
        <div>
          <label htmlFor={`${idPrefix}-material`} className={l}>Material</label>
          <input id={`${idPrefix}-material`} name="material" defaultValue={offer?.material ?? ""} placeholder="Ej.: calabaza seleccionada, alpaca, cuero vaqueta" className={field} />
        </div>
      </div>
      <div>
        <label htmlFor={`${idPrefix}-notes`} className={l}>Observaciones</label>
        <input id={`${idPrefix}-notes`} name="notes" defaultValue={offer?.notes ?? ""} placeholder="Ej.: terminación de la virola, tiempos reales, etc." className={field} />
      </div>
    </div>
  );
}
