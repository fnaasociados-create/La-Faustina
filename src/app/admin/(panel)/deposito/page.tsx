import Link from "next/link";
import { getAdminRepo } from "@/lib/data";
import { requireAdmin } from "@/lib/auth";
import { formatDateTime, formatOrderNumber, SHIPPING_LABEL } from "@/lib/format";
import { PageHeader } from "@/components/admin/page-header";
import { ToPack, destination } from "@/components/admin/to-pack";
import { Badge } from "@/components/ui/badges";
import { btn } from "@/components/ui/styles";

export const metadata = { title: "Depósito" };

export default async function DepositoPage() {
  await requireAdmin();
  const queue = await (await getAdminRepo()).listFulfillmentQueue();
  const toPrint = queue.filter((o) => !o.label_printed_at);
  const toPack = queue.filter((o) => !o.packed_at);
  const toDispatch = queue.filter((o) => o.packed_at);

  return (
    <>
      <PageHeader
        title="Depósito"
        description="Llegás, imprimís las etiquetas del Correo y las hojas de armado, armás escaneando y despachás."
        actions={
          <div className="flex flex-wrap gap-2">
            <Link href="/admin/deposito/armar" className={btn.primary}>Puesto de armado</Link>
            <Link href="/admin/deposito/codigos" className={btn.small}>Etiquetas de productos</Link>
          </div>
        }
      />

      <div className="mb-8"><ToPack queue={queue} showDepositLink={false} /></div>

      <div className="mb-8 grid gap-3 sm:grid-cols-3">
        {[
          ["1 · Imprimir", toPrint.length, "hojas de armado nuevas"],
          ["2 · Armar", toPack.length, "pedidos por armar"],
          ["3 · Despachar", toDispatch.length, "armados, por despachar"],
        ].map(([t, n, d]) => (
          <div key={t as string} className="rounded-lg border border-carbon/10 bg-white p-5">
            <p className="text-xs uppercase tracking-wide text-carbon-500">{t}</p>
            <p className={`mt-1 font-display text-4xl ${Number(n) > 0 ? "text-cuero" : ""}`}>{n}</p>
            <p className="text-sm text-carbon-500">{d}</p>
          </div>
        ))}
      </div>

      {toPrint.length > 0 && (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border-2 border-cuero/40 bg-white p-5">
          <p><strong>{toPrint.length}</strong> hoja{toPrint.length === 1 ? "" : "s"} de armado sin imprimir (lo que va en cada caja).</p>
          <Link href={`/admin/deposito/etiquetas?ids=${toPrint.map((o) => o.id).join(",")}`} className={btn.primary}>Imprimir hojas de armado</Link>
        </div>
      )}

      <div className="overflow-x-auto rounded-lg border border-carbon/10 bg-white">
        <table className="w-full min-w-[720px] text-sm">
          <thead className="bg-crudo-200/60 text-left text-xs uppercase tracking-wide text-carbon-500">
            <tr><th className="px-4 py-3">Pedido</th><th className="px-4 py-3">Pagado</th><th className="px-4 py-3">Cliente</th><th className="px-4 py-3">Entrega</th><th className="px-4 py-3">Etapa</th><th className="px-4 py-3" /></tr>
          </thead>
          <tbody className="divide-y divide-carbon/10">
            {queue.map((o) => (
              <tr key={o.id}>
                <td className="px-4 py-3 font-mono font-semibold"><Link href={`/admin/pedidos/${o.id}`} className="text-cuero hover:underline">{formatOrderNumber(o.number)}</Link></td>
                <td className="px-4 py-3 text-carbon-500">{formatDateTime(o.updated_at)}</td>
                <td className="px-4 py-3">{o.customer_name}</td>
                <td className="px-4 py-3"><span className="font-medium">{destination(o)}</span>{o.shipping_method !== "retiro" && <span className="block text-xs text-carbon-500">{SHIPPING_LABEL[o.shipping_method]}{o.shipping_method === "correo" ? (o.shipping_imported_at ? " · en MiCorreo" : " · cargar a mano") : ""}</span>}</td>
                <td className="px-4 py-3">
                  {o.packed_at ? <Badge tone="ok">Armado · falta despachar</Badge> : o.label_printed_at ? <Badge tone="warn">Hoja impresa · armar</Badge> : <Badge tone="dark">Imprimir hoja</Badge>}
                </td>
                <td className="px-4 py-3 text-right">
                  <Link href={`/admin/deposito/etiquetas?ids=${o.id}`} className="text-xs text-cuero hover:underline">{o.label_printed_at ? "Reimprimir" : "Imprimir"}</Link>
                </td>
              </tr>
            ))}
            {!queue.length && <tr><td colSpan={6} className="px-4 py-10 text-center text-carbon-500">No hay pedidos pagados pendientes. Cuando marques un pedido como pagado, aparece acá.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
