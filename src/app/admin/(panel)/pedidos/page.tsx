import Link from "next/link";
import { getAdminRepo } from "@/lib/data";
import { requireAdmin } from "@/lib/auth";
import { formatDateTime, formatOrderNumber, formatPrice, SHIPPING_LABEL } from "@/lib/format";
import { PAYMENT_LABEL } from "@/lib/payments";
import { nextStep, plazoDePago, STEP_LABEL, STEP_TONE, VIEWS } from "@/lib/order-steps";
import { HORAS_PARA_PAGAR } from "@/config/pagos";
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
      <PageHeader title="Pedidos de clientes" description="Cada pedido dice qué falta." />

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
        <p className="rounded-lg border border-dashed border-carbon/20 bg-white p-8 text-center text-sm text-carbon-500">No hay pedidos acá.</p>
      ) : (
        <ul className="space-y-2">
          {rows.map(({ o, step }) => {
            const plazo = plazoDePago(o, HORAS_PARA_PAGAR);
            return (
              <li key={o.id}>
                <Link href={`/admin/pedidos/${o.id}`} className="block rounded-lg border border-carbon/10 bg-white p-4 transition hover:border-cuero/40">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                    <span className="text-sm text-carbon-500">
                      <span className="font-mono font-semibold text-cuero">{formatOrderNumber(o.number)}</span> · {formatDateTime(o.created_at)}
                    </span>
                    <span className="font-semibold tabular-nums">{formatPrice(o.total)}</span>
                  </div>
                  <p className="mt-1 font-medium">{o.customer_name}</p>
                  <p className="mt-0.5 text-sm text-carbon-700">
                    {PAYMENT_LABEL[o.payment_method]} · {SHIPPING_LABEL[o.shipping_method]}{o.address_city ? ` · ${o.address_city}` : ""}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                    <span className={`rounded px-2 py-0.5 font-semibold ${STEP_TONE[step]}`}>{STEP_LABEL[step]}</span>
                    {plazo && (
                      <span className={plazo.urgente ? "font-semibold text-punzo" : "text-carbon-500"}>
                        {plazo.texto} · se cancela a las {plazo.vence}
                      </span>
                    )}
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
