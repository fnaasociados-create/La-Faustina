import { getAdminRepo } from "@/lib/data";
import { requireAdmin } from "@/lib/auth";
import { StoreError } from "@/lib/data/types";
import { formatDate, formatPrice } from "@/lib/format";
import { CHANNEL_LABEL, FALTA_MIGRACION, METHOD_LABEL, diaAR, gananciaVenta, mesDe, resumenCaja, ventaSinCosto } from "@/lib/caja";
import type { VentaLocal } from "@/lib/types";
import { PageHeader } from "@/components/admin/page-header";
import { ConfirmAction } from "@/components/admin/action-form";
import { FaltaMigracion, MesNav } from "@/components/admin/mes-nav";
import { VentaRapidaForm, type VentaGroup } from "@/components/admin/venta-rapida-form";
import { Badge } from "@/components/ui/badges";
import { btn } from "@/components/ui/styles";
import { anularVentaLocalAction } from "@/app/admin/actions";
import { agruparClientes } from "@/lib/clientes";

export const metadata = { title: "Venta rápida" };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function VentasLocalPage({ searchParams }: Props) {
  await requireAdmin();
  const sp = await searchParams;
  const mes = mesDe(typeof sp.mes === "string" ? sp.mes : null);
  const repo = await getAdminRepo();

  const products = await repo.listProducts();
  const costs = await repo.getVariantCosts(products.flatMap((p) => p.variants.map((v) => v.id)));
  const byCat = new Map<string, VentaGroup["options"]>();
  for (const p of products) {
    const key = p.category_name ?? "Sin categoría";
    for (const v of p.variants) {
      byCat.set(key, [
        ...(byCat.get(key) ?? []),
        { id: v.id, label: p.variants.length > 1 ? `${p.name} · ${v.name}` : p.name, price: v.price, stock: v.stock, cost: costs[v.id]?.cost ?? null },
      ]);
    }
  }
  const groups: VentaGroup[] = [...byCat.entries()]
    .sort(([a], [b]) => a.localeCompare(b, "es"))
    .map(([category, options]) => ({ category, options: options.sort((a, b) => a.label.localeCompare(b.label, "es")) }));

  const clientes = agruparClientes(await repo.clientesData())
    .filter((c) => c.name)
    .slice(0, 500)
    .map((c) => ({ name: c.name, phone: c.phone }));

  let ventas: VentaLocal[] = [];
  let falta: string | null = null;
  try {
    ventas = await repo.listVentasLocales(mes.from, mes.to);
  } catch (err) {
    if (err instanceof StoreError && err.message === FALTA_MIGRACION) falta = err.message;
    else throw err;
  }
  const r = resumenCaja({ ventas, gastos: [], web: [], pagos_proveedores: [] });

  return (
    <>
      <PageHeader
        title="Venta rápida"
        description="Ventas en persona, por WhatsApp o Instagram. Descuenta el stock solo y queda en la caja."
      />
      {falta ? (
        <FaltaMigracion message={falta} />
      ) : (
        <>
          {groups.length ? (
            <VentaRapidaForm groups={groups} today={diaAR(new Date())} clientes={clientes} />
          ) : (
            <p className="text-sm text-carbon-500">Primero cargá productos en Productos → Lista y edición.</p>
          )}

          <div className="mb-3 mt-10 flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-2xl font-semibold">Ventas del mes</h2>
            <MesNav mes={mes} base="/admin/ventas-local" />
          </div>
          <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Card label="Efectivo" value={formatPrice(r.entradas.efectivo)} />
            <Card label="Transferencia" value={formatPrice(r.entradas.transferencia)} />
            <Card label="Total vendido" value={formatPrice(r.local.total)} hint={`${r.local.count} venta${r.local.count === 1 ? "" : "s"}`} />
            <Card label="Ganancia" value={formatPrice(r.local.ganancia)} hint={r.local.sinCosto ? `${r.local.sinCosto} con productos sin costo` : undefined} />
          </div>
          <div className="overflow-x-auto rounded-lg border border-carbon/10 bg-white">
            <table className="w-full min-w-[760px] text-sm">
              <thead className="bg-crudo-200/60 text-left text-xs uppercase tracking-wide text-carbon-500">
                <tr>
                  <th className="px-4 py-3">Fecha</th>
                  <th className="px-4 py-3">Productos</th>
                  <th className="px-4 py-3">Cobro</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3 text-right">Ganancia</th>
                  <th className="px-4 py-3">Cliente / nota</th>
                  <th className="px-4 py-3"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-carbon/10">
                {ventas.map((v) => {
                  const anulada = v.status === "anulada";
                  return (
                    <tr key={v.id} className={anulada ? "text-carbon-500 line-through decoration-carbon/40" : undefined}>
                      <td className="px-4 py-2.5 align-top">
                        {formatDate(v.sold_on)}
                        <span className="block text-xs text-carbon-500">#{v.number} · {CHANNEL_LABEL[v.channel]}</span>
                      </td>
                      <td className="px-4 py-2.5 align-top">
                        {v.items.map((i) => (
                          <span key={i.id} className="block">
                            {i.qty} × {i.product_name}
                            {i.is_gift ? " (regalo)" : ` · ${formatPrice(i.unit_price)}`}
                          </span>
                        ))}
                        {v.discount > 0 && <span className="block text-xs text-carbon-500">Descuento {formatPrice(v.discount)}</span>}
                      </td>
                      <td className="px-4 py-2.5 align-top">{METHOD_LABEL[v.payment_method]}</td>
                      <td className="px-4 py-2.5 text-right align-top font-semibold tabular-nums">{formatPrice(v.total)}</td>
                      <td className="px-4 py-2.5 text-right align-top tabular-nums">
                        {formatPrice(gananciaVenta(v))}
                        {ventaSinCosto(v) && <span className="block text-xs text-carbon-500">falta costo</span>}
                      </td>
                      <td className="px-4 py-2.5 align-top text-xs text-carbon-500">{[v.customer, v.customer_phone, v.note].filter(Boolean).join(" · ")}</td>
                      <td className="px-4 py-2.5 text-right align-top no-underline">
                        {anulada ? (
                          <Badge tone="neutral">Anulada</Badge>
                        ) : (
                          <ConfirmAction action={anularVentaLocalAction.bind(null, v.id)} label="Anular" confirmLabel="¿Anular? Vuelve al stock" className={btn.small} />
                        )}
                      </td>
                    </tr>
                  );
                })}
                {!ventas.length && (
                  <tr><td colSpan={7} className="px-4 py-8 text-center text-carbon-500">Todavía no hay ventas en {mes.label.toLowerCase()}.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  );
}

function Card({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-lg border border-carbon/10 bg-white p-4">
      <p className="text-xs uppercase tracking-wide text-carbon-500">{label}</p>
      <p className="mt-1 font-display text-2xl font-semibold tabular-nums">{value}</p>
      {hint && <p className="mt-1 text-xs text-carbon-500">{hint}</p>}
    </div>
  );
}
