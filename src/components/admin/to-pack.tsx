import Link from "next/link";
import { MICORREO_URL } from "@/config/site";
import { formatOrderNumber } from "@/lib/format";
import type { Order } from "@/lib/types";
import { btn } from "@/components/ui/styles";

/** "Destino" corto de un pedido: Rosario, Santa Fe · o Retiro en Brandsen. */
export function destination(o: Pick<Order, "shipping_method" | "address_city" | "address_province">) {
  if (o.shipping_method === "retiro") return "Retiro en Brandsen";
  return [o.address_city, o.address_province].filter(Boolean).join(", ") || "Envío";
}

/**
 * Bloque "Hay que armar N pedidos": la lista con el destino de cada uno y los dos botones
 * que se usan todos los días (etiquetas del Correo en MiCorreo y el depósito).
 */
export function ToPack({ queue, showDepositLink = true }: { queue: Order[]; showDepositLink?: boolean }) {
  const pending = queue.filter((o) => !o.packed_at);
  const correo = queue.filter((o) => o.shipping_method === "correo" && !o.tracking_number);
  const manual = correo.filter((o) => !o.shipping_imported_at);

  if (!queue.length) {
    return (
      <div className="rounded-lg border border-carbon/10 bg-white p-6">
        <p className="font-display text-2xl font-semibold">No hay pedidos para armar</p>
        <p className="mt-1 text-sm text-carbon-500">Cuando entre un pedido pagado, aparece acá.</p>
      </div>
    );
  }

  return (
    <section className="rounded-lg border-2 border-cuero/40 bg-white p-6" aria-labelledby="titulo-armar">
      <h2 id="titulo-armar" className="font-display text-3xl font-semibold">
        {pending.length
          ? `Hay que armar ${pending.length} pedido${pending.length === 1 ? "" : "s"}`
          : `${queue.length} pedido${queue.length === 1 ? "" : "s"} armado${queue.length === 1 ? "" : "s"}, por despachar`}
      </h2>

      <ul className="mt-4 divide-y divide-carbon/10">
        {queue.map((o) => (
          <li key={o.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3">
            <span className="flex min-w-0 items-baseline gap-3">
              <Link href={`/admin/pedidos/${o.id}`} className="font-mono text-sm font-semibold text-cuero hover:underline">{formatOrderNumber(o.number)}</Link>
              <span className="text-lg font-semibold">{destination(o)}</span>
            </span>
            <span className="text-sm text-carbon-500">
              {o.customer_name}
              {o.packed_at ? " · armado, falta despachar" : ""}
            </span>
          </li>
        ))}
      </ul>

      <div className="mt-5 flex flex-wrap gap-2">
        {correo.length > 0 && (
          <a href={MICORREO_URL} target="_blank" rel="noopener noreferrer" className={btn.primary}>
            Imprimir etiquetas del Correo ↗
          </a>
        )}
        {showDepositLink && <Link href="/admin/deposito" className={btn.small}>Ir al depósito</Link>}
      </div>
      {correo.length > 0 && (
        <p className="mt-3 text-sm text-carbon-500">
          En MiCorreo: Mis envíos → Pendientes → seleccioná todos → pagar → imprimir.
          {manual.length > 0 && (
            <> <strong className="text-cuero">{manual.length === 1 ? "1 envío no se cargó solo" : `${manual.length} envíos no se cargaron solos`}</strong> ({manual.map((o) => formatOrderNumber(o.number)).join(", ")}): cargalo{manual.length === 1 ? "" : "s"} a mano en MiCorreo con los datos del pedido.</>
          )}
        </p>
      )}
    </section>
  );
}
