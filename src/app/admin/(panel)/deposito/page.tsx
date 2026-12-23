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
        description="Pedidos pagados para armar y despachar. Se arman tildando cada producto desde el pedido, o con escáner."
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

      <ul className="space-y-2">
        {queue.map((o) => (
          <li key={o.id} className="rounded-lg border border-carbon/10 bg-white p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <Link href={`/admin/pedidos/${o.id}`} className="font-mono font-semibold text-cuero hover:underline">{formatOrderNumber(o.number)}</Link>
              <span className="text-xs text-carbon-500">Pagado {formatDateTime(o.updated_at)}</span>
            </div>
            <p className="mt-1 font-medium">{o.customer_name}</p>
            <p className="text-sm text-carbon-700">
              {destination(o)}
              {o.shipping_method !== "retiro" && (
                <span className="text-carbon-500"> · {SHIPPING_LABEL[o.shipping_method]}{o.shipping_method === "correo" ? (o.shipping_imported_at ? " · en MiCorreo" : " · cargar a mano") : ""}</span>
              )}
            </p>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
              {o.packed_at ? <Badge tone="ok">Armado · falta despachar</Badge> : <Badge tone="dark">Falta armar</Badge>}
              <span className="flex gap-3 text-sm">
                <Link href={`/admin/deposito/etiquetas?ids=${o.id}`} className="text-cuero hover:underline">{o.label_printed_at ? "Reimprimir hoja" : "Imprimir hoja"}</Link>
                <Link href={`/admin/pedidos/${o.id}`} className="font-semibold text-cuero hover:underline">{o.packed_at ? "Despachar" : "Armar"}</Link>
              </span>
            </div>
          </li>
        ))}
        {!queue.length && <li className="rounded-lg border border-dashed border-carbon/20 bg-white p-8 text-center text-sm text-carbon-500">No hay pedidos pagados pendientes.</li>}
      </ul>
    </>
  );
}
