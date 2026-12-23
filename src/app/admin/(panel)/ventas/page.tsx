import Link from "next/link";
import { getAdminRepo } from "@/lib/data";
import { requireAdmin } from "@/lib/auth";
import { StoreError } from "@/lib/data/types";
import { formatDate, formatOrderNumber, formatPrice, normalizeSearch } from "@/lib/format";
import { CHANNEL_LABEL, FALTA_MIGRACION, METHOD_LABEL, diaAR, mesDe } from "@/lib/caja";
import { PAYMENT_LABEL } from "@/lib/payments";
import { nextStep, STEP_LABEL, STEP_TONE } from "@/lib/order-steps";
import type { VentaLocal } from "@/lib/types";
import { PageHeader } from "@/components/admin/page-header";
import { MesNav } from "@/components/admin/mes-nav";
import { btn, field } from "@/components/ui/styles";

export const metadata = { title: "Todas las ventas" };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

type Fila = {
  key: string;
  dia: string;
  orden: string;
  tipo: "web" | "local";
  href: string;
  titulo: string;
  canal: string;
  cliente: string;
  productos: string;
  total: number;
  cobro: string;
  estado?: { label: string; tone: string };
  cuenta: boolean;
};

const FILTROS = [
  { id: "", label: "Todas" },
  { id: "local", label: "En persona" },
  { id: "web", label: "Web" },
];

/** Ventas web y en persona en una sola lista, por mes. */
export default async function VentasPage({ searchParams }: Props) {
  await requireAdmin();
  const sp = await searchParams;
  const mes = mesDe(typeof sp.mes === "string" ? sp.mes : null);
  const tipo = sp.tipo === "web" || sp.tipo === "local" ? sp.tipo : "";
  const q = typeof sp.q === "string" ? sp.q.slice(0, 60) : "";
  const repo = await getAdminRepo();

  let locales: VentaLocal[] = [];
  let falta = false;
  try {
    locales = await repo.listVentasLocales(mes.from, mes.to);
  } catch (err) {
    if (err instanceof StoreError && err.message === FALTA_MIGRACION) falta = true;
    else throw err;
  }
  const web = await repo.listOrdersBetween(mes.from, mes.to);

  const filas: Fila[] = [
    ...web.map((o): Fila => {
      const step = nextStep(o);
      return {
        key: `w-${o.id}`, dia: diaAR(o.created_at), orden: o.created_at, tipo: "web", href: `/admin/pedidos/${o.id}`,
        titulo: formatOrderNumber(o.number), canal: "Web", cliente: o.customer_name,
        productos: o.items.map((i) => `${i.quantity} × ${i.product_name}${i.variant_name && i.variant_name !== "Único" ? ` · ${i.variant_name}` : ""}`).join(", "),
        total: o.total, cobro: PAYMENT_LABEL[o.payment_method], estado: { label: STEP_LABEL[step], tone: STEP_TONE[step] },
        cuenta: o.payment_status === "pagado" && o.status !== "cancelado",
      };
    }),
    ...locales.map((v): Fila => ({
      key: `l-${v.id}`, dia: v.sold_on, orden: v.created_at, tipo: "local", href: "/admin/ventas-local",
      titulo: `#${v.number}`, canal: CHANNEL_LABEL[v.channel], cliente: v.customer,
      productos: v.items.map((i) => `${i.qty} × ${i.product_name}${i.is_gift ? " (regalo)" : ""}`).join(", "),
      total: v.total, cobro: METHOD_LABEL[v.payment_method],
      estado: v.status === "anulada" ? { label: "Anulada", tone: "bg-carbon/10 text-carbon-500" } : undefined,
      cuenta: v.status === "registrada",
    })),
  ].sort((a, b) => b.dia.localeCompare(a.dia) || b.orden.localeCompare(a.orden));

  const t = normalizeSearch(q);
  const visibles = filas.filter((f) => (!tipo || f.tipo === tipo) && (!t || normalizeSearch(`${f.cliente} ${f.productos} ${f.titulo}`).includes(t)));
  const total = visibles.filter((f) => f.cuenta).reduce((s, f) => s + f.total, 0);
  const n = visibles.filter((f) => f.cuenta).length;
  const qs = (extra: Record<string, string>) => {
    const p = new URLSearchParams({ mes: mes.mes, ...(tipo ? { tipo } : {}), ...(q ? { q } : {}), ...extra });
    for (const [k, v] of [...p.entries()]) if (!v) p.delete(k);
    return `/admin/ventas?${p}`;
  };

  return (
    <>
      <PageHeader
        title="Todas las ventas"
        description="Lo que se vendió por la web y en persona, en una sola lista."
        actions={<Link href="/admin/ventas-local" className={btn.primary}>+ Venta rápida</Link>}
      />
      {falta && <p className="mb-4 rounded-md bg-suela/10 px-3 py-2 text-sm">{FALTA_MIGRACION}</p>}

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {FILTROS.map((f) => (
            <Link
              key={f.id}
              href={qs({ tipo: f.id })}
              className={`rounded-full border px-3 py-1.5 text-sm ${tipo === f.id ? "border-cuero bg-cuero text-crudo" : "border-carbon/15 bg-white hover:border-cuero/50"}`}
            >
              {f.label}
            </Link>
          ))}
        </div>
        <MesNav mes={mes} base={`/admin/ventas`} />
      </div>
      <form className="mb-4 flex gap-2">
        <input type="hidden" name="mes" value={mes.mes} />
        {tipo && <input type="hidden" name="tipo" value={tipo} />}
        <input name="q" defaultValue={q} placeholder="Buscar cliente o producto" aria-label="Buscar venta" className={field} />
        <button className={btn.secondary}>Buscar</button>
      </form>

      <p className="mb-3 text-sm text-carbon-700">
        {n} venta{n === 1 ? "" : "s"} cobrada{n === 1 ? "" : "s"} por <strong className="tabular-nums">{formatPrice(total)}</strong>
        {tipo === "" && " (los pedidos web cuentan cuando están pagados)"}.
      </p>

      <ul className="space-y-2">
        {visibles.map((f) => (
          <li key={f.key}>
            <Link href={f.href} className={`block rounded-lg border border-carbon/10 bg-white p-4 transition hover:border-cuero/40 ${f.estado?.label === "Anulada" ? "opacity-60" : ""}`}>
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <span className="text-sm text-carbon-500">
                  {formatDate(f.dia)} · <span className="font-mono font-semibold text-cuero">{f.titulo}</span> · {f.canal}
                </span>
                <span className="font-semibold tabular-nums">{formatPrice(f.total)}</span>
              </div>
              <p className="mt-1 font-medium">{f.cliente || <span className="text-carbon-500">Sin nombre</span>}</p>
              <p className="mt-0.5 text-sm text-carbon-700">{f.productos}</p>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                <span className="rounded bg-crudo-200 px-2 py-0.5">{f.cobro}</span>
                {f.estado && <span className={`rounded px-2 py-0.5 font-semibold ${f.estado.tone}`}>{f.estado.label}</span>}
              </div>
            </Link>
          </li>
        ))}
        {!visibles.length && (
          <li className="rounded-lg border border-dashed border-carbon/20 bg-white p-8 text-center text-sm text-carbon-500">
            No hay ventas en {mes.label.toLowerCase()}{q ? " con esa búsqueda" : ""}.
          </li>
        )}
      </ul>
    </>
  );
}
