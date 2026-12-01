import Link from "next/link";
import { getAdminRepo } from "@/lib/data";
import { requireAdmin } from "@/lib/auth";
import { ORDER_STATUSES, PAYMENT_STATUSES, type OrderStatus, type PaymentStatus } from "@/lib/types";
import { ORDER_STATUS_LABEL, PAYMENT_STATUS_LABEL } from "@/lib/format";
import { OrdersTable } from "@/components/admin/orders-table";
import { PageHeader } from "@/components/admin/page-header";
import { field } from "@/components/ui/styles";

export const metadata = { title: "Pedidos" };

export default async function PedidosPage({ searchParams }: PageProps<"/admin/pedidos">) {
  await requireAdmin();
  const sp = await searchParams;
  const status = ORDER_STATUSES.includes(sp.estado as OrderStatus) ? (sp.estado as OrderStatus) : undefined;
  const payment = PAYMENT_STATUSES.includes(sp.pago as PaymentStatus) ? (sp.pago as PaymentStatus) : undefined;
  const q = typeof sp.q === "string" ? sp.q : "";
  const orders = await (await getAdminRepo()).listOrders({ status, payment_status: payment, q });

  return (
    <>
      <PageHeader title="Pedidos" description="Gestioná estados, pagos y notas internas." />
      <form className="mb-5 grid gap-3 rounded-lg border border-carbon/10 bg-white p-4 sm:grid-cols-[1fr_auto_auto_auto]">
        <input name="q" defaultValue={q} placeholder="Buscar por número, nombre, email o teléfono" className={field} />
        <select name="estado" defaultValue={status ?? ""} className={field}>
          <option value="">Todos los estados</option>
          {ORDER_STATUSES.map((s) => <option key={s} value={s}>{ORDER_STATUS_LABEL[s]}</option>)}
        </select>
        <select name="pago" defaultValue={payment ?? ""} className={field}>
          <option value="">Todos los pagos</option>
          {PAYMENT_STATUSES.map((s) => <option key={s} value={s}>{PAYMENT_STATUS_LABEL[s]}</option>)}
        </select>
        <div className="flex gap-2">
          <button className="rounded-md bg-cuero px-4 text-sm font-semibold text-crudo">Filtrar</button>
          {(q || status || payment) && <Link href="/admin/pedidos" className="self-center text-sm text-cuero">Limpiar</Link>}
        </div>
      </form>
      <OrdersTable orders={orders} />
    </>
  );
}
