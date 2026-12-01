import Link from "next/link";
import type { PurchaseOrderSummary } from "@/lib/types";
import { formatDateTime, formatPrice } from "@/lib/format";
import { formatPONumber } from "@/lib/purchasing";
import { POBadge } from "./po-badge";

export function POTable({ orders, showSupplier = true }: { orders: PurchaseOrderSummary[]; showSupplier?: boolean }) {
  if (!orders.length) return <p className="rounded-lg border border-dashed border-carbon/20 bg-white p-6 text-center text-sm text-carbon-500">Todavía no hay órdenes de compra.</p>;
  return (
    <div className="overflow-x-auto rounded-lg border border-carbon/10 bg-white">
      <table className="w-full min-w-[640px] text-sm">
        <thead className="bg-crudo-200/60 text-left text-xs uppercase tracking-wide text-carbon-500">
          <tr>
            <th className="px-4 py-3">Orden</th>
            {showSupplier && <th className="px-4 py-3">Proveedor</th>}
            <th className="px-4 py-3">Fecha</th>
            <th className="px-4 py-3 text-right">Unidades</th>
            <th className="px-4 py-3 text-right">Total</th>
            <th className="px-4 py-3">Estado</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-carbon/10">
          {orders.map((o) => (
            <tr key={o.id} className="hover:bg-crudo-100">
              <td className="px-4 py-3 font-mono font-semibold"><Link href={`/admin/compras/${o.id}`} className="text-cuero hover:underline">{formatPONumber(o.number)}</Link></td>
              {showSupplier && <td className="px-4 py-3">{o.supplier_name}</td>}
              <td className="px-4 py-3 text-carbon-500">{formatDateTime(o.created_at)}</td>
              <td className="px-4 py-3 text-right tabular-nums">{o.units}</td>
              <td className="px-4 py-3 text-right font-semibold tabular-nums">{formatPrice(o.total)}</td>
              <td className="px-4 py-3"><POBadge status={o.status} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
