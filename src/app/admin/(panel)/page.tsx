import Link from "next/link";
import { getAdminRepo } from "@/lib/data";
import { requireAdmin } from "@/lib/auth";
import { StoreError } from "@/lib/data/types";
import { formatOrderNumber, formatPrice } from "@/lib/format";
import { FALTA_MIGRACION, METHOD_LABEL, alertasStock, diaAR, fechaLarga, mesDe, resumenCaja } from "@/lib/caja";
import { CAJA_METHODS, type CajaData } from "@/lib/types";
import { ToPack } from "@/components/admin/to-pack";
import { plazoDePago } from "@/lib/order-steps";
import { HORAS_PARA_PAGAR } from "@/config/pagos";

/**
 * Inicio de hoy: lo que pasó hoy y lo que hay que hacer, pensado para el celular.
 * Primero los botones de todos los días, después la plata de hoy, lo pendiente y el stock.
 */
/** Desde cuándo se suma la plata en caja (antes de esta fecha no hay movimientos). */
const DESDE_SIEMPRE = "2026-01-01";

export default async function AdminHome() {
  const admin = await requireAdmin();
  const repo = await getAdminRepo();
  const hoy = diaAR(new Date());
  const mes = mesDe(null);

  const cajaDe = async (from: string, to: string): Promise<CajaData | null> => {
    try {
      return await repo.caja(from, to);
    } catch (err) {
      if (err instanceof StoreError && err.message === FALTA_MIGRACION) return null;
      throw err;
    }
  };
  const [stats, settings, queue, products, cajaHoy, cajaMes, impagos, cajaTotal] = await Promise.all([
    repo.dashboard(),
    repo.getSettings(),
    repo.listFulfillmentQueue(),
    repo.listProducts(),
    cajaDe(hoy, hoy),
    cajaDe(mes.from, hoy),
    repo.listOrders({ status: "nuevo", payment_status: "pendiente" }),
    // Plata en caja: todo lo que entró menos gastos y pagos a proveedores, desde que usan el panel.
    cajaDe(DESDE_SIEMPRE, hoy),
  ]);
  // El pago por transferencia que vence primero (se cancela solo a las HORAS_PARA_PAGAR h).
  const plazos = impagos
    .filter((o) => o.payment_method === "transferencia")
    .map((o) => plazoDePago(o, HORAS_PARA_PAGAR))
    .filter((p) => p !== null)
    .sort((a, b) => a.minutos - b.minutos);
  const primero = plazos[0];

  const rHoy = cajaHoy ? resumenCaja(cajaHoy) : null;
  const rMes = cajaMes ? resumenCaja(cajaMes) : null;
  const rTotal = cajaTotal ? resumenCaja(cajaTotal) : null;
  const stock = alertasStock(products);
  const missingTransfer = !settings.transfer_cbu && !settings.transfer_alias;
  const ventasHoy = (cajaHoy?.ventas ?? []).filter((v) => v.status === "registrada");
  const medios = rTotal ? CAJA_METHODS.filter((m) => m === "efectivo" || m === "transferencia" || rTotal.entradas[m] || rTotal.gastos[m] || rTotal.compras[m]) : [];

  const acciones = [
    { href: "/admin/ventas-local", label: "Venta rápida", hint: "En persona, WhatsApp o Instagram", primary: true },
    { href: "/admin/productos/nuevo", label: "Nuevo producto", hint: "Con fotos desde el celular" },
    { href: "/admin/gastos", label: "Gasto", hint: "Bolsas, envíos, nafta…" },
    { href: "/admin/mis-compras", label: "Pedido a proveedor", hint: "Lo que hay que comprar" },
  ];
  const pendientes = [
    stats.orders_payment_pending > 0 && {
      href: "/admin/pedidos?vista=pago",
      text: `${stats.orders_payment_pending} pago${stats.orders_payment_pending === 1 ? "" : "s"} por transferencia para verificar`,
      sub: primero ? `${stats.orders_payment_pending === 1 ? "Se cancela" : "El primero se cancela"} a las ${primero.vence} (${primero.texto.toLowerCase()})` : undefined,
      urgente: primero?.urgente,
    },
    stats.orders_new > 0 && { href: "/admin/pedidos", text: `${stats.orders_new} pedido${stats.orders_new === 1 ? "" : "s"} web nuevo${stats.orders_new === 1 ? "" : "s"}` },
    missingTransfer && { href: "/admin/configuracion", text: "Faltan los datos de transferencia para los clientes" },
  ].filter(Boolean) as { href: string; text: string; sub?: string; urgente?: boolean }[];

  return (
    <div className="space-y-6">
      <header>
        <p className="text-sm text-carbon-500">{fechaLarga(hoy)}</p>
        <h1 className="font-display text-3xl font-semibold">Hola, {admin.display_name.split(" ")[0]}</h1>
      </header>

      <nav aria-label="Acciones rápidas" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {acciones.map((a) => (
          <Link
            key={a.href}
            href={a.href}
            className={`flex min-h-24 flex-col justify-between rounded-lg border p-4 transition ${a.primary ? "border-cuero-800 bg-cuero-800 text-crudo-100 hover:bg-cuero" : "border-carbon/10 bg-white hover:border-cuero/40"}`}
          >
            <span className="text-lg font-semibold">+ {a.label}</span>
            <span className={`text-xs ${a.primary ? "text-crudo-100/80" : "text-carbon-500"}`}>{a.hint}</span>
          </Link>
        ))}
      </nav>

      <section aria-labelledby="titulo-hoy" className="rounded-lg border border-carbon/10 bg-white p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="titulo-hoy" className="font-display text-2xl font-semibold">Hoy</h2>
          <Link href="/admin/caja" className="text-sm font-semibold text-cuero hover:underline">Ver caja →</Link>
        </div>
        {rHoy ? (
          <>
            <p className="mt-2 font-display text-4xl font-semibold tabular-nums">{formatPrice(rHoy.totalEntradas)}</p>
            <p className="text-sm text-carbon-500">
              {rHoy.local.count} venta{rHoy.local.count === 1 ? "" : "s"} en persona · {rHoy.web.count} pedido{rHoy.web.count === 1 ? "" : "s"} web pagado{rHoy.web.count === 1 ? "" : "s"}
              {rHoy.local.count > 0 && <> · ganancia en persona {formatPrice(rHoy.local.ganancia)}</>}
            </p>
            {ventasHoy.length > 0 && (
              <ul className="mt-4 divide-y divide-carbon/10 text-sm">
                {ventasHoy.slice(0, 5).map((v) => (
                  <li key={v.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3 py-2">
                    <span className="min-w-0">
                      <span className="line-clamp-2">{v.items.map((i) => `${i.qty} × ${i.product_name}`).join(", ")}</span>
                      {v.customer && <span className="block truncate text-xs text-carbon-500">{v.customer}</span>}
                    </span>
                    <span className="text-right tabular-nums">
                      <span className="block whitespace-nowrap font-semibold">{formatPrice(v.total)}</span>
                      <span className="block whitespace-nowrap text-xs text-carbon-500">{METHOD_LABEL[v.payment_method]}</span>
                    </span>
                  </li>
                ))}
                {ventasHoy.length > 5 && (
                  <li className="py-2"><Link href="/admin/ventas-local" className="text-cuero hover:underline">Ver las {ventasHoy.length} ventas de hoy</Link></li>
                )}
              </ul>
            )}
            {rMes && (
              <p className="mt-4 border-t border-carbon/10 pt-3 text-sm text-carbon-700">
                En {mes.label.toLowerCase()}: entraron <strong className="tabular-nums">{formatPrice(rMes.totalEntradas)}</strong>, gastos{" "}
                <strong className="tabular-nums">{formatPrice(rMes.totalGastos)}</strong>, proveedores{" "}
                <strong className="tabular-nums">{formatPrice(rMes.totalCompras)}</strong>, quedan <strong className="tabular-nums">{formatPrice(rMes.saldoTotal)}</strong>.
              </p>
            )}
          </>
        ) : (
          <p className="mt-2 text-sm text-carbon-500">{FALTA_MIGRACION}</p>
        )}
      </section>

      {rTotal && (
        <section aria-labelledby="titulo-plata" className="rounded-lg border border-carbon/10 bg-white p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="titulo-plata" className="font-display text-2xl font-semibold">Plata en caja</h2>
            <span className="font-display text-2xl font-semibold tabular-nums">{formatPrice(rTotal.saldoTotal)}</span>
          </div>
          <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {medios.map((m) => (
              <div key={m} className="rounded-md bg-crudo-100 p-3">
                <dt className="text-xs uppercase tracking-wide text-carbon-500">{METHOD_LABEL[m]}</dt>
                <dd className={`mt-1 text-xl font-semibold tabular-nums ${rTotal.saldo[m] < 0 ? "text-punzo" : ""}`}>{formatPrice(rTotal.saldo[m])}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 text-xs text-carbon-500">Lo que entró menos los gastos y los pagos a proveedores, desde que usan el panel.</p>
        </section>
      )}

      {pendientes.length > 0 && (
        <section aria-labelledby="titulo-pendiente" className="rounded-lg border-2 border-suela/50 bg-white p-5">
          <h2 id="titulo-pendiente" className="font-display text-2xl font-semibold">Para hacer</h2>
          <ul className="mt-3 space-y-2">
            {pendientes.map((p) => (
              <li key={p.href}>
                <Link href={p.href} className="flex min-h-11 items-center justify-between gap-3 rounded-md bg-suela/10 px-3 py-2 font-medium hover:bg-suela/20">
                  <span>
                    {p.text}
                    {p.sub && <span className={`block text-sm ${p.urgente ? "font-semibold text-punzo" : "font-normal text-carbon-700"}`}>{p.sub}</span>}
                  </span>
                  <span aria-hidden="true">→</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <ToPack queue={queue} />

      {(stock.sin.length > 0 || stock.bajo.length > 0) && (
        <section aria-labelledby="titulo-stock" className="rounded-lg border border-carbon/10 bg-white p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="titulo-stock" className="font-display text-2xl font-semibold">Stock</h2>
            <Link href="/admin/productos" className="text-sm font-semibold text-cuero hover:underline">Ver productos →</Link>
          </div>
          {stock.sin.length > 0 && (
            <StockList title={`Sin stock (${stock.sin.length})`} tone="text-punzo" items={stock.sin} />
          )}
          {stock.bajo.length > 0 && (
            <StockList title={`Quedan pocos (${stock.bajo.length})`} tone="text-carbon-700" items={stock.bajo} />
          )}
        </section>
      )}

      {stats.recent_orders.length > 0 && (
        <section aria-labelledby="titulo-web" className="rounded-lg border border-carbon/10 bg-white p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="titulo-web" className="font-display text-2xl font-semibold">Últimos pedidos web</h2>
            <Link href="/admin/pedidos" className="text-sm font-semibold text-cuero hover:underline">Ver todos →</Link>
          </div>
          <ul className="mt-3 divide-y divide-carbon/10 text-sm">
            {stats.recent_orders.slice(0, 5).map((o) => (
              <li key={o.id} className="flex items-baseline justify-between gap-3 py-2">
                <Link href={`/admin/pedidos/${o.id}`} className="min-w-0 truncate hover:text-cuero">
                  <span className="font-mono font-semibold text-cuero">{formatOrderNumber(o.number)}</span> {o.customer_name}
                </Link>
                <span className="shrink-0 tabular-nums">{formatPrice(o.total)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function StockList({ title, tone, items }: { title: string; tone: string; items: { productId: string; name: string; stock: number }[] }) {
  return (
    <div className="mt-3">
      <h3 className={`text-sm font-semibold ${tone}`}>{title}</h3>
      <ul className="mt-1 flex flex-wrap gap-2">
        {items.slice(0, 12).map((i) => (
          <li key={`${i.productId}-${i.name}`}>
            <Link href={`/admin/productos/${i.productId}`} className="inline-flex min-h-9 items-center rounded-full border border-carbon/15 px-3 text-sm hover:border-cuero/50">
              {i.name}
              {i.stock > 0 && <span className="ml-1.5 text-carbon-500">· {i.stock}</span>}
            </Link>
          </li>
        ))}
        {items.length > 12 && <li className="self-center text-sm text-carbon-500">y {items.length - 12} más</li>}
      </ul>
    </div>
  );
}
