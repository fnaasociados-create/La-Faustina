import Link from "next/link";
import { getAdminRepo } from "@/lib/data";
import { requireAdmin } from "@/lib/auth";
import { QUALITY_LABEL } from "@/lib/suppliers";
import { createSupplierAction } from "@/app/admin/actions";
import { PageHeader } from "@/components/admin/page-header";
import { ActionForm, SubmitButton } from "@/components/admin/action-form";
import { SupplierFields } from "@/components/admin/supplier-fields";
import { Badge } from "@/components/ui/badges";
import { btn, field } from "@/components/ui/styles";

export const metadata = { title: "Proveedores" };

export default async function ProveedoresPage({ searchParams }: PageProps<"/admin/proveedores">) {
  await requireAdmin();
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q : "";
  const suppliers = await (await getAdminRepo()).listSuppliers(q);

  return (
    <>
      <PageHeader
        title="Proveedores"
        description="Quién nos vende qué, a qué costo y con qué calidad. Esta información es privada."
        actions={<Link href="/admin/comparar" className={btn.secondary}>Comparar precios</Link>}
      />
      {sp.eliminado && <p className="mb-4 rounded-md bg-campo/10 px-3 py-2 text-sm text-campo">✓ Proveedor eliminado.</p>}
      <form className="mb-4 flex gap-2">
        <input name="q" defaultValue={q} placeholder="Buscar por nombre" className={field} />
        <button className="rounded-md bg-cuero px-4 text-sm font-semibold text-crudo">Buscar</button>
      </form>

      <div className="overflow-x-auto rounded-lg border border-carbon/10 bg-white">
        <table className="w-full min-w-[720px] text-sm">
          <thead className="bg-crudo-200/60 text-left text-xs uppercase tracking-wide text-carbon-500">
            <tr>
              <th className="px-4 py-3">Proveedor</th>
              <th className="px-4 py-3">Ubicación</th>
              <th className="px-4 py-3">Contacto</th>
              <th className="px-4 py-3 text-right">Productos</th>
              <th className="px-4 py-3">Calificación</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-carbon/10">
            {suppliers.map((s) => (
              <tr key={s.id} className={`hover:bg-crudo-100 ${s.active ? "" : "text-carbon-500"}`}>
                <td className="px-4 py-3">
                  <Link href={`/admin/proveedores/${s.id}`} className="font-medium text-cuero hover:underline">{s.name}</Link>
                  {!s.active && <span className="ml-2"><Badge>Inactivo</Badge></span>}
                  {s.payment_terms && <span className="block text-xs text-carbon-500">{s.payment_terms}</span>}
                </td>
                <td className="px-4 py-3">{[s.city, s.province].filter(Boolean).join(", ") || "—"}</td>
                <td className="px-4 py-3">
                  {s.contact_name && <span className="block">{s.contact_name}</span>}
                  <span className="text-xs text-carbon-500">{[s.whatsapp, s.email].filter(Boolean).join(" · ") || "—"}</span>
                </td>
                <td className="px-4 py-3 text-right tabular-nums">{s.offers_count}</td>
                <td className="px-4 py-3">{s.rating ? `${s.rating} · ${QUALITY_LABEL[s.rating]}` : "—"}</td>
              </tr>
            ))}
            {!suppliers.length && (
              <tr><td colSpan={5} className="px-4 py-8 text-center text-carbon-500">Todavía no hay proveedores. Cargá el primero abajo.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      <section className="mt-8 rounded-lg border border-cuero/30 bg-white p-5">
        <h2 className="mb-4 text-xl font-semibold">Nuevo proveedor</h2>
        <ActionForm action={createSupplierAction} className="space-y-4">
          <SupplierFields />
          <SubmitButton>Crear proveedor</SubmitButton>
        </ActionForm>
      </section>
    </>
  );
}
