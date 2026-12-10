import Link from "next/link";
import { getAdminRepo } from "@/lib/data";
import { requireAdmin } from "@/lib/auth";
import { formatDateTime, formatOrderNumber, formatPrice, SHIPPING_LABEL } from "@/lib/format";
import { PAYMENT_LABEL } from "@/lib/payments";
import { nextStep, STEP_LABEL, STEP_TONE, VIEWS } from "@/lib/order-steps";
import { PageHeader } from "@/components/admin/page-header";
import { btn, field } from "@/components/ui/styles";

export const metadata = { title: "Pedidos" };

export default async function PedidosPage({ searchParams }: PageProps<"/admin/pedidos">) {
  await requireAdmin();
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q : "";
  const view = VIEWS.find((v) => v.id === sp.vista) ?? VIEWS[0];
  const all = await (await getAdminRepo()).listOrders({ q });
  const withStep = all.map((o) => ({ o, step: nextStep(o) }));
  const count = (id: string) => withStep.filter((x) => VIEWS.find((v) => v.id === id)?.steps?.includes(x.step)).length;
  const rows = view.steps ? withStep.filter((x) => view.steps!.includes(x.step)) : withStep;

  return (
    <>
      <PageHeader title="Pedidos de clientes" description="Cada pedido te dice qué falta: verificar el pago, armarlo o despacharlo." />

      <div className="mb-4 flex flex-wrap gap-2">
        {VIEWS.map((v) => {
          const n = v.steps ? count(v.id) : all.length;
          const active = v.id === view.id;
          return (
            <Link
              key={v.id}
              href={`/admin/pedidos${v.id ? `?vista=${v.id}` : ""}${q ? `${v.id ? "&" : "?"}q=${encodeURIComponent(q)}` : ""}`}
              className={`rounded-full border px-3 py-1.5 text-sm transition ${active ? "border-cuero bg-cuero text-crudo" : "border-carbon/15 bg-white hover:border-cuero/50"}`}
            >
              {v.label} <span className={active ? "text-crudo/80" : "text-carbon-500"}>({n})</span>
            </Link>
          );
        })}
      </div>

      <form className="mb-4 flex gap-2">
        {view.id && <input type="hidden" name="vista" value={view.id} />}
        <input name="q" defaultValue={q} placeholder="Buscar por número, nombre, email o teléfono" aria-label="Buscar pedido" className={field} />
        <button className={btn.secondary}>Buscar</button>
      </form>

      {rows.length === 0 ? (
        <p className="rounded-lg border border-dashed border-carbon/20 bg-white p-8 text-center text-sm text-carbon-500">No hay pedidos acá. 🎉</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-carbon/10 bg-white">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="bg-crudo-200/60 text-left text-xs uppercase tracking-wide text-carbon-500">
              <tr>
                <th className="px-4 py-3">Pedido</th>
                <th className="px-4 py-3">Cliente</th>
                <th className="px-4 py-3">Pago y entrega</th>
                <th className="px-4 py-3 text-right">Total</th>
                <th className="px-4 py-3">Qué falta</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-carbon/10">
              {rows.map(({ o, step }) => (
                <tr key={o.id} className="hover:bg-crudo-100">
                  <td className="px-4 py-3">
                    <Link href={`/admin/pedidos/${o.id}`} className="font-mono font-semibold text-cuero hover:underline">{formatOrderNumber(o.number)}</Link>
                    <span className="block text-xs text-carbon-500">{formatDateTime(o.created_at)}</span>
                  </td>
                  <td className="px-4 py-3">
                    <span className="block font-medium">{o.customer_name}</span>
                    <span className="text-xs text-carbon-500">{o.customer_phone}</span>
                  </td>
                  <td className="px-4 py-3 text-carbon-700">
                    {PAYMENT_LABEL[o.payment_method]}
                    <span className="block text-xs text-carbon-500">{SHIPPING_LABEL[o.shipping_method]}{o.address_city ? ` · ${o.address_city}` : ""}</span>
                  </td>
                  <td className="px-4 py-3 text-right font-semibold tabular-nums">{formatPrice(o.total)}</td>
                  <td className="px-4 py-3">
                    <Link href={`/admin/pedidos/${o.id}`} className={`inline-block rounded px-2 py-1 text-xs font-bold ${STEP_TONE[step]}`}>{STEP_LABEL[step]} →</Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
