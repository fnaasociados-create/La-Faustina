import Link from "next/link";
import { getAdminRepo } from "@/lib/data";
import { requireAdmin } from "@/lib/auth";
import { formatPrice } from "@/lib/format";
import { fechaCorta } from "@/lib/compras";
import { PageHeader } from "@/components/admin/page-header";
import { ActionForm, SubmitButton } from "@/components/admin/action-form";
import { CompraSupplierFields } from "@/components/admin/compra-supplier-fields";
import { createCompraAction } from "@/app/admin/actions";
import { field } from "@/components/ui/styles";
import type { CompraSummary } from "@/lib/types";

export const metadata = { title: "Compras" };

const STATUS = {
  armando: { label: "Armando", tone: "bg-crudo-200 text-carbon-700" },
  comprado: { label: "Pedido hecho", tone: "bg-amber-100 text-amber-900" },
  recibido: { label: "Llegó", tone: "bg-campo/15 text-campo" },
} as const;

export default async function ComprasPage() {
  await requireAdmin();
  const repo = await getAdminRepo();
  const [compras, suppliers] = await Promise.all([repo.listCompras(), repo.listSuppliers().catch(() => [])]);
  const known = suppliers.filter((s) => s.active).map((s) => ({ name: s.name, phone: s.whatsapp }));
  const abiertas = compras.filter((c) => c.status !== "recibido");
  const cerradas = compras.filter((c) => c.status === "recibido");

  return (
    <>
      <PageHeader title="Pedidos a proveedores" description="Cada pedido es a un proveedor: qué pedimos, cuánto sale con envío y extras, qué pagamos y cuándo llega." />

      <section className="mb-8 rounded-lg border border-cuero/30 bg-white p-5">
        <h2 className="mb-3 font-semibold">Nuevo pedido</h2>
        <ActionForm action={createCompraAction} className="space-y-3">
          <div className="grid gap-2 sm:grid-cols-2">
            <CompraSupplierFields idPrefix="nc" known={known} />
          </div>
          <div className="max-w-md">
            <label htmlFor="nc-name" className="text-xs text-carbon-500">Nombre del pedido (opcional)</label>
            <input id="nc-name" name="name" maxLength={120} placeholder="Se completa solo: Proveedor – mes" className={field} />
          </div>
          <SubmitButton>+ Crear pedido</SubmitButton>
        </ActionForm>
      </section>

      {compras.length === 0 && <p className="text-carbon-500">Todavía no armaron ningún pedido.</p>}
      {abiertas.length > 0 && <Grid title="En curso" compras={abiertas} />}
      {cerradas.length > 0 && <Grid title="Ya llegaron" compras={cerradas} />}
    </>
  );
}

function Grid({ title, compras }: { title: string; compras: CompraSummary[] }) {
  return (
    <section className="mb-8">
      <h2 className="mb-3 font-display text-xl font-semibold">{title}</h2>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {compras.map((c) => {
          const st = STATUS[c.status];
          const pending = Math.max(0, c.total_cost - c.paid);
          return (
            <Link key={c.id} href={`/admin/mis-compras/${c.id}`} className="rounded-lg border border-carbon/10 bg-white p-4 transition hover:shadow-md">
              <div className="mb-1 flex items-start justify-between gap-2">
                <h3 className="font-semibold leading-tight">{c.name}</h3>
                <span className={`shrink-0 rounded px-1.5 py-0.5 text-[11px] font-bold uppercase ${st.tone}`}>{st.label}</span>
              </div>
              <p className="text-xs text-carbon-500">
                {c.supplier_name || "Varios proveedores"} · {c.items} producto{c.items === 1 ? "" : "s"} · {c.units} u.
              </p>
              {c.status !== "recibido" && c.expected_at && (
                <p className="mt-1 text-xs text-carbon-700">{c.delivery_method === "retiro" ? "Retirar" : "Llega"} el {fechaCorta(c.expected_at)}</p>
              )}
              <dl className="mt-3 grid grid-cols-3 gap-2 text-sm">
                <div><dt className="text-xs text-carbon-500">Total</dt><dd className="font-semibold tabular-nums">{formatPrice(c.total_cost)}</dd></div>
                <div><dt className="text-xs text-carbon-500">Pagado</dt><dd className="tabular-nums">{formatPrice(c.paid)}</dd></div>
                <div>
                  <dt className="text-xs text-carbon-500">Falta pagar</dt>
                  <dd className={`font-semibold tabular-nums ${pending > 0 ? "text-punzo" : "text-campo"}`}>{pending > 0 ? formatPrice(pending) : "✓ Nada"}</dd>
                </div>
              </dl>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
