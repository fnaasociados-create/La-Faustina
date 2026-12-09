import Link from "next/link";
import { notFound } from "next/navigation";
import { getAdminRepo } from "@/lib/data";
import { requireAdmin } from "@/lib/auth";
import { formatDate, formatPrice, whatsappLink } from "@/lib/format";
import { site } from "@/config/site";
import { mensajeProveedor, mesActual, porProveedor } from "@/lib/compras";
import { PageHeader } from "@/components/admin/page-header";
import { ActionForm, ConfirmAction, SubmitButton } from "@/components/admin/action-form";
import { PriceCalc } from "@/components/admin/price-calc";
import { CompraSupplierFields } from "@/components/admin/compra-supplier-fields";
import {
  addCompraItemAction,
  deleteCompraAction,
  deleteCompraItemAction,
  duplicateCompraAction,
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

  const suppliers = await repo.listSuppliers().catch(() => []);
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
      <PageHeader title={compra.name} description={`Creado el ${formatDate(compra.created_at)} · ${compra.status === "comprado" ? "Comprado" : "Armando"}`} />

      {/* Totales */}
      <div className="mb-6 grid gap-3 sm:grid-cols-4">
        <Stat label="Unidades" value={String(units)} />
        <Stat label="Total a gastar" value={formatPrice(cost)} big />
        <Stat label="Venderíamos" value={sale ? formatPrice(sale) : "—"} />
        <Stat label="Ganaríamos" value={sale ? `${formatPrice(sale - cost)}${pct(sale - cost, cost)}` : "—"} accent />
      </div>
      {sinPrecio > 0 && <p className="mb-4 text-sm text-carbon-500">{sinPrecio} producto{sinPrecio === 1 ? "" : "s"} sin precio de venta: no entra{sinPrecio === 1 ? "" : "n"} en &quot;Venderíamos&quot;.</p>}

      {/* Agregar */}
      <section className="mb-6 rounded-lg border border-cuero/30 bg-white p-5">
        <h2 className="mb-3 font-semibold">Agregar al pedido</h2>
        <ActionForm action={addCompraItemAction.bind(null, compra.id)} resetOnSuccess key={compra.items.length} className="space-y-3">
          <ItemFields idPrefix="nuevo" known={knownList} />
          <SubmitButton>+ Agregar</SubmitButton>
        </ActionForm>
      </section>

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
                      <details className="mt-2">
                        <summary className="cursor-pointer text-xs text-cuero">Editar</summary>
                        <ActionForm action={updateCompraItemAction.bind(null, i.id)} className="mt-2 space-y-3">
                          <ItemFields idPrefix={i.id} known={knownList} item={i} />
                          <div className="flex flex-wrap gap-2">
                            <SubmitButton variant="small">Guardar</SubmitButton>
                            <ConfirmAction action={deleteCompraItemAction.bind(null, i.id)} label="Quitar" className={btn.small} />
                          </div>
                        </ActionForm>
                      </details>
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
            <div className="flex gap-4 text-sm">
              <label className="flex items-center gap-2"><input type="radio" name="status" value="armando" defaultChecked={compra.status === "armando"} className="accent-cuero" /> Armando</label>
              <label className="flex items-center gap-2"><input type="radio" name="status" value="comprado" defaultChecked={compra.status === "comprado"} className="accent-cuero" /> Ya lo compramos</label>
            </div>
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

function ItemFields({ idPrefix, known, item }: { idPrefix: string; known: { name: string; phone: string }[]; item?: CompraItem }) {
  return (
    <>
      <div className="grid gap-2 sm:grid-cols-[2fr_0.6fr]">
        <div>
          <label htmlFor={`${idPrefix}-prod`} className="text-xs text-carbon-500">¿Qué compramos? *</label>
          <input id={`${idPrefix}-prod`} name="product_name" required maxLength={160} defaultValue={item?.product_name} placeholder="Ej.: Mate galleta negro" className={field} />
        </div>
        <div>
          <label htmlFor={`${idPrefix}-qty`} className="text-xs text-carbon-500">Cantidad *</label>
          <input id={`${idPrefix}-qty`} name="qty" required type="number" min={1} step={1} defaultValue={item?.qty ?? 1} className={field} />
        </div>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <CompraSupplierFields idPrefix={idPrefix} known={known} name={item?.supplier_name} phone={item?.supplier_phone} />
      </div>
      <PriceCalc
        idPrefix={idPrefix}
        cost={item?.unit_cost}
        price={item?.sale_price}
        margin={item && item.sale_price !== null && item.unit_cost > 0 ? Math.round(((item.sale_price - item.unit_cost) / item.unit_cost) * 1000) / 10 : null}
        priceRequired={false}
        unitLabel=" c/u"
        compact
      />
    </>
  );
}

function ItemRow({ item: i }: { item: CompraItem }) {
  const subtotal = i.qty * i.unit_cost;
  const gain = i.sale_price !== null ? i.qty * (i.sale_price - i.unit_cost) : null;
  return (
    <div className="grid gap-1 text-sm sm:grid-cols-[2fr_1fr_1fr_1fr] sm:items-baseline">
      <p className="font-medium">{i.qty} × {i.product_name}</p>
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
