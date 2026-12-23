import { formatDate, formatPrice, whatsappLink } from "@/lib/format";
import type { CompraSummary, OfferWithContext, Supplier, Variant } from "@/lib/types";
import type { VariantCost } from "@/lib/data/types";
import { ActionForm, ConfirmAction, SubmitButton } from "./action-form";
import { CompraSupplierFields } from "./compra-supplier-fields";
import {
  addOfferToCompraAction,
  addProductSupplierAction,
  deleteOfferAction,
  updateProductSupplierAction,
  useOfferCostAction,
} from "@/app/admin/actions";
import { btn, field } from "@/components/ui/styles";
import { centsToInput } from "@/lib/format";

const stars = (n: number | null) => (n ? "★".repeat(n) + "☆".repeat(5 - n) : "Sin calificar");

/**
 * El mismo producto, de varios proveedores: cada uno con su costo, calidad y si
 * tiene stock. En la tienda sigue siendo UNA sola publicación.
 */
export function ProductSuppliers({
  variants,
  offers,
  suppliers,
  costs,
  compras,
}: {
  variants: Variant[];
  offers: OfferWithContext[];
  suppliers: Supplier[];
  costs: Record<string, VariantCost>;
  compras: CompraSummary[];
}) {
  const known = suppliers.map((s) => ({ name: s.name, phone: s.whatsapp }));
  const phoneOf = new Map(suppliers.map((s) => [s.id, s.whatsapp]));
  const abiertas = compras.filter((c) => c.status !== "recibido");
  const multi = variants.length > 1;

  return (
    <section className="rounded-lg border border-carbon/10 bg-white p-5">
      <h2 className="font-display text-xl font-semibold">¿A quién se lo compramos?</h2>
      <p className="mb-4 mt-1 text-sm text-carbon-500">
        El mismo producto de varios proveedores, cada uno con su precio, calidad y notas. Cuando llega un pedido de compra, el precio de ese proveedor se actualiza solo. En la tienda se ve una sola publicación; esto es privado.
      </p>

      {variants.length === 0 && <p className="text-sm text-carbon-500">Primero guardá el precio del producto.</p>}

      {variants.map((v) => {
        const list = offers.filter((o) => o.variant_id === v.id).sort((a, b) => Number(b.active) - Number(a.active) || a.cost - b.cost);
        const conStock = list.filter((o) => o.active);
        const cheapest = conStock.length ? Math.min(...conStock.map((o) => o.cost)) : null;
        const bestQ = Math.max(0, ...conStock.map((o) => o.quality ?? 0));
        const current = costs[v.id]?.cost;
        return (
          <div key={v.id} className="mb-5">
            {multi && <p className="mb-2 text-sm font-semibold">{v.name}</p>}
            {list.length === 0 ? (
              <p className="mb-2 text-sm text-carbon-500">Todavía no cargaste proveedores{multi ? " para este talle" : ""}.</p>
            ) : (
              <ul className="space-y-2">
                {list.map((o) => {
                  const gain = v.price - o.cost;
                  const phone = phoneOf.get(o.supplier_id) ?? "";
                  const wa = phone ? whatsappLink(phone, `Hola! Te escribo de La Faustina. ¿Tenés stock de ${o.product_name ?? "este producto"}?`) : null;
                  return (
                    <li key={o.id} className={`rounded-md border p-3 ${o.active ? "border-carbon/10" : "border-dashed border-carbon/20 bg-crudo-100 opacity-80"}`}>
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <p className="font-semibold">
                            {o.supplier_name}
                            {o.active && o.cost === cheapest && conStock.length > 1 && <span className="ml-2 rounded bg-campo/15 px-1.5 py-0.5 text-[10px] font-bold uppercase text-campo">Más barato</span>}
                            {o.active && bestQ > 0 && o.quality === bestQ && conStock.length > 1 && <span className="ml-1 rounded bg-cuero/15 px-1.5 py-0.5 text-[10px] font-bold uppercase text-cuero">Mejor calidad</span>}
                            {current === o.cost && <span className="ml-1 rounded bg-carbon/10 px-1.5 py-0.5 text-[10px] font-bold uppercase">Costo actual</span>}
                          </p>
                          {o.description && <p className="text-xs text-carbon-700">Él lo llama: <strong>{o.description}</strong></p>}
                          <p className="text-xs text-carbon-500">
                            {phone || "Sin teléfono"} · {o.active ? "Tiene stock" : "Sin stock"} · {o.last_bought_at ? `le compramos el ${formatDate(o.last_bought_at)}` : `precio del ${formatDate(o.price_updated_at)}`}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="font-semibold tabular-nums">{formatPrice(o.cost)}</p>
                          <p className={`text-xs tabular-nums ${gain < 0 ? "text-punzo" : "text-campo"}`}>
                            Ganamos {formatPrice(gain)}{o.cost > 0 ? ` (${String(Math.round((gain / o.cost) * 1000) / 10).replace(".", ",")} %)` : ""}
                          </p>
                        </div>
                      </div>
                      <p className="mt-1 text-sm text-cuero">{stars(o.quality)}</p>
                      {o.notes && <p className="mt-1 whitespace-pre-line rounded bg-crudo-100 px-2 py-1 text-sm text-carbon-700"><span className="text-xs font-semibold text-carbon-500">Notas internas: </span>{o.notes}</p>}

                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        {current !== o.cost && <ConfirmAction action={useOfferCostAction.bind(null, o.id)} label="Usar este costo" confirmLabel="¿Usar este costo?" className={btn.small} />}
                        {wa && <a href={wa} target="_blank" rel="noopener" className={btn.small}>WhatsApp ↗</a>}
                        {abiertas.some((c) => !c.supplier_id || c.supplier_id === o.supplier_id) && (
                          <ActionForm action={addOfferToCompraAction.bind(null, o.id)} className="flex flex-wrap items-center gap-1">
                            <input name="qty" type="number" min={1} defaultValue={1} aria-label="Cantidad" className="h-8 w-16 rounded-md border border-carbon/15 px-2 text-sm" />
                            <select name="compra_id" aria-label="Pedido de compra" className="h-8 max-w-44 rounded-md border border-carbon/15 px-1 text-sm">
                              {abiertas.filter((c) => !c.supplier_id || c.supplier_id === o.supplier_id).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                            </select>
                            <SubmitButton variant="small">+ A la compra</SubmitButton>
                          </ActionForm>
                        )}
                      </div>

                      <details className="mt-2">
                        <summary className="cursor-pointer text-xs text-cuero">Editar</summary>
                        <ActionForm action={updateProductSupplierAction.bind(null, o.id, o.supplier_id)} className="mt-2 space-y-2">
                          <input type="hidden" name="variant_id" value={v.id} />
                          <OfferInputs idPrefix={o.id} offer={o} />
                          <div className="flex flex-wrap gap-2">
                            <SubmitButton variant="small">Guardar</SubmitButton>
                            <ConfirmAction action={deleteOfferAction.bind(null, o.id)} label="Quitar" className={btn.small} />
                          </div>
                        </ActionForm>
                      </details>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        );
      })}

      {variants.length > 0 && (
        <details className="rounded-md border border-cuero/30 bg-crudo-100 p-3" open={offers.length === 0}>
          <summary className="cursor-pointer text-sm font-semibold">+ Agregar proveedor de este producto</summary>
          <ActionForm action={addProductSupplierAction} resetOnSuccess key={offers.length} className="mt-3 space-y-2">
            {multi ? (
              <div className="max-w-xs">
                <label htmlFor="ps-variant" className="text-xs text-carbon-500">Talle / color</label>
                <select id="ps-variant" name="variant_id" className={field}>
                  {variants.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
                </select>
              </div>
            ) : (
              <input type="hidden" name="variant_id" value={variants[0].id} />
            )}
            <div className="grid gap-2 sm:grid-cols-2">
              <CompraSupplierFields idPrefix="ps" known={known} />
            </div>
            <OfferInputs idPrefix="ps-new" />
            <SubmitButton variant="secondary">Agregar</SubmitButton>
          </ActionForm>
        </details>
      )}
    </section>
  );
}

export function OfferInputs({ idPrefix, offer }: { idPrefix: string; offer?: Pick<OfferWithContext, "cost" | "quality" | "active" | "notes" | "description"> }) {
  return (
    <>
      <div>
        <label htmlFor={`${idPrefix}-their`} className="text-xs text-carbon-500">¿Cómo lo llama el proveedor?</label>
        <input id={`${idPrefix}-their`} name="their_name" maxLength={300} defaultValue={offer?.description} placeholder="Ej.: Mate coco (opcional)" className={field} />
      </div>
      <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <div>
          <label htmlFor={`${idPrefix}-cost`} className="text-xs text-carbon-500">Nos lo vende a $ *</label>
          <input id={`${idPrefix}-cost`} name="cost" required inputMode="decimal" defaultValue={centsToInput(offer?.cost)} placeholder="8000" className={field} />
        </div>
        <div>
          <label htmlFor={`${idPrefix}-q`} className="text-xs text-carbon-500">Calidad</label>
          <select id={`${idPrefix}-q`} name="quality" defaultValue={offer?.quality ?? ""} className={field}>
            <option value="">Sin calificar</option>
            <option value="5">★★★★★ Excelente</option>
            <option value="4">★★★★ Muy buena</option>
            <option value="3">★★★ Buena</option>
            <option value="2">★★ Regular</option>
            <option value="1">★ Mala</option>
          </select>
        </div>
        <label className="flex items-center gap-1.5 pb-2 text-sm">
          <input type="checkbox" name="active" defaultChecked={offer?.active ?? true} className="accent-cuero" /> Tiene stock
        </label>
      </div>
      <div>
        <label htmlFor={`${idPrefix}-notes`} className="text-xs text-carbon-500">Notas internas: calidad, terminación, demora, si conviene o no (no se ven en la tienda)</label>
        <textarea id={`${idPrefix}-notes`} name="notes" rows={2} maxLength={1000} defaultValue={offer?.notes} className={field} />
      </div>
    </>
  );
}
