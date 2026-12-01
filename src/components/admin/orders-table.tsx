import Link from "next/link";
import type { Order } from "@/lib/types";
import { formatDateTime, formatOrderNumber, formatPrice, SHIPPING_LABEL } from "@/lib/format";
import { PaymentBadge, StatusBadge } from "./order-badges";

export function OrdersTable({ orders }: { orders: Order[] }) {
  if (!orders.length) return <p className="rounded-lg border border-dashed border-carbon/20 bg-white p-8 text-center text-sm text-carbon-500">No hay pedidos para mostrar.</p>;
  return (
    <div className="overflow-x-auto rounded-lg border border-carbon/10 bg-white">
      <table className="w-full min-w-[720px] text-sm">
        <thead className="bg-crudo-200/60 text-left text-xs uppercase tracking-wide text-carbon-500">
          <tr>
            <th className="px-4 py-3">Pedido</th>
            <th className="px-4 py-3">Fecha</th>
            <th className="px-4 py-3">Cliente</th>
            <th className="px-4 py-3">Entrega</th>
            <th className="px-4 py-3 text-right">Total</th>
            <th className="px-4 py-3">Estado</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-carbon/10">
          {orders.map((o) => (
            <tr key={o.id} className="hover:bg-crudo-100">
              <td className="px-4 py-3 font-mono font-semibold">
                <Link href={`/admin/pedidos/${o.id}`} className="text-cuero hover:underline">{formatOrderNumber(o.number)}</Link>
              </td>
              <td className="px-4 py-3 text-carbon-500">{formatDateTime(o.created_at)}</td>
              <td className="px-4 py-3">
                <span className="block font-medium">{o.customer_name}</span>
                <span className="text-xs text-carbon-500">{o.customer_email}</span>
              </td>
              <td className="px-4 py-3 text-carbon-700">{SHIPPING_LABEL[o.shipping_method]}</td>
              <td className="px-4 py-3 text-right font-semibold tabular-nums">{formatPrice(o.total)}</td>
              <td className="space-x-1 space-y-1 px-4 py-3"><StatusBadge status={o.status} /> <PaymentBadge status={o.payment_status} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
