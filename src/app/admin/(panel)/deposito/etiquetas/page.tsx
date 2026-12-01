import Link from "next/link";
import { getAdminRepo } from "@/lib/data";
import { requireAdmin } from "@/lib/auth";
import { OrderLabel } from "@/components/admin/order-label";
import { PrintLabelsButton } from "@/components/admin/print-labels";
import type { OrderDetail } from "@/lib/types";

export const metadata = { title: "Etiquetas para imprimir" };

export default async function EtiquetasPage({ searchParams }: PageProps<"/admin/deposito/etiquetas">) {
  await requireAdmin();
  const sp = await searchParams;
  const ids = (typeof sp.ids === "string" ? sp.ids : "").split(",").filter(Boolean).slice(0, 100);
  const repo = await getAdminRepo();
  const [orders, settings] = await Promise.all([Promise.all(ids.map((id) => repo.getOrder(id))), repo.getSettings()]);
  const list = orders.filter((o): o is OrderDetail => o !== null);

  return (
    <div className="print-area">
      <style>{`
        @page { size: 100mm 150mm; margin: 0; }
        .label-page { width: 100mm; height: 150mm; box-sizing: border-box; overflow: hidden; }
        @media screen { .label-page { margin: 0 auto 6mm; box-shadow: 0 1px 8px rgba(0,0,0,.15); } }
        @media print {
          body * { visibility: hidden; }
          .print-area, .print-area * { visibility: visible; }
          .print-area { position: absolute; inset: 0; }
          .no-print { display: none !important; }
          .label-page { break-after: page; }
        }
      `}</style>
      <div className="no-print mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href="/admin/deposito" className="text-sm text-cuero hover:underline">← Depósito</Link>
          <h1 className="mt-1 text-2xl font-semibold">{list.length} etiqueta{list.length === 1 ? "" : "s"} de 10×15 cm</h1>
          <p className="text-sm text-carbon-500">En el diálogo de impresión elegí la impresora de etiquetas, tamaño 100×150 mm y escala 100 %.</p>
        </div>
        {list.length > 0 && <PrintLabelsButton ids={list.map((o) => o.id)} />}
      </div>
      {list.map((o) => <OrderLabel key={o.id} order={o} settings={settings} />)}
      {!list.length && <p className="no-print text-carbon-500">No hay etiquetas para imprimir.</p>}
    </div>
  );
}
