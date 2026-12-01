import { notFound } from "next/navigation";
import { getAdminRepo } from "@/lib/data";
import { requireAdmin } from "@/lib/auth";
import { site } from "@/config/site";
import { formatDate, formatPrice } from "@/lib/format";
import { formatPONumber } from "@/lib/purchasing";
import { PrintButton } from "@/components/admin/print-button";
import { btn } from "@/components/ui/styles";

export const metadata = { title: "Orden de compra para imprimir" };

export default async function ImprimirOC({ params }: PageProps<"/admin/compras/[id]/imprimir">) {
  await requireAdmin();
  const { id } = await params;
  const repo = await getAdminRepo();
  const [po, settings] = await Promise.all([repo.getPurchaseOrder(id), repo.getSettings()]);
  if (!po) notFound();
  return (
    <div className="mx-auto max-w-3xl bg-white p-8 text-carbon print:p-0">
      <div className="mb-6 flex justify-end print:hidden"><PrintButton className={btn.primary} /></div>
      <header className="flex items-start justify-between border-b border-carbon pb-4">
        <div>
          <p className="text-2xl font-semibold">{site.name}</p>
          <p className="text-sm">{[settings.business_legal_name, settings.business_cuit && `CUIT ${settings.business_cuit}`].filter(Boolean).join(" · ")}</p>
          <p className="text-sm">{[settings.contact_whatsapp, settings.contact_email].filter(Boolean).join(" · ")}</p>
        </div>
        <div className="text-right">
          <p className="text-sm uppercase tracking-wide">Orden de compra</p>
          <p className="font-mono text-2xl font-semibold">{formatPONumber(po.number)}</p>
          <p className="text-sm">{formatDate(po.created_at)}</p>
        </div>
      </header>
      <p className="mt-4 text-sm">Proveedor: <strong>{po.supplier_name}</strong>{po.expected_date && ` · Entrega estimada: ${formatDate(po.expected_date)}`}</p>
      <table className="mt-4 w-full text-sm">
        <thead className="border-b border-carbon text-left">
          <tr><th className="py-2">Producto</th><th className="py-2">Código</th><th className="py-2 text-right">Cant.</th><th className="py-2 text-right">Precio u.</th><th className="py-2 text-right">Subtotal</th></tr>
        </thead>
        <tbody className="divide-y divide-carbon/20">
          {po.items.map((i) => (
            <tr key={i.id}>
              <td className="py-2">{i.description || [i.product_name, i.variant_name].filter(Boolean).join(" · ")}</td>
              <td className="py-2 font-mono text-xs">{i.supplier_sku ?? ""}</td>
              <td className="py-2 text-right tabular-nums">{i.qty_ordered}</td>
              <td className="py-2 text-right tabular-nums">{formatPrice(i.unit_cost)}</td>
              <td className="py-2 text-right tabular-nums">{formatPrice(i.qty_ordered * i.unit_cost)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot className="border-t border-carbon">
          {po.shipping_cost !== null && <tr><td colSpan={4} className="py-1 text-right">Envío</td><td className="py-1 text-right tabular-nums">{formatPrice(po.shipping_cost)}</td></tr>}
          <tr className="font-semibold"><td colSpan={4} className="py-2 text-right">Total</td><td className="py-2 text-right tabular-nums">{formatPrice(po.total)}</td></tr>
        </tfoot>
      </table>
      {po.notes && <p className="mt-6 text-sm"><strong>Notas:</strong> {po.notes}</p>}
    </div>
  );
}
