import Link from "next/link";
import { getAdminRepo } from "@/lib/data";
import { requireAdmin } from "@/lib/auth";
import { formatDate, formatPrice } from "@/lib/format";
import { PageHeader } from "@/components/admin/page-header";
import { ActionForm, SubmitButton } from "@/components/admin/action-form";
import { createCompraAction } from "@/app/admin/actions";
import { field } from "@/components/ui/styles";
import { mesActual } from "@/lib/compras";

export const metadata = { title: "Compras" };

export default async function ComprasPage() {
  await requireAdmin();
  const compras = await (await getAdminRepo()).listCompras();

  return (
    <>
      <PageHeader title="Compras" description="Armá lo que quieren comprar: cuánto gastan, a quién le compran y cuánto ganarían. Después lo pueden repetir." />

      <section className="mb-8 rounded-lg border border-carbon/10 bg-white p-5">
        <h2 className="mb-3 font-semibold">Nuevo pedido de compra</h2>
        <ActionForm action={createCompraAction} className="flex flex-wrap items-end gap-2">
          <div className="min-w-64 flex-1">
            <label htmlFor="name" className="text-xs text-carbon-500">Nombre del pedido</label>
            <input id="name" name="name" required maxLength={120} defaultValue={`Pedido ${mesActual()}`} className={field} />
          </div>
          <SubmitButton>+ Crear</SubmitButton>
        </ActionForm>
      </section>

      {compras.length === 0 ? (
        <p className="text-carbon-500">Todavía no armaron ningún pedido de compra.</p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {compras.map((c) => (
            <Link key={c.id} href={`/admin/mis-compras/${c.id}`} className="rounded-lg border border-carbon/10 bg-white p-4 transition hover:shadow-md">
              <div className="mb-2 flex items-start justify-between gap-2">
                <h2 className="font-semibold leading-tight">{c.name}</h2>
                <span className={`shrink-0 rounded px-1.5 py-0.5 text-[11px] font-bold uppercase ${c.status === "recibido" ? "bg-campo/15 text-campo" : c.status === "comprado" ? "bg-amber-100 text-amber-800" : "bg-crudo-200 text-carbon-700"}`}>
                  {c.status === "recibido" ? "Llegó" : c.status === "comprado" ? "Esperando" : "Armando"}
                </span>
              </div>
              <p className="text-xs text-carbon-500">{formatDate(c.created_at)} · {c.items} producto{c.items === 1 ? "" : "s"} · {c.units} unidades</p>
              <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
                <div><dt className="text-xs text-carbon-500">Gastamos</dt><dd className="font-semibold tabular-nums">{formatPrice(c.total_cost)}</dd></div>
                <div><dt className="text-xs text-carbon-500">Ganaríamos</dt><dd className="font-semibold tabular-nums text-campo">{c.total_sale ? formatPrice(c.total_sale - c.total_cost) : "—"}</dd></div>
              </dl>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
