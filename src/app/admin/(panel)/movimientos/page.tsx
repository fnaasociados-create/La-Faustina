import Link from "next/link";
import { getAdminRepo } from "@/lib/data";
import { requireAdmin } from "@/lib/auth";
import { formatDateTime } from "@/lib/format";
import type { MovementKind } from "@/lib/types";
import { PageHeader } from "@/components/admin/page-header";
import { Badge } from "@/components/ui/badges";

export const metadata = { title: "Movimientos de stock" };

const KIND: Record<MovementKind, { label: string; tone: "neutral" | "ok" | "warn" | "danger" | "dark" }> = {
  venta: { label: "Venta", tone: "dark" },
  cancelacion: { label: "Cancelación", tone: "neutral" },
  compra: { label: "Compra recibida", tone: "ok" },
  ajuste: { label: "Ajuste", tone: "warn" },
  devolucion: { label: "Devolución", tone: "neutral" },
  defectuoso: { label: "Defectuoso", tone: "danger" },
  conteo: { label: "Inventario", tone: "warn" },
  inicial: { label: "Stock inicial", tone: "neutral" },
};

export default async function MovimientosPage({ searchParams }: PageProps<"/admin/movimientos">) {
  await requireAdmin();
  const sp = await searchParams;
  const variantId = typeof sp.variante === "string" ? sp.variante : undefined;
  const movements = await (await getAdminRepo()).listStockMovements({ variantId, limit: 300 });

  return (
    <>
      <PageHeader
        title="Movimientos de stock"
        description="Cada unidad que entra o sale queda registrada: ventas (web y en local), cancelaciones, compras recibidas y ajustes, con quién y cuándo."
        actions={variantId ? <Link href="/admin/movimientos" className="text-sm text-cuero hover:underline">Ver todos</Link> : undefined}
      />
      <div className="overflow-x-auto rounded-lg border border-carbon/10 bg-white">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="bg-crudo-200/60 text-left text-xs uppercase tracking-wide text-carbon-500">
            <tr>
              <th className="px-4 py-3">Fecha</th>
              <th className="px-4 py-3">Producto</th>
              <th className="px-4 py-3">Tipo</th>
              <th className="px-4 py-3 text-right">Cantidad</th>
              <th className="px-4 py-3 text-right">Stock después</th>
              <th className="px-4 py-3">Detalle</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-carbon/10">
            {movements.map((m) => (
              <tr key={m.id}>
                <td className="px-4 py-2.5 text-carbon-500">{formatDateTime(m.created_at)}</td>
                <td className="px-4 py-2.5">
                  <Link href={`/admin/movimientos?variante=${m.variant_id}`} className="hover:text-cuero">{m.product_name} · {m.variant_name}</Link>
                </td>
                <td className="px-4 py-2.5"><Badge tone={KIND[m.kind].tone}>{KIND[m.kind].label}</Badge></td>
                <td className={`px-4 py-2.5 text-right font-semibold tabular-nums ${m.qty > 0 ? "text-campo" : "text-punzo"}`}>{m.qty > 0 ? `+${m.qty}` : m.qty}</td>
                <td className="px-4 py-2.5 text-right tabular-nums">{m.stock_after}</td>
                <td className="px-4 py-2.5 text-xs text-carbon-500">
                  {[m.note, m.actor_email ?? (m.kind === "venta" && m.ref_type === "order" ? "cliente (web)" : null)].filter(Boolean).join(" · ")}
                  {m.ref_type === "order" && m.ref_id && <> · <Link href={`/admin/pedidos/${m.ref_id}`} className="text-cuero hover:underline">ver pedido</Link></>}
                  {m.ref_type === "purchase_order" && m.ref_id && <> · <Link href={`/admin/compras/${m.ref_id}`} className="text-cuero hover:underline">ver compra</Link></>}
                  {m.ref_type === "venta_local" && <> · <Link href="/admin/ventas-local" className="text-cuero hover:underline">ver ventas</Link></>}
                  {m.ref_type === "compra" && m.ref_id && <> · <Link href={`/admin/mis-compras/${m.ref_id}`} className="text-cuero hover:underline">ver compra</Link></>}
                </td>
              </tr>
            ))}
            {!movements.length && <tr><td colSpan={6} className="px-4 py-8 text-center text-carbon-500">Sin movimientos.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
