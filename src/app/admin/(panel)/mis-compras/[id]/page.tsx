import Link from "next/link";
import { notFound } from "next/navigation";
import { getAdminRepo } from "@/lib/data";
import { requireAdmin } from "@/lib/auth";
import { formatDate, formatPrice, whatsappLink } from "@/lib/format";
import { site } from "@/config/site";
import { calcCompra, fechaCorta, hoyAR, mensajePedido, mesActual } from "@/lib/compras";
import { PageHeader } from "@/components/admin/page-header";
import { ActionForm, ConfirmAction, SubmitButton } from "@/components/admin/action-form";
import { CompraItemFields, type ProductGroup } from "@/components/admin/compra-item-fields";
import { CompraSupplierFields } from "@/components/admin/compra-supplier-fields";
import {
  addCompraExtraAction,
  addCompraItemAction,
  addCompraPagoAction,
  deleteCompraAction,
  deleteCompraExtraAction,
  deleteCompraItemAction,
  deleteCompraPagoAction,
  duplicateCompraAction,
  receiveCompraAction,
  skipCompraItemAction,
  updateCompraAction,
  setCompraSupplierAction,
  updateCompraItemAction,
} from "@/app/admin/actions";
import { btn, field } from "@/components/ui/styles";
import { PAGO_LABEL } from "@/lib/caja";
import { PAGO_PROVEEDOR_MEDIOS } from "@/lib/types";

export const metadata = { title: "Pedido a proveedor" };

const pct = (gain: number, cost: number) => (cost > 0 ? ` (${String(Math.round((gain / cost) * 1000) / 10).replace(".", ",")} %)` : "");

export default async function CompraPage({ params }: PageProps<"/admin/mis-compras/[id]">) {
  await requireAdmin();
  const { id } = await params;
  const repo = await getAdminRepo();
  const compra = await repo.getCompra(id);
  if (!compra) notFound();

  const [products, categories, suppliers] = await Promise.all([repo.listProducts(), repo.listCategories(), repo.listSuppliers()]);
  const costs = await repo.getVariantCosts(products.flatMap((p) => p.variants.map((v) => v.id)));
  // Si el pedido es de un proveedor, sugerimos el último precio que nos cobró ESE proveedor.
  const supplierCost = new Map<string, number>();
  if (compra.supplier_id) {
    const offers = (await repo.listOffers()).filter((o) => o.supplier_id === compra.supplier_id && o.variant_id);
    for (const o of offers.sort((a, b) => Number(a.active) - Number(b.active))) supplierCost.set(o.variant_id!, o.cost);
  }
  const byCat = new Map<string, ProductGroup["options"]>();
  for (const p of products) {
    const key = p.category_name ?? "Sin categoría";
    for (const v of p.variants) {
      byCat.set(key, [...(byCat.get(key) ?? []), { id: v.id, label: p.variants.length > 1 ? `${p.name} · ${v.name}` : p.name, price: v.price, cost: supplierCost.get(v.id) ?? costs[v.id]?.cost ?? null, costFrom: supplierCost.has(v.id) ? compra.supplier_name : undefined }]);
    }
  }
  const groups: ProductGroup[] = [...byCat.entries()].sort(([a], [b]) => a.localeCompare(b, "es")).map(([category, options]) => ({ category, options }));
  const cats = categories.map((c) => ({ id: c.id, name: c.name }));

  const recibido = compra.status === "recibido";
  const calc = calcCompra(compra);
  const pedidos = compra.items.filter((i) => !i.skipped);
  const noPedidos = compra.items.filter((i) => i.skipped);
  const sinVincular = pedidos.filter((i) => !i.variant_id).length;
  const phone = compra.supplier_phone || compra.items.find((i) => i.supplier_phone)?.supplier_phone || "";
  const wa = phone && pedidos.length ? whatsappLink(phone, mensajePedido(site.name, compra.items)) : null;
  const estado = recibido
    ? `Llegó el ${formatDate(compra.received_at ?? compra.updated_at)} y se sumó al stock`
    : compra.status === "comprado"
      ? compra.expected_at
        ? `Pedido hecho · ${compra.delivery_method === "retiro" ? "retirar" : "llega"} el ${fechaCorta(compra.expected_at)}`
        : "Pedido hecho, esperando"
      : "Armando";

  return (
    <>
      <p className="mb-2 text-sm"><Link href="/admin/mis-compras" className="text-cuero hover:underline">← Pedidos a proveedores</Link></p>
      <PageHeader
        title={compra.name}
        description={`${compra.supplier_name || "Varios proveedores"}${phone ? ` · ${phone}` : ""} · ${estado}`}
        actions={wa ? <a href={wa} target="_blank" rel="noopener" className={btn.primary}>Mandarle el pedido por WhatsApp ↗</a> : undefined}
      />

      {!compra.supplier_id && !recibido && (
        <section className="mb-6 rounded-lg border border-cuero/40 bg-crudo-100 p-5">
          <h2 className="mb-1 font-semibold">¿A quién se lo compran?</h2>
          <p className="mb-3 text-sm text-carbon-700">Este pedido no tiene proveedor. Elegilo para que, cuando llegue, cada producto guarde el precio de ese proveedor.</p>
          <ActionForm action={setCompraSupplierAction.bind(null, compra.id)} className="space-y-3">
            <div className="grid gap-2 sm:grid-cols-2">
              <CompraSupplierFields idPrefix="cs" known={suppliers.map((x) => ({ name: x.name, phone: x.whatsapp }))} />
            </div>
            <SubmitButton variant="secondary">Guardar proveedor</SubmitButton>
          </ActionForm>
        </section>
      )}

      {/* Totales */}
      <div className="mb-6 grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <Stat label="Productos" value={formatPrice(calc.base)} sub={`${calc.units} unidades`} />
        <Stat label="Extras y envío" value={formatPrice(calc.itemExtras + calc.prorr + calc.unico)} />
        <Stat label="Total" value={formatPrice(calc.total)} big />
        <Stat label="Pagado" value={formatPrice(calc.paid)} sub={calc.pending > 0 ? `Falta ${formatPrice(calc.pending)}` : "✓ Pagado completo"} accent={calc.pending > 0 ? "warn" : "ok"} />
        <Stat label="Ganaríamos" value={calc.gain !== null ? `${formatPrice(calc.gain)}${pct(calc.gain, calc.total)}` : "—"} accent={calc.gain !== null && calc.gain < 0 ? "bad" : "ok"} />
      </div>

      {/* Llegó */}
      {!recibido && pedidos.length > 0 && (
        <section className="mb-6 rounded-lg border border-campo/40 bg-campo/5 p-5">
          <h2 className="mb-1 font-semibold">¿Llegó el pedido?</h2>
          <p className="mb-3 text-sm text-carbon-700">
            Cuando lo tengan y esté todo bien: se suma al stock lo que se pidió y el costo de cada producto queda con sus extras y su parte del envío (el precio de venta no cambia).
            {sinVincular > 0 && <strong className="text-punzo"> Ojo: {sinVincular} producto{sinVincular === 1 ? "" : "s"} sin conectar no se va{sinVincular === 1 ? "" : "n"} a sumar.</strong>}
          </p>
          <ConfirmAction action={receiveCompraAction.bind(null, compra.id)} label="Llegó el pedido: sumar al stock" confirmLabel="¿Confirmás que llegó todo? Se suma al stock" className={btn.primary} />
        </section>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          {/* Lo que se pide */}
          <section className="overflow-hidden rounded-lg border border-carbon/10 bg-white">
            <header className="border-b border-carbon/10 bg-crudo-200/60 px-4 py-3">
              <h2 className="font-semibold">Lo que pedimos</h2>
            </header>
            {pedidos.length === 0 ? (
              <p className="px-4 py-6 text-sm text-carbon-500">Todavía no agregaste nada.</p>
            ) : (
              <ul className="divide-y divide-carbon/5">
                {pedidos.map((i) => {
                  const l = calc.byId.get(i.id)!;
                  const gain = i.sale_price !== null ? i.sale_price - l.finalUnit : null;
                  return (
                    <li key={i.id} className="px-4 py-3">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <p className="font-medium">
                            {i.qty} × {i.product_name}
                            {!i.variant_id && <span className="ml-1 rounded bg-punzo/10 px-1 text-[10px] font-bold uppercase text-punzo">Sin conectar</span>}
                          </p>
                          <p className="text-xs text-carbon-500">
                            Costo {formatPrice(i.unit_cost)} c/u
                            {i.extras.map((e) => (
                              <span key={e.label} className="ml-1 rounded bg-cuero/10 px-1.5 py-0.5 font-medium text-cuero">{e.label} +{formatPrice(e.amount)} c/u</span>
                            ))}
                            {l.shareUnit > 0 && <span className="ml-1 rounded bg-carbon/5 px-1.5 py-0.5">Envío/gastos +{formatPrice(Math.round(l.shareUnit))} c/u</span>}
                          </p>
                        </div>
                        <div className="text-right text-sm tabular-nums">
                          <p><span className="text-xs text-carbon-500">Costo final </span><strong>{formatPrice(l.finalUnit)}</strong> c/u</p>
                          <p className="text-xs text-carbon-500">Subtotal {formatPrice(l.total)}</p>
                          {gain !== null && (
                            <p className="text-xs">
                              Venta {formatPrice(i.sale_price!)} · <strong className={gain < 0 ? "text-punzo" : "text-campo"}>{gain >= 0 ? "+" : ""}{formatPrice(gain)}{pct(gain, l.finalUnit)}</strong>
                            </p>
                          )}
                        </div>
                      </div>
                      {!recibido && (
                        <div className="mt-2 flex flex-wrap gap-3">
                          <details>
                            <summary className="cursor-pointer text-xs text-cuero">Editar</summary>
                            <ActionForm action={updateCompraItemAction.bind(null, i.id, compra.id)} className="mt-2 space-y-3">
                              <CompraItemFields idPrefix={i.id} groups={groups} categories={cats} item={i} />
                              <div className="flex flex-wrap gap-2">
                                <SubmitButton variant="small">Guardar</SubmitButton>
                                <ConfirmAction action={deleteCompraItemAction.bind(null, i.id)} label="Quitar de la lista" className={btn.small} />
                              </div>
                            </ActionForm>
                          </details>
                          <details>
                            <summary className="cursor-pointer text-xs text-carbon-500">No se pidió</summary>
                            <ActionForm action={skipCompraItemAction.bind(null, i.id, compra.id)} className="mt-2 flex flex-wrap items-end gap-2">
                              <input type="hidden" name="skipped" value="1" />
                              <input name="skip_reason" required maxLength={300} placeholder="¿Por qué? Ej.: el proveedor no tenía stock" aria-label="Motivo" className={`${field} min-w-64 flex-1`} />
                              <SubmitButton variant="small">Marcar como no pedido</SubmitButton>
                            </ActionForm>
                          </details>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* No se pidieron */}
          {noPedidos.length > 0 && (
            <section className="rounded-lg border border-dashed border-carbon/20 bg-crudo-100 p-4">
              <h2 className="mb-2 text-sm font-semibold text-carbon-700">No se pidieron ({noPedidos.length})</h2>
              <ul className="space-y-2 text-sm">
                {noPedidos.map((i) => (
                  <li key={i.id} className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-carbon-500 line-through">{i.qty} × {i.product_name}</span>
                    <span className="flex-1 text-xs text-carbon-700">— {i.skip_reason}</span>
                    {!recibido && (
                      <ActionForm action={skipCompraItemAction.bind(null, i.id, compra.id)}>
                        <input type="hidden" name="skipped" value="0" />
                        <SubmitButton variant="small">Volver a pedirlo</SubmitButton>
                      </ActionForm>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Agregar */}
          {!recibido && (
            <details className="rounded-lg border border-cuero/30 bg-white p-5" open={compra.items.length === 0}>
              <summary className="cursor-pointer font-semibold">+ Agregar producto a este pedido</summary>
              <ActionForm action={addCompraItemAction.bind(null, compra.id)} resetOnSuccess key={compra.items.length} className="mt-4 space-y-3">
                <CompraItemFields idPrefix="nuevo" groups={groups} categories={cats} />
                <SubmitButton>+ Agregar</SubmitButton>
              </ActionForm>
            </details>
          )}

          {/* Gastos del pedido */}
          <section className="rounded-lg border border-carbon/10 bg-white p-5">
            <h2 className="mb-1 font-semibold">Gastos del pedido (envío, embalaje…)</h2>
            <p className="mb-3 text-xs text-carbon-500">
              <strong>Prorrateado</strong>: se reparte entre los productos según lo que vale cada uno y entra en su costo. <strong>Único</strong>: suma al total pero no al costo de cada producto.
            </p>
            {compra.extras.length > 0 && (
              <ul className="mb-3 divide-y divide-carbon/5 text-sm">
                {compra.extras.map((e) => (
                  <li key={e.id} className="flex items-center justify-between gap-2 py-2">
                    <span>{e.label} <span className="text-xs text-carbon-500">· {e.mode === "prorratear" ? "prorrateado" : "único"}</span></span>
                    <span className="flex items-center gap-2 tabular-nums">
                      {formatPrice(e.amount)}
                      {!recibido && <ConfirmAction action={deleteCompraExtraAction.bind(null, e.id, compra.id)} label="Quitar" className={btn.small} />}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {!recibido && (
              <ActionForm action={addCompraExtraAction.bind(null, compra.id)} resetOnSuccess className="flex flex-wrap items-end gap-2">
                <input name="label" required maxLength={80} placeholder="Envío" aria-label="Concepto" className={`${field} min-w-36 flex-1`} />
                <input name="amount" required inputMode="decimal" placeholder="$ total" aria-label="Monto" className={`${field} w-32`} />
                <select name="mode" defaultValue="prorratear" aria-label="Cómo se reparte" className={`${field} w-40`}>
                  <option value="prorratear">Prorratear</option>
                  <option value="unico">Gasto único</option>
                </select>
                <SubmitButton variant="secondary">+ Agregar gasto</SubmitButton>
              </ActionForm>
            )}
          </section>
        </div>

        <aside className="space-y-6">
          {/* Pagos */}
          <section className="rounded-lg border border-carbon/10 bg-white p-5">
            <h2 className="mb-1 font-semibold">Pagos al proveedor</h2>
            <p className={`mb-3 text-sm font-semibold ${calc.pending > 0 ? "text-punzo" : "text-campo"}`}>
              {calc.pending > 0 ? `Falta pagar ${formatPrice(calc.pending)}` : calc.total > 0 ? "✓ Pagado completo" : "Sin total todavía"}
            </p>
            {compra.pagos.length > 0 && (
              <ul className="mb-3 divide-y divide-carbon/5 text-sm">
                {compra.pagos.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-2 py-2">
                    <span>
                      {fechaCorta(p.paid_at)} <span className="text-xs text-carbon-500">· {PAGO_LABEL[p.payment_method]}</span>
                      {p.note && <span className="block text-xs text-carbon-500">{p.note}</span>}
                    </span>
                    <span className="flex items-center gap-2 tabular-nums">
                      {formatPrice(p.amount)}
                      <ConfirmAction action={deleteCompraPagoAction.bind(null, p.id)} label="✕" confirmLabel="¿Borrar?" className={btn.small} />
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <ActionForm action={addCompraPagoAction.bind(null, compra.id)} resetOnSuccess className="space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <input name="amount" required inputMode="decimal" placeholder="$ monto" aria-label="Monto pagado" className={field} />
                <input name="paid_at" type="date" defaultValue={hoyAR()} aria-label="Fecha del pago" className={field} />
              </div>
              <select name="payment_method" defaultValue="transferencia" aria-label="Cómo se pagó" className={field}>
                {PAGO_PROVEEDOR_MEDIOS.map((m) => <option key={m} value={m}>{PAGO_LABEL[m]}{m === "inversion" ? " (no sale de la caja)" : ""}</option>)}
              </select>
              <input name="note" maxLength={200} placeholder="Nota (seña, saldo…)" aria-label="Nota" className={field} />
              <p className="text-xs text-carbon-500">Se resta de la caja de ese medio el día del pago. Lo pagado con la inversión inicial no se resta.</p>
              <SubmitButton variant="secondary" className="w-full">+ Registrar pago</SubmitButton>
            </ActionForm>
          </section>

          {/* Entrega y estado */}
          <section className="rounded-lg border border-carbon/10 bg-white p-5">
            <h2 className="mb-3 font-semibold">Entrega y estado</h2>
            <ActionForm action={updateCompraAction.bind(null, compra.id)} className="space-y-3">
              <div>
                <label htmlFor="c-name" className="text-xs text-carbon-500">Nombre del pedido</label>
                <input id="c-name" name="name" required maxLength={120} defaultValue={compra.name} className={field} />
              </div>
              {recibido ? (
                <p className="text-sm font-medium text-campo">✓ Llegó y se sumó al stock.</p>
              ) : (
                <div className="space-y-1 text-sm">
                  <label className="flex items-center gap-2"><input type="radio" name="status" value="armando" defaultChecked={compra.status === "armando"} className="accent-cuero" /> Armando la lista</label>
                  <label className="flex items-center gap-2"><input type="radio" name="status" value="comprado" defaultChecked={compra.status === "comprado"} className="accent-cuero" /> Pedido hecho, esperando</label>
                </div>
              )}
              <div>
                <label htmlFor="c-dm" className="text-xs text-carbon-500">¿Cómo llega?</label>
                <select id="c-dm" name="delivery_method" defaultValue={compra.delivery_method ?? ""} className={field}>
                  <option value="">Sin definir</option>
                  <option value="retiro">Lo retiramos nosotros</option>
                  <option value="envio">Lo manda el proveedor</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="c-exp" className="text-xs text-carbon-500">Llega / retirar el</label>
                  <input id="c-exp" name="expected_at" type="date" defaultValue={compra.expected_at ?? ""} className={field} />
                </div>
                <div>
                  <label htmlFor="c-ship" className="text-xs text-carbon-500">Lo despachó el</label>
                  <input id="c-ship" name="shipped_at" type="date" defaultValue={compra.shipped_at ?? ""} className={field} />
                </div>
              </div>
              <input name="tracking" maxLength={120} defaultValue={compra.tracking} placeholder="Seguimiento / transporte (opcional)" aria-label="Seguimiento" className={field} />
              <textarea name="note" rows={2} defaultValue={compra.note} placeholder="Notas" aria-label="Notas" className={field} />
              <SubmitButton variant="small">Guardar</SubmitButton>
            </ActionForm>
          </section>

          {/* Repetir / borrar */}
          <section className="space-y-4 rounded-lg border border-carbon/10 bg-white p-5">
            <div>
              <h2 className="mb-1 font-semibold">Repetir este pedido</h2>
              <p className="mb-3 text-xs text-carbon-500">Crea uno nuevo igual al mismo proveedor, para ajustarlo.</p>
              <ActionForm action={duplicateCompraAction.bind(null, compra.id)} className="space-y-2">
                <input name="name" aria-label="Nombre del pedido nuevo" required maxLength={120} defaultValue={`${compra.supplier_name || "Pedido"} – ${mesActual()}`} className={field} />
                <SubmitButton variant="secondary" className="w-full">Volver a comprar</SubmitButton>
              </ActionForm>
            </div>
            <div className="border-t border-carbon/10 pt-4">
              <ConfirmAction action={deleteCompraAction.bind(null, compra.id)} label="Eliminar este pedido" confirmLabel="¿Seguro? Se borra entero" />
            </div>
          </section>
        </aside>
      </div>
    </>
  );
}

function Stat({ label, value, sub, accent, big = false }: { label: string; value: string; sub?: string; accent?: "ok" | "warn" | "bad"; big?: boolean }) {
  return (
    <div className={`rounded-lg border p-4 ${big ? "border-cuero/40 bg-crudo-100" : "border-carbon/10 bg-white"}`}>
      <p className="text-xs uppercase tracking-wide text-carbon-500">{label}</p>
      <p className={`mt-1 text-lg font-semibold tabular-nums ${accent === "ok" ? "text-campo" : accent === "bad" ? "text-punzo" : ""}`}>{value}</p>
      {sub && <p className={`text-xs ${accent === "warn" ? "font-semibold text-punzo" : "text-carbon-500"}`}>{sub}</p>}
    </div>
  );
}
