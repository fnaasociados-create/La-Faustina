import { randomUUID } from "node:crypto";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getAdminRepo } from "@/lib/data";
import { requireAdmin } from "@/lib/auth";
import { centsToInput, formatDateTime, formatPrice } from "@/lib/format";
import { formatPONumber, purchaseOrderMessage, whatsappLink } from "@/lib/purchasing";
import {
  addPurchaseItemAction,
  cancelPurchaseOrderAction,
  receivePurchaseOrderAction,
  removePurchaseItemAction,
  sendPurchaseOrderAction,
  updatePurchaseItemAction,
  updatePurchaseOrderAction,
} from "@/app/admin/actions";
import { ActionForm, ConfirmAction, SubmitButton } from "@/components/admin/action-form";
import { POBadge } from "@/components/admin/po-badge";
import { btn, field, label } from "@/components/ui/styles";

export const metadata = { title: "Orden de compra" };

export default async function OrdenCompraPage({ params }: PageProps<"/admin/compras/[id]">) {
  await requireAdmin();
  const { id } = await params;
  const repo = await getAdminRepo();
  const po = await repo.getPurchaseOrder(id);
  if (!po) notFound();
  const supplier = await repo.getSupplier(po.supplier_id);
  const draft = po.status === "borrador";
  const receivable = po.status === "enviada" || po.status === "recibida_parcial";
  const wa = whatsappLink(po.supplier_whatsapp, purchaseOrderMessage(po));
  const subtotal = po.total - (po.shipping_cost ?? 0);
  const offers = (supplier?.offers ?? []).filter((o) => o.active);

  return (
    <>
      <Link href="/admin/compras" className="text-sm text-cuero hover:underline">← Compras</Link>
      <div className="mb-6 mt-2 flex flex-wrap items-center gap-3 border-b border-carbon/10 pb-4">
        <h1 className="font-mono text-3xl font-semibold">{formatPONumber(po.number)}</h1>
        <POBadge status={po.status} />
        <Link href={`/admin/proveedores/${po.supplier_id}`} className="text-lg text-cuero hover:underline">{po.supplier_name}</Link>
        <span className="ml-auto text-sm text-carbon-500">
          Creada {formatDateTime(po.created_at)}{po.created_by_email ? ` por ${po.created_by_email}` : ""}
          {po.sent_at && ` · enviada ${formatDateTime(po.sent_at)}`}
        </span>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="space-y-6">
          <section className="rounded-lg border border-carbon/10 bg-white p-5">
            <h2 className="mb-3 text-xl font-semibold">Productos</h2>
            {!po.items.length && <p className="text-sm text-carbon-500">La orden está vacía. Agregá productos abajo o desde “Comparar precios”.</p>}
            <div className="space-y-2">
              {po.items.map((i) => {
                const name = i.description || [i.product_name, i.variant_name].filter(Boolean).join(" · ");
                const pending = i.qty_ordered - i.qty_received - i.qty_defective;
                const priceDiff = i.invoiced_unit_cost !== null && i.invoiced_unit_cost !== i.unit_cost;
                return (
                  <div key={i.id} className="rounded-md border border-carbon/10 p-3">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <p className="font-medium">
                        {name}
                        {i.supplier_sku && <span className="ml-2 font-mono text-xs text-carbon-500">{i.supplier_sku}</span>}
                        {!i.variant_id && <span className="ml-2 text-xs text-punzo">Sin vincular al catálogo (no podrá sumar stock)</span>}
                      </p>
                      {!draft && (
                        <p className="text-sm tabular-nums text-carbon-700">
                          Pedido {i.qty_ordered} · Recibido {i.qty_received}
                          {i.qty_defective > 0 && <span className="text-punzo"> · Fallado {i.qty_defective}</span>}
                          {pending > 0 && po.status !== "cancelada" && <span className="text-cuero"> · Pendiente {pending}</span>}
                        </p>
                      )}
                    </div>
                    {draft ? (
                      <ActionForm action={updatePurchaseItemAction.bind(null, i.id)} className="mt-2 flex flex-wrap items-end gap-2">
                        <div>
                          <label className="text-xs text-carbon-500" htmlFor={`q-${i.id}`}>Cantidad</label>
                          <input id={`q-${i.id}`} name="qty" type="number" min={1} defaultValue={i.qty_ordered} className={`${field} w-24`} />
                        </div>
                        <div>
                          <label className="text-xs text-carbon-500" htmlFor={`c-${i.id}`}>Costo unitario $</label>
                          <input id={`c-${i.id}`} name="unit_cost" inputMode="decimal" defaultValue={centsToInput(i.unit_cost)} className={`${field} w-32`} />
                        </div>
                        <span className="pb-2.5 text-sm tabular-nums">= {formatPrice(i.qty_ordered * i.unit_cost)}</span>
                        <SubmitButton variant="small">Guardar</SubmitButton>
                        <ConfirmAction action={removePurchaseItemAction.bind(null, i.id)} label="Quitar" className={btn.small} />
                      </ActionForm>
                    ) : (
                      <p className="mt-1 text-sm text-carbon-500">
                        {i.qty_ordered} × {formatPrice(i.unit_cost)} = <span className="text-carbon">{formatPrice(i.qty_ordered * i.unit_cost)}</span>
                        {priceDiff && (
                          <span className="ml-2 font-medium text-punzo">
                            Facturado a {formatPrice(i.invoiced_unit_cost!)} ({i.invoiced_unit_cost! > i.unit_cost ? "+" : ""}
                            {Math.round(((i.invoiced_unit_cost! - i.unit_cost) / Math.max(1, i.unit_cost)) * 100)} % vs. presupuesto)
                          </span>
                        )}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>

            {draft && (
              <details className="mt-4 rounded-md border border-cuero/30 bg-crudo-100 p-3" open={!po.items.length}>
                <summary className="cursor-pointer text-sm font-semibold">+ Agregar producto</summary>
                <ActionForm action={addPurchaseItemAction.bind(null, po.id)} resetOnSuccess className="mt-3 grid gap-2 sm:grid-cols-[2fr_0.7fr_1fr_auto] sm:items-end">
                  <div>
                    <label className="text-xs text-carbon-500" htmlFor="add-offer">De su catálogo</label>
                    <select id="add-offer" name="offer_id" className={field} defaultValue="">
                      <option value="">— Producto libre (escribir descripción) —</option>
                      {offers.map((o) => (
                        <option key={o.id} value={o.id}>
                          {(o.product_name ? `${o.product_name} · ${o.variant_name}` : o.description) || "Sin descripción"} — {formatPrice(o.cost)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-xs text-carbon-500" htmlFor="add-qty">Cantidad</label>
                    <input id="add-qty" name="qty" type="number" min={1} defaultValue={1} className={field} />
                  </div>
                  <div>
                    <label className="text-xs text-carbon-500" htmlFor="add-cost">Costo $ (opcional)</label>
                    <input id="add-cost" name="unit_cost" inputMode="decimal" placeholder="El de la oferta" className={field} />
                  </div>
                  <SubmitButton variant="secondary">Agregar</SubmitButton>
                  <div className="sm:col-span-4">
                    <label className="text-xs text-carbon-500" htmlFor="add-desc">Descripción (si es producto libre)</label>
                    <input id="add-desc" name="description" className={field} placeholder="Ej.: Mate imperial de calabaza, virola cincelada" />
                  </div>
                </ActionForm>
              </details>
            )}
          </section>

          {receivable && (
            <section className="rounded-lg border-2 border-campo/40 bg-white p-5">
              <h2 className="text-xl font-semibold">Recibir mercadería</h2>
              <p className="mb-4 mt-1 text-sm text-carbon-500">
                Cargá lo que llegó. Lo <strong>bueno</strong> suma stock al instante (queda en el libro de movimientos). Lo <strong>fallado</strong> no entra al stock vendible y genera un reclamo al proveedor.
              </p>
              <ActionForm action={receivePurchaseOrderAction.bind(null, po.id)} resetOnSuccess className="space-y-3">
                <input type="hidden" name="receipt_key" value={randomUUID()} />
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[620px] text-sm">
                    <thead className="text-left text-xs text-carbon-500">
                      <tr><th className="py-2 pr-2">Producto</th><th className="py-2 pr-3 text-right">Pendiente</th><th className="py-2 pr-2">Llegó bien</th><th className="py-2 pr-2">Fallado</th><th className="py-2">Costo facturado $</th></tr>
                    </thead>
                    <tbody className="divide-y divide-carbon/[0.06]">
                      {po.items.map((i) => {
                        const pending = i.qty_ordered - i.qty_received - i.qty_defective;
                        return (
                          <tr key={i.id} className={pending === 0 ? "text-carbon-500" : ""}>
                            <td className="py-2 pr-2">
                              {i.description || [i.product_name, i.variant_name].filter(Boolean).join(" · ")}
                              <input type="hidden" name="item_id" value={i.id} />
                            </td>
                            <td className="py-2 pr-3 text-right tabular-nums">{pending}</td>
                            <td className="py-2 pr-2"><input name={`good_${i.id}`} type="number" min={0} max={pending} defaultValue={pending} disabled={pending === 0} aria-label="Cantidad recibida en buen estado" className={`${field} w-20`} /></td>
                            <td className="py-2 pr-2"><input name={`bad_${i.id}`} type="number" min={0} max={pending} defaultValue={0} disabled={pending === 0} aria-label="Cantidad fallada" className={`${field} w-20`} /></td>
                            <td className="py-2"><input name={`inv_${i.id}`} inputMode="decimal" placeholder={centsToInput(i.unit_cost)} disabled={pending === 0} aria-label="Costo unitario facturado" className={`${field} w-28`} /></td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <div>
                  <label htmlFor="rec-note" className={label}>Nota (opcional)</label>
                  <input id="rec-note" name="note" className={field} placeholder="Ej.: llegó por Vía Cargo, remito 0001-1234" />
                </div>
                <SubmitButton>Confirmar recepción</SubmitButton>
              </ActionForm>
            </section>
          )}

          {po.receipts.length > 0 && (
            <section className="rounded-lg border border-carbon/10 bg-white p-5">
              <h2 className="mb-3 text-xl font-semibold">Recepciones</h2>
              <ul className="space-y-2 text-sm">
                {po.receipts.map((r) => (
                  <li key={r.id}>{formatDateTime(r.created_at)} · {r.actor_email ?? "—"}{r.note ? ` · ${r.note}` : ""}</li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <aside className="space-y-6">
          <section className="rounded-lg border border-carbon/10 bg-white p-5">
            <dl className="space-y-1 text-sm">
              <div className="flex justify-between"><dt className="text-carbon-500">Productos</dt><dd className="tabular-nums">{formatPrice(subtotal)}</dd></div>
              <div className="flex justify-between"><dt className="text-carbon-500">Envío</dt><dd className="tabular-nums">{po.shipping_cost !== null ? formatPrice(po.shipping_cost) : "—"}</dd></div>
              <div className="flex justify-between pt-2 text-lg font-semibold"><dt>Total</dt><dd className="tabular-nums">{formatPrice(po.total)}</dd></div>
            </dl>
            {po.supplier_min_order && <p className="mt-3 rounded-md bg-tierra/60 p-2 text-xs text-cuero-800">Pedido mínimo del proveedor: {po.supplier_min_order}</p>}
          </section>

          {draft && (
            <section className="rounded-lg border border-carbon/10 bg-white p-5">
              <h2 className="mb-3 text-lg font-semibold">Enviar al proveedor</h2>
              <ol className="mb-4 list-decimal space-y-1 pl-4 text-sm text-carbon-700">
                <li>Abrí WhatsApp con el pedido ya escrito y mandalo.</li>
                <li>Marcá la orden como enviada.</li>
              </ol>
              {wa ? (
                <a href={wa} target="_blank" rel="noreferrer" className={`${btn.primary} w-full`}>Abrir WhatsApp con el pedido</a>
              ) : (
                <p className="text-sm text-carbon-500">El proveedor no tiene WhatsApp cargado. Usá la versión para imprimir o PDF.</p>
              )}
              <Link href={`/admin/compras/${po.id}/imprimir`} target="_blank" className={`${btn.secondary} mt-2 w-full`}>Ver para imprimir / PDF</Link>
              <div className="mt-4 border-t border-carbon/10 pt-4">
                <ConfirmAction action={sendPurchaseOrderAction.bind(null, po.id)} label="Marcar como enviada" confirmLabel="Sí, ya la mandé" className={`${btn.dark} w-full`} />
              </div>
            </section>
          )}

          {!draft && (
            <Link href={`/admin/compras/${po.id}/imprimir`} target="_blank" className={`${btn.secondary} w-full`}>Ver para imprimir / PDF</Link>
          )}

          {po.status !== "recibida" && po.status !== "cancelada" && (
            <section className="rounded-lg border border-carbon/10 bg-white p-5">
              <h2 className="mb-3 text-lg font-semibold">Datos de la orden</h2>
              <ActionForm action={updatePurchaseOrderAction.bind(null, po.id)} className="space-y-3">
                <div>
                  <label className={label} htmlFor="po-ship">Envío $</label>
                  <input id="po-ship" name="shipping_cost" inputMode="decimal" defaultValue={centsToInput(po.shipping_cost)} className={field} />
                </div>
                <div>
                  <label className={label} htmlFor="po-date">Fecha estimada de entrega</label>
                  <input id="po-date" name="expected_date" type="date" defaultValue={po.expected_date ?? ""} className={field} />
                </div>
                <div>
                  <label className={label} htmlFor="po-notes">Notas para el proveedor</label>
                  <textarea id="po-notes" name="notes" rows={3} defaultValue={po.notes} className={field} />
                </div>
                <SubmitButton variant="secondary">Guardar</SubmitButton>
              </ActionForm>
            </section>
          )}

          {(draft || po.status === "enviada") && (
            <ConfirmAction action={cancelPurchaseOrderAction.bind(null, po.id)} label="Cancelar orden" confirmLabel="Sí, cancelar" />
          )}
        </aside>
      </div>
    </>
  );
}
