import Link from "next/link";
import { getAdminRepo } from "@/lib/data";
import { requireAdmin } from "@/lib/auth";
import { StoreError } from "@/lib/data/types";
import { formatDate, formatPrice } from "@/lib/format";
import { FALTA_MIGRACION, METHOD_LABEL, mesDe, resumenCaja } from "@/lib/caja";
import { CAJA_METHODS, type CajaData } from "@/lib/types";
import { PageHeader } from "@/components/admin/page-header";
import { FaltaMigracion, MesNav } from "@/components/admin/mes-nav";
import { btn } from "@/components/ui/styles";

export const metadata = { title: "Caja" };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function CajaPage({ searchParams }: Props) {
  await requireAdmin();
  const sp = await searchParams;
  const mes = mesDe(typeof sp.mes === "string" ? sp.mes : null);
  let data: CajaData | null = null;
  let falta: string | null = null;
  try {
    data = await (await getAdminRepo()).caja(mes.from, mes.to);
  } catch (err) {
    if (err instanceof StoreError && err.message === FALTA_MIGRACION) falta = err.message;
    else throw err;
  }

  return (
    <>
      <PageHeader
        title="Caja"
        description="Lo que entró y salió en el mes (ventas, gastos y pagos a proveedores), por medio de pago."
        actions={<MesNav mes={mes} base="/admin/caja" />}
      />
      {falta || !data ? (
        <FaltaMigracion message={falta ?? FALTA_MIGRACION} />
      ) : (
        <Resumen data={data} />
      )}
    </>
  );
}

function Resumen({ data }: { data: CajaData }) {
  const r = resumenCaja(data);
  // Medios sin movimiento en el mes no se muestran (salvo efectivo y transferencia, siempre).
  const medios = CAJA_METHODS.filter((m) => m === "efectivo" || m === "transferencia" || r.entradas[m] || r.gastos[m] || r.compras[m]);

  return (
    <>
      <div className="mb-6 flex flex-wrap gap-2">
        <Link href="/admin/ventas-local" className={btn.primary}>+ Venta rápida</Link>
        <Link href="/admin/gastos" className={btn.secondary}>+ Gasto</Link>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {medios.map((m) => (
          <div key={m} className="rounded-lg border border-carbon/10 bg-white p-5">
            <p className="text-xs uppercase tracking-wide text-carbon-500">{METHOD_LABEL[m]}</p>
            <p className={`mt-2 font-display text-3xl font-semibold tabular-nums ${r.saldo[m] < 0 ? "text-punzo" : ""}`}>{formatPrice(r.saldo[m])}</p>
            <p className="mt-2 text-xs text-carbon-500">
              Entró {formatPrice(r.entradas[m])} · Gastos {formatPrice(r.gastos[m])} · Proveedores {formatPrice(r.compras[m])}
            </p>
          </div>
        ))}
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Dato label="Total que entró" value={formatPrice(r.totalEntradas)} hint={`${r.local.count} ventas en local · ${r.web.count} pedidos web pagados`} />
        <Dato label="Gastos" value={formatPrice(r.totalGastos)} />
        <Dato
          label="Pagos a proveedores"
          value={formatPrice(r.totalCompras)}
          hint={r.inversion ? `Además, ${formatPrice(r.inversion)} pagados con la inversión inicial (no salen de la caja)` : "Cargados en cada pedido de Compras"}
        />
        <Dato label="Queda" value={formatPrice(r.saldoTotal)} />
      </div>

      <div className="mt-4 grid gap-3">
        <Dato
          label="Ganancia de las ventas en local"
          value={formatPrice(r.local.ganancia)}
          hint={`Vendido ${formatPrice(r.local.total)} · nos costó ${formatPrice(r.local.costo)}${r.local.sinCosto ? ` · ${r.local.sinCosto} venta${r.local.sinCosto === 1 ? "" : "s"} con productos sin costo cargado` : ""}`}
        />
      </div>

      <h2 className="mb-3 mt-10 font-display text-2xl font-semibold">Día por día</h2>
      <div className="overflow-x-auto rounded-lg border border-carbon/10 bg-white">
        <table className="w-full text-sm">
          <thead className="bg-crudo-200/60 text-left text-xs uppercase tracking-wide text-carbon-500">
            <tr>
              <th className="px-3 py-3">Día</th>
              <th className="px-3 py-3 text-right">En local</th>
              <th className="px-3 py-3 text-right">Web</th>
              <th className="px-3 py-3 text-right">Salió</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-carbon/10">
            {r.porDia.map((d) => (
              <tr key={d.dia}>
                <td className="px-3 py-2.5 whitespace-nowrap">{formatDate(d.dia).slice(0, 5)}</td>
                <td className="px-3 py-2.5 text-right tabular-nums">{d.local ? formatPrice(d.local) : "—"}</td>
                <td className="px-3 py-2.5 text-right tabular-nums">{d.web ? formatPrice(d.web) : "—"}</td>
                <td className="px-3 py-2.5 text-right tabular-nums">{d.gastos + d.compras ? formatPrice(d.gastos + d.compras) : "—"}</td>
              </tr>
            ))}
            {!r.porDia.length && <tr><td colSpan={4} className="px-4 py-8 text-center text-carbon-500">Sin movimientos este mes.</td></tr>}
          </tbody>
        </table>
      </div>
      {r.local.anuladas > 0 && <p className="mt-3 text-xs text-carbon-500">{r.local.anuladas} venta{r.local.anuladas === 1 ? "" : "s"} anulada{r.local.anuladas === 1 ? "" : "s"} no se cuenta{r.local.anuladas === 1 ? "" : "n"}.</p>}
    </>
  );
}

function Dato({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-lg border border-carbon/10 bg-white p-4">
      <p className="text-xs uppercase tracking-wide text-carbon-500">{label}</p>
      <p className="mt-1 font-display text-2xl font-semibold tabular-nums">{value}</p>
      {hint && <p className="mt-1 text-xs text-carbon-500">{hint}</p>}
    </div>
  );
}
