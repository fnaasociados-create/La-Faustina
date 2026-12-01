import Link from "next/link";
import { getAdminRepo } from "@/lib/data";
import { requireAdmin } from "@/lib/auth";
import { PO_STATUSES, type PurchaseOrderStatus } from "@/lib/types";
import { PO_STATUS_LABEL } from "@/lib/purchasing";
import { createPurchaseOrderAction } from "@/app/admin/actions";
import { PageHeader } from "@/components/admin/page-header";
import { POTable } from "@/components/admin/po-table";
import { ActionForm, SubmitButton } from "@/components/admin/action-form";
import { btn, field } from "@/components/ui/styles";

export const metadata = { title: "Compras" };

export default async function ComprasPage({ searchParams }: PageProps<"/admin/compras">) {
  await requireAdmin();
  const sp = await searchParams;
  const status = PO_STATUSES.includes(sp.estado as PurchaseOrderStatus) ? (sp.estado as PurchaseOrderStatus) : undefined;
  const repo = await getAdminRepo();
  const [orders, suppliers] = await Promise.all([repo.listPurchaseOrders({ status }), repo.listSuppliers()]);

  return (
    <>
      <PageHeader
        title="Compras a proveedores"
        description="Órdenes de compra: armado, envío al proveedor por WhatsApp, recepción de la mercadería (suma stock automáticamente)."
        actions={<Link href="/admin/comparar" className={btn.secondary}>Comparar precios</Link>}
      />
      <div className="mb-4 flex flex-wrap gap-2 text-sm">
        <Link href="/admin/compras" className={`rounded-full px-3 py-1 ${!status ? "bg-cuero text-crudo" : "bg-white"}`}>Todas</Link>
        {PO_STATUSES.map((s) => (
          <Link key={s} href={`/admin/compras?estado=${s}`} className={`rounded-full px-3 py-1 ${status === s ? "bg-cuero text-crudo" : "bg-white"}`}>{PO_STATUS_LABEL[s]}</Link>
        ))}
      </div>
      <POTable orders={orders} />

      <section className="mt-8 rounded-lg border border-cuero/30 bg-white p-5">
        <h2 className="text-xl font-semibold">Nueva orden de compra</h2>
        <p className="mb-3 mt-1 text-sm text-carbon-500">También podés armarla desde “Comparar precios” con el botón “+ Pedido” en cada oferta.</p>
        <ActionForm action={createPurchaseOrderAction} className="flex flex-wrap gap-2">
          <select name="supplier_id" required className={`${field} max-w-sm`} aria-label="Proveedor" defaultValue="">
            <option value="" disabled>Elegí un proveedor</option>
            {suppliers.filter((s) => s.active).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          <SubmitButton>Crear orden</SubmitButton>
        </ActionForm>
      </section>
    </>
  );
}
