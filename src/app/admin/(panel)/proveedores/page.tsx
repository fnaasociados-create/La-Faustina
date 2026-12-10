import Link from "next/link";
import { getAdminRepo } from "@/lib/data";
import { requireAdmin } from "@/lib/auth";
import { createSupplierAction } from "@/app/admin/actions";
import { PageHeader } from "@/components/admin/page-header";
import { ActionForm, SubmitButton } from "@/components/admin/action-form";
import { SupplierFields } from "@/components/admin/supplier-fields";
import { btn, field } from "@/components/ui/styles";

export const metadata = { title: "Proveedores" };

export default async function ProveedoresPage({ searchParams }: PageProps<"/admin/proveedores">) {
  await requireAdmin();
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q : "";
  const suppliers = await (await getAdminRepo()).listSuppliers(q);

  return (
    <>
      <PageHeader title="Proveedores" description="A quién le compramos. Tocá uno para ver y cargar lo que nos vende." />
      {sp.eliminado && <p className="mb-4 rounded-md bg-campo/10 px-3 py-2 text-sm text-campo">✓ Proveedor eliminado.</p>}

      <details className="mb-6 rounded-lg border border-cuero/30 bg-white p-5" open={!suppliers.length && !q}>
        <summary className="cursor-pointer font-semibold">+ Nuevo proveedor</summary>
        <ActionForm action={createSupplierAction} className="mt-4 space-y-4">
          <SupplierFields />
          <SubmitButton>Crear proveedor</SubmitButton>
        </ActionForm>
      </details>

      {(suppliers.length > 6 || q) && (
        <form className="mb-4 flex gap-2">
          <input name="q" defaultValue={q} placeholder="Buscar proveedor" aria-label="Buscar proveedor" className={field} />
          <button className={btn.secondary}>Buscar</button>
        </form>
      )}

      {suppliers.length === 0 ? (
        <p className="text-carbon-500">{q ? "No hay proveedores con ese nombre." : "Todavía no hay proveedores. Cargá el primero arriba."}</p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {suppliers.map((s) => {
            const wa = s.whatsapp.replace(/\D/g, "");
            return (
              <div key={s.id} className={`flex flex-col rounded-lg border bg-white p-4 ${s.active ? "border-carbon/10" : "border-dashed border-carbon/20 opacity-70"}`}>
                <Link href={`/admin/proveedores/${s.id}`} className="font-semibold text-carbon hover:text-cuero hover:underline">
                  {s.name}
                </Link>
                <p className="text-xs text-carbon-500">
                  {[s.city, s.province].filter(Boolean).join(", ") || "Sin localidad"}
                  {s.rating ? ` · ${"★".repeat(s.rating)}` : ""}
                  {!s.active && " · Inactivo"}
                </p>
                <p className="mt-2 text-sm">{s.offers_count ? `${s.offers_count} producto${s.offers_count === 1 ? "" : "s"}` : "Sin productos cargados"}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Link href={`/admin/proveedores/${s.id}`} className={btn.small}>Ver productos</Link>
                  {wa && <a href={`https://wa.me/${wa.startsWith("54") ? wa : `549${wa}`}`} target="_blank" rel="noopener" className={btn.small}>WhatsApp ↗</a>}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}
