import Link from "next/link";
import { notFound } from "next/navigation";
import { getAdminRepo } from "@/lib/data";
import { requireAdmin } from "@/lib/auth";
import { formatDate, formatPrice, whatsappLink } from "@/lib/format";
import { site } from "@/config/site";
import { mensajeProveedor, mesActual, porProveedor } from "@/lib/compras";
import { PageHeader } from "@/components/admin/page-header";
import { ActionForm, ConfirmAction, SubmitButton } from "@/components/admin/action-form";
import { CompraItemFields, type ProductGroup } from "@/components/admin/compra-item-fields";
import {
  addCompraItemAction,
  deleteCompraAction,
  deleteCompraItemAction,
  duplicateCompraAction,
  receiveCompraAction,
  updateCompraAction,
  updateCompraItemAction,
} from "@/app/admin/actions";
import { btn, field } from "@/components/ui/styles";
import type { CompraItem } from "@/lib/types";

export const metadata = { title: "Pedido de compra" };

const pct = (gain: number, cost: number) => (cost > 0 ? ` (${String(Math.round((gain / cost) * 1000) / 10).replace(".", ",")} %)` : "");

export default async function CompraPage({ params }: PageProps<"/admin/mis-compras/[id]">) {
  await requireAdmin();
  const { id } = await params;
  const repo = await getAdminRepo();
  const compra = await repo.getCompra(id);
  if (!compra) notFound();

  const [suppliers, products, categories] = await Promise.all([repo.listSuppliers().catch(() => []), repo.listProducts(), repo.listCategories()]);
  const costs = await repo.getVariantCosts(products.flatMap((p) => p.variants.map((v) => v.id)));
  const byCat = new Map<string, ProductGroup["options"]>();
  for (const p of products) {
    const key = p.category_name ?? "Sin categoría";
    for (const v of p.variants) {
      byCat.set(key, [...(byCat.get(key) ?? []), { id: v.id, label: p.variants.length > 1 ? `${p.name} · ${v.name}` : p.name, price: v.price, cost: costs[v.id]?.cost ?? null }]);
    }
  }
  const groups: ProductGroup[] = [...byCat.entries()].sort(([a], [b]) => a.localeCompare(b, "es")).map(([category, options]) => ({ category, options }));
  const cats = categories.map((c) => ({ id: c.id, name: c.name }));
  const recibido = compra.status === "recibido";
  const sinVincular = compra.items.filter((i) => !i.variant_id).length;
  const known = new Map<string, { name: string; phone: string }>();
  for (const s of suppliers) known.set(s.name.toLowerCase(), { name: s.name, phone: s.whatsapp });
  for (const i of compra.items) if (i.supplier_name && !known.has(i.supplier_name.toLowerCase())) known.set(i.supplier_name.toLowerCase(), { name: i.supplier_name, phone: i.supplier_phone });
  const knownList = [...known.values()];

  const grupos = porProveedor(compra.items);
  const cost = compra.items.reduce((s, i) => s + i.qty * i.unit_cost, 0);
  const sale = compra.items.reduce((s, i) => s + i.qty * (i.sale_price ?? 0), 0);
  const units = compra.items.reduce((s, i) => s + i.qty, 0);
  const sinPrecio = compra.items.filter((i) => i.sale_price === null).length;

  return (
    <>
      <p className="mb-2 text-sm"><Link href="/admin/mis-compras" className="text-cuero hover:underline">← Compras</Link></p>
      <PageHeader title={compra.name} description={`Creado el ${formatDate(compra.created_at)} · ${recibido ? `Llegó el ${formatDate(compra.received_at ?? compra.updated_at)} y se sumó al stock` : compra.status === "comprado" ? "Pedido hecho, esperando que llegue" : "Armando"}`} />

      {/* Totales */}
      <div className="mb-6 grid gap-3 sm:grid-cols-4">
        <Stat label="Unidades" value={String(units)} />
        <Stat label="Total a gastar" value={formatPrice(cost)} big />
        <Stat label="Venderíamos" value={sale ? formatPrice(sale) : "—"} />
        <Stat label="Ganaríamos" value={sale ? `${formatPrice(sale - cost)}${pct(sale - cost, cost)}` : "—"} accent />
      </div>
      {sinPrecio > 0 && <p className="mb-4 text-sm text-carbon-500">{sinPrecio} producto{sinPrecio === 1 ? "" : "s"} sin precio de venta: no entra{sinPrecio === 1 ? "" : "n"} en &quot;Venderíamos&quot;.</p>}

      {/* Llegó */}
      {!recibido && compra.items.length > 0 && (
        <section className="mb-6 rounded-lg border border-campo/40 bg-campo/5 p-5">
          <h2 className="mb-1 font-semibold">¿Llegó el pedido?</h2>
          <p className="mb-3 text-sm text-carbon-700">
            Cuando lo tengan y esté todo bien, tocá el botón: se suma al stock de cada producto, queda en Movimientos de stock y se actualiza el costo (el precio de venta no cambia).
            {sinVincular > 0 && <strong className="text-punzo"> Ojo: {sinVincular} ítem{sinVincular === 1 ? "" : "s"} sin producto conectado no se va{sinVincular === 1 ? "" : "n"} a sumar; conectalo{sinVincular === 1 ? "" : "s"} con &quot;Editar&quot;.</strong>}
          </p>
          <ConfirmAction action={receiveCompraAction.bind(null, compra.id)} label="📦 Llegó el pedido: sumar al stock" confirmLabel="¿Confirmás que llegó todo? Se suma al stock" className={btn.primary} />
        </section>
      )}

      {/* Agregar */}
      {!recibido && (
        <section className="mb-6 rounded-lg border border-cuero/30 bg-white p-5">
          <h2 className="mb-3 font-semibold">Agregar al pedido</h2>
          <ActionForm action={addCompraItemAction.bind(null, compra.id)} resetOnSuccess key={compra.items.length} className="space-y-3">
            <CompraItemFields idPrefix="nuevo" groups={groups} categories={cats} known={knownList} />
            <SubmitButton>+ Agregar</SubmitButton>
          </ActionForm>
        </section>
      )}

      {/* Por proveedor */}
      {grupos.length === 0 ? (
        <p className="mb-6 text-carbon-500">Todavía no agregaste nada.</p>
      ) : (
        <div className="mb-8 space-y-5">
          {grupos.map((g) => {
            const wa = g.phone ? whatsappLink(g.phone, mensajeProveedor(site.name, g)) : null;
            return (
              <section key={g.key} className="overflow-hidden rounded-lg border border-carbon/10 bg-white">
                <header className="flex flex-wrap items-center justify-between gap-2 bg-crudo-200/60 px-4 py-3">
                  <div>
                    <h2 className="font-semibold">{g.name}</h2>
                    <p className="text-xs text-carbon-500">{g.phone || "Sin teléfono"} · {g.units} unidades · gastamos <strong>{formatPrice(g.cost)}</strong></p>
                  </div>
                  {wa && (
                    <a href={wa} target="_blank" rel="noopener" className={btn.small}>Pedirle por WhatsApp ↗</a>
                  )}
                </header>
                <ul className="divide-y divide-carbon/5">
                  {g.items.map((i) => (
                    <li key={i.id} className="px-4 py-3">
                      <ItemRow item={i} />
                      {!recibido && (
                        <details className="mt-2" open={!i.variant_id}>
                          <summary className="cursor-pointer text-xs text-cuero">Editar</summary>
                          <ActionForm action={updateCompraItemAction.bind(null, i.id, compra.id)} className="mt-2 space-y-3">
                            <CompraItemFields idPrefix={i.id} groups={groups} categories={cats} known={knownList} item={i} />
                            <div className="flex flex-wrap gap-2">
                              <SubmitButton variant="small">Guardar</SubmitButton>
                              <ConfirmAction action={deleteCompraItemAction.bind(null, i.id)} label="Quitar" className={btn.small} />
                            </div>
                          </ActionForm>
                        </details>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      )}

      {/* Estado, repetir, borrar */}
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-lg border border-carbon/10 bg-white p-5">
          <h2 className="mb-3 font-semibold">Datos del pedido</h2>
          <ActionForm action={updateCompraAction.bind(null, compra.id)} className="space-y-3">
            <div>
              <label htmlFor="c-name" className="text-xs text-carbon-500">Nombre</label>
              <input id="c-name" name="name" required maxLength={120} defaultValue={compra.name} className={field} />
            </div>
            {recibido ? (
              <p className="text-sm font-medium text-campo">✓ Llegó y se sumó al stock.</p>
            ) : (
              <div className="flex flex-wrap gap-4 text-sm">
                <label className="flex items-center gap-2"><input type="radio" name="status" value="armando" defaultChecked={compra.status === "armando"} className="accent-cuero" /> Armando</label>
                <label className="flex items-center gap-2"><input type="radio" name="status" value="comprado" defaultChecked={compra.status === "comprado"} className="accent-cuero" /> Pedido hecho (esperando que llegue)</label>
              </div>
            )}
            <div>
              <label htmlFor="c-note" className="text-xs text-carbon-500">Notas</label>
              <textarea id="c-note" name="note" rows={2} defaultValue={compra.note} placeholder="Ej.: pagado por transferencia, llega el viernes…" className={field} />
            </div>
            <SubmitButton variant="small">Guardar</SubmitButton>
          </ActionForm>
        </section>

        <section className="space-y-4 rounded-lg border border-carbon/10 bg-white p-5">
          <div>
            <h2 className="mb-1 font-semibold">Repetir este pedido</h2>
            <p className="mb-3 text-sm text-carbon-500">Crea uno nuevo igual (mismos productos, proveedores y cantidades) para que lo ajusten.</p>
            <ActionForm action={duplicateCompraAction.bind(null, compra.id)} className="flex flex-wrap items-end gap-2">
              <input name="name" aria-label="Nombre del pedido nuevo" required maxLength={120} defaultValue={`Pedido ${mesActual()}`} className={`${field} min-w-48 flex-1`} />
              <SubmitButton variant="secondary">Volver a comprar</SubmitButton>
            </ActionForm>
          </div>
          <div className="border-t border-carbon/10 pt-4">
            <ConfirmAction action={deleteCompraAction.bind(null, compra.id)} label="Eliminar este pedido" confirmLabel="¿Seguro? Se borra entero" />
          </div>
        </section>
      </div>
    </>
  );
}

function ItemRow({ item: i }: { item: CompraItem }) {
  const subtotal = i.qty * i.unit_cost;
  const gain = i.sale_price !== null ? i.qty * (i.sale_price - i.unit_cost) : null;
  return (
    <div className="grid gap-1 text-sm sm:grid-cols-[2fr_1fr_1fr_1fr] sm:items-baseline">
      <p className="font-medium">{i.qty} × {i.product_name}{!i.variant_id && <span className="ml-1 rounded bg-punzo/10 px-1 text-[10px] font-bold uppercase text-punzo">Sin conectar</span>}</p>
      <p className="tabular-nums text-carbon-700"><span className="text-xs text-carbon-500">Costo c/u </span>{formatPrice(i.unit_cost)}</p>
      <p className="tabular-nums"><span className="text-xs text-carbon-500">Subtotal </span><strong>{formatPrice(subtotal)}</strong></p>
      <p className="tabular-nums">
        {i.sale_price !== null ? (
          <>
            <span className="text-xs text-carbon-500">Venta {formatPrice(i.sale_price)} · </span>
            <strong className={gain! < 0 ? "text-punzo" : "text-campo"}>+{formatPrice(gain!)}</strong>
          </>
        ) : (
          <span className="text-xs text-carbon-500">Sin precio de venta</span>
        )}
      </p>
    </div>
  );
}

function Stat({ label, value, accent = false, big = false }: { label: string; value: string; accent?: boolean; big?: boolean }) {
  return (
    <div className={`rounded-lg border p-4 ${big ? "border-cuero/40 bg-crudo-100" : "border-carbon/10 bg-white"}`}>
      <p className="text-xs uppercase tracking-wide text-carbon-500">{label}</p>
      <p className={`mt-1 text-xl font-semibold tabular-nums ${accent ? "text-campo" : ""}`}>{value}</p>
    </div>
  );
}
