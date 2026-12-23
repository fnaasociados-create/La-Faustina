import { getAdminRepo } from "@/lib/data";
import { requireAdmin } from "@/lib/auth";
import { StoreError } from "@/lib/data/types";
import { formatDate, formatPrice } from "@/lib/format";
import { CHANNEL_LABEL, FALTA_MIGRACION, METHOD_LABEL, diaAR, gananciaVenta, mesDe, resumenCaja, ventaSinCosto } from "@/lib/caja";
import type { VentaLocal } from "@/lib/types";
import { PageHeader } from "@/components/admin/page-header";
import { ConfirmAction } from "@/components/admin/action-form";
import { FaltaMigracion, MesNav } from "@/components/admin/mes-nav";
import { VentaRapidaForm } from "@/components/admin/venta-rapida-form";
import { pickerOptions } from "@/lib/admin-options";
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
  const options = pickerOptions(products).map((o) => ({ ...o, cost: costs[o.id]?.cost ?? null }));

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
        description="En persona, WhatsApp o Instagram. Descuenta el stock y queda en la caja."
      />
      {falta ? (
        <FaltaMigracion message={falta} />
      ) : (
        <>
          {options.length ? (
            <VentaRapidaForm options={options} today={diaAR(new Date())} clientes={clientes} />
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
          <ul className="space-y-2">
            {ventas.map((v) => {
              const anulada = v.status === "anulada";
              return (
                <li key={v.id} className={`rounded-lg border border-carbon/10 bg-white p-4 ${anulada ? "opacity-60" : ""}`}>
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                    <span className="text-sm text-carbon-500">
                      {formatDate(v.sold_on)} · <span className="font-mono font-semibold text-cuero">#{v.number}</span> · {CHANNEL_LABEL[v.channel]}
                    </span>
                    <span className={`font-semibold tabular-nums ${anulada ? "line-through" : ""}`}>{formatPrice(v.total)}</span>
                  </div>
                  <ul className="mt-1 text-sm">
                    {v.items.map((i) => (
                      <li key={i.id}>
                        {i.qty} × {i.product_name}
                        <span className="text-carbon-500">{i.is_gift ? " (regalo)" : ` · ${formatPrice(i.unit_price)}`}</span>
                      </li>
                    ))}
                  </ul>
                  {v.discount > 0 && <p className="text-xs text-carbon-500">Descuento {formatPrice(v.discount)}</p>}
                  {(v.customer || v.customer_phone || v.note) && (
                    <p className="mt-1 text-xs text-carbon-500">{[v.customer, v.customer_phone, v.note].filter(Boolean).join(" · ")}</p>
                  )}
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="rounded bg-crudo-200 px-2 py-0.5">{METHOD_LABEL[v.payment_method]}</span>
                      {!anulada && (
                        <span className="text-carbon-500">
                          Ganancia {formatPrice(gananciaVenta(v))}
                          {ventaSinCosto(v) && " (falta costo)"}
                        </span>
                      )}
                    </span>
                    {anulada ? (
                      <Badge tone="neutral">Anulada</Badge>
                    ) : (
                      <ConfirmAction action={anularVentaLocalAction.bind(null, v.id)} label="Anular" confirmLabel="¿Anular? Vuelve al stock" className={btn.small} />
                    )}
                  </div>
                </li>
              );
            })}
            {!ventas.length && (
              <li className="rounded-lg border border-dashed border-carbon/20 bg-white p-8 text-center text-sm text-carbon-500">Todavía no hay ventas en {mes.label.toLowerCase()}.</li>
            )}
          </ul>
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
