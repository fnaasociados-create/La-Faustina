import Link from "next/link";
import { getAdminRepo } from "@/lib/data";
import { requireAdmin } from "@/lib/auth";
import { OrdersTable } from "@/components/admin/orders-table";
import { PageHeader } from "@/components/admin/page-header";
import { ToPack } from "@/components/admin/to-pack";
import { btn } from "@/components/ui/styles";

export default async function AdminHome() {
  const admin = await requireAdmin();
  const repo = await getAdminRepo();
  const [stats, settings, queue] = await Promise.all([repo.dashboard(), repo.getSettings(), repo.listFulfillmentQueue()]);
  const cards = [
    { label: "Pedidos nuevos", value: stats.orders_new, href: "/admin/pedidos", alert: stats.orders_new > 0 },
    { label: "Pagos a verificar", value: stats.orders_payment_pending, href: "/admin/pedidos?vista=pago", alert: stats.orders_payment_pending > 0 },
    { label: "Sin stock", value: stats.variants_out_of_stock, href: "/admin/vitrina", alert: stats.variants_out_of_stock > 0 },
    { label: "Productos publicados", value: stats.products_active, href: "/admin/productos", alert: false },
  ];
  const missingTransfer = !settings.transfer_cbu && !settings.transfer_alias;

  return (
    <>
      <PageHeader title={`Hola, ${admin.display_name.split(" ")[0]}`} description="Resumen de la tienda." />
      {missingTransfer && (
        <div className="mb-6 rounded-lg border border-suela/40 bg-suela/10 p-4 text-sm">
          <strong>Falta cargar los datos de transferencia.</strong> Los clientes verán un aviso genérico hasta que los completes en{" "}
          <Link href="/admin/configuracion" className="font-semibold text-cuero underline">Configuración</Link>.
        </div>
      )}
      <div className="mb-6 flex flex-wrap gap-2">
        <Link href="/admin/ventas-local" className={btn.primary}>+ Venta rápida</Link>
        <Link href="/admin/caja" className={btn.secondary}>Ver caja</Link>
        <Link href="/admin/productos/nuevo" className={btn.secondary}>+ Nuevo producto</Link>
        <Link href="/admin/mis-compras" className={btn.secondary}>+ Pedido a proveedor</Link>
        <Link href="/admin/vitrina" className={btn.secondary}>Ver vitrina y ganancias</Link>
      </div>
      <div className="mb-8"><ToPack queue={queue} /></div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {cards.map((c) => (
          <Link key={c.label} href={c.href} className="rounded-lg border border-carbon/10 bg-white p-5 transition hover:border-cuero/40">
            <p className="text-xs uppercase tracking-wide text-carbon-500">{c.label}</p>
            <p className={`mt-2 font-display font-semibold text-4xl ${c.alert ? "text-cuero" : "text-carbon"}`}>{c.value}</p>
          </Link>
        ))}
      </div>
      <div className="mb-3 mt-10 flex items-center justify-between">
        <h2 className="font-display font-semibold text-2xl">Últimos pedidos</h2>
        <Link href="/admin/pedidos" className="text-sm font-semibold text-cuero hover:underline">Ver todos →</Link>
      </div>
      <OrdersTable orders={stats.recent_orders} />
    </>
  );
}
