import Link from "next/link";
import { PAYMENT_LABEL } from "@/lib/payments";
import { notFound } from "next/navigation";
import { getAdminRepo } from "@/lib/data";
import { requireAdmin } from "@/lib/auth";
import { ORDER_STATUSES, PAYMENT_STATUSES } from "@/lib/types";
import {
  formatDateTime, formatOrderNumber, formatPrice,
  ORDER_STATUS_LABEL, PAYMENT_STATUS_LABEL, SHIPPING_LABEL,
} from "@/lib/format";
import { dispatchOrderAction, orderNoteAction, orderStatusAction, paymentStatusAction } from "@/app/admin/actions";
import { ActionForm, SubmitButton } from "@/components/admin/action-form";
import { PaymentBadge, StatusBadge } from "@/components/admin/order-badges";
import { field, label } from "@/components/ui/styles";

export const metadata = { title: "Pedido" };

const EVENT_LABEL = { creado: "Pedido creado", estado: "Cambio de estado", pago: "Cambio de pago", nota: "Nota interna" } as const;

export default async function PedidoAdminPage({ params }: PageProps<"/admin/pedidos/[id]">) {
  await requireAdmin();
  const { id } = await params;
  const order = await (await getAdminRepo()).getOrder(id);
  if (!order) notFound();
  const cancelled = order.status === "cancelado";
  const wa = order.customer_phone.replace(/\D/g, "");

  return (
    <>
      <Link href="/admin/pedidos" className="text-sm text-cuero hover:underline">← Pedidos</Link>
      <div className="mb-6 mt-2 flex flex-wrap items-center gap-3 border-b border-carbon/10 pb-4">
        <h1 className="font-mono text-3xl font-semibold">{formatOrderNumber(order.number)}</h1>
        <StatusBadge status={order.status} />
        <PaymentBadge status={order.payment_status} />
        <span className="ml-auto text-sm text-carbon-500">{formatDateTime(order.created_at)}</span>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          <section className="rounded-lg border border-carbon/10 bg-white p-5">
            <h2 className="mb-3 font-display font-semibold text-xl">Productos</h2>
            <table className="w-full text-sm">
              <tbody className="divide-y divide-carbon/10">
                {order.items.map((i) => (
                  <tr key={i.id}>
                    <td className="py-2">
                      {i.product_name} <span className="text-carbon-500">· {i.variant_name}</span>
                      {i.sku && <span className="block font-mono text-xs text-carbon-500">{i.sku}</span>}
                    </td>
                    <td className="py-2 text-right tabular-nums text-carbon-500">{i.quantity} × {formatPrice(i.unit_price)}</td>
                    <td className="py-2 text-right font-semibold tabular-nums">{formatPrice(i.line_total)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="border-t-2 border-carbon/10">
                <tr><td className="pt-3" colSpan={2}>Envío</td><td className="pt-3 text-right">{order.shipping_cost === null ? "A coordinar" : order.shipping_cost === 0 && order.shipping_method === "correo" ? "Gratis" : formatPrice(order.shipping_cost)}</td></tr>
                <tr className="text-base font-semibold"><td colSpan={2}>Total</td><td className="text-right tabular-nums">{formatPrice(order.total)}</td></tr>
              </tfoot>
            </table>
          </section>

          <section className="grid gap-6 rounded-lg border border-carbon/10 bg-white p-5 sm:grid-cols-2">
            <div>
              <h2 className="mb-2 font-display font-semibold text-xl">Cliente</h2>
              <p className="font-medium">{order.customer_name}</p>
              <p className="text-sm"><a href={`mailto:${order.customer_email}`} className="text-cuero hover:underline">{order.customer_email}</a></p>
              <p className="text-sm">
                {order.customer_phone}{" "}
                {wa && <a href={`https://wa.me/${wa.startsWith("54") ? wa : `54${wa}`}`} target="_blank" rel="noreferrer" className="text-cuero hover:underline">(WhatsApp)</a>}
              </p>
              {order.customer_dni && <p className="text-sm text-carbon-500">DNI/CUIT: {order.customer_dni}</p>}
            </div>
            <div>
              <h2 className="mb-2 font-display font-semibold text-xl">Entrega</h2>
              <p className="font-medium">{SHIPPING_LABEL[order.shipping_method]}</p>
              {order.shipping_service && <p className="text-sm text-carbon-500">{order.shipping_service}</p>}
              {order.shipping_method === "correo" && (
                <p className="text-sm text-carbon-500">MiCorreo: {order.shipping_imported_at ? `cargado ${formatDateTime(order.shipping_imported_at)}` : "sin cargar"}</p>
              )}
              {order.shipping_method !== "retiro" && (
                <address className="text-sm not-italic text-carbon-700">
                  {order.address_street} {order.address_number}{order.address_apartment ? `, ${order.address_apartment}` : ""}<br />
                  {order.address_city} ({order.address_postal_code})<br />
                  {order.address_province}
                </address>
              )}
            </div>
            {order.notes && (
              <div className="sm:col-span-2">
                <h3 className="text-sm font-semibold">Comentarios del cliente</h3>
                <p className="whitespace-pre-line text-sm text-carbon-700">{order.notes}</p>
              </div>
            )}
          </section>

          <section className="rounded-lg border border-carbon/10 bg-white p-5">
            <h2 className="mb-3 font-display font-semibold text-xl">Historial</h2>
            <ol className="space-y-3 border-l-2 border-crudo-300 pl-4 text-sm">
              {order.events.map((e) => (
                <li key={e.id}>
                  <p>
                    <strong>{EVENT_LABEL[e.type]}</strong>
                    {e.type === "estado" && e.to_value && <> → {ORDER_STATUS_LABEL[e.to_value as keyof typeof ORDER_STATUS_LABEL] ?? e.to_value}</>}
                    {e.type === "pago" && e.to_value && <> → {PAYMENT_STATUS_LABEL[e.to_value as keyof typeof PAYMENT_STATUS_LABEL] ?? e.to_value}</>}
                  </p>
                  {e.note && <p className="whitespace-pre-line text-carbon-700">“{e.note}”</p>}
                  <p className="text-xs text-carbon-500">{formatDateTime(e.created_at)} · {e.actor_email ?? (e.type === "creado" ? "cliente (web)" : "sistema")}</p>
                </li>
              ))}
            </ol>
            <ActionForm action={orderNoteAction.bind(null, order.id)} resetOnSuccess className="mt-5 space-y-2">
              <label htmlFor="note-internal" className={label}>Agregar nota interna</label>
              <textarea id="note-internal" name="note" rows={2} className={field} placeholder="Ej.: cliente pidió envío por la tarde" />
              <SubmitButton variant="secondary">Agregar nota</SubmitButton>
            </ActionForm>
          </section>
        </div>

        <aside className="space-y-6">
          <section className="rounded-lg border border-carbon/10 bg-white p-5">
            <h2 className="mb-3 font-display font-semibold text-xl">Pago</h2>
            <p className="mb-3 text-sm text-carbon-500">
              Medio: {PAYMENT_LABEL[order.payment_method]}
              {order.mp_payment_id && <> · operación {order.mp_payment_id}</>}
              {order.payment_method === "mercadopago" && order.payment_status !== "pagado" && <> · se marca como pagado solo cuando Mercado Pago lo aprueba.</>}
            </p>
            <ActionForm action={paymentStatusAction.bind(null, order.id)} resetOnSuccess className="space-y-3">
              <select name="payment_status" defaultValue={order.payment_status} className={field} aria-label="Estado de pago">
                {PAYMENT_STATUSES.map((s) => <option key={s} value={s}>{PAYMENT_STATUS_LABEL[s]}</option>)}
              </select>
              <label className="flex gap-2 rounded-md bg-suela/10 p-3 text-xs text-cuero-800">
                <input type="checkbox" name="confirm_paid" className="mt-0.5 accent-cuero" />
                Si marco “Pagado”, confirmo que verifiqué la acreditación en la cuenta bancaria.
              </label>
              <input name="note" placeholder="Nota (opcional, ej.: n° de operación)" className={field} />
              <SubmitButton className="w-full">Actualizar pago</SubmitButton>
            </ActionForm>
          </section>

          <section className="rounded-lg border border-carbon/10 bg-white p-5">
            <h2 className="mb-3 text-xl font-semibold">Depósito</h2>
            <ul className="mb-4 space-y-1 text-sm">
              <li>Etiqueta: {order.label_printed_at ? `impresa ${formatDateTime(order.label_printed_at)}` : "sin imprimir"}</li>
              <li>Armado: {order.packed_at ? `${formatDateTime(order.packed_at)}${order.packed_by_email ? ` · ${order.packed_by_email}` : ""}` : "pendiente"}</li>
              {order.dispatched_at && <li>Despacho: {formatDateTime(order.dispatched_at)}{order.carrier ? ` · ${order.carrier}` : ""}{order.tracking_number ? ` · ${order.tracking_number}` : ""}</li>}
            </ul>
            <Link href={`/admin/deposito/etiquetas?ids=${order.id}`} className="text-sm text-cuero hover:underline">{order.label_printed_at ? "Reimprimir etiqueta" : "Imprimir etiqueta"}</Link>
            {order.packed_at && !["enviado", "entregado", "cancelado"].includes(order.status) && (
              <ActionForm action={dispatchOrderAction.bind(null, order.id)} className="mt-4 space-y-2 border-t border-carbon/10 pt-4">
                {order.shipping_method !== "retiro" ? (
                  <>
                    <input name="carrier" placeholder="Transporte (ej. Correo Argentino)" defaultValue={order.shipping_method === "correo" ? "Correo Argentino" : ""} className={field} aria-label="Transporte" />
                    <input name="tracking" required placeholder="Número de seguimiento" className={field} aria-label="Número de seguimiento" />
                    <SubmitButton className="w-full">Marcar despachado</SubmitButton>
                  </>
                ) : (
                  <>
                    <input type="hidden" name="carrier" value="retiro" />
                    <input type="hidden" name="tracking" value="" />
                    <SubmitButton className="w-full">Listo para retirar</SubmitButton>
                  </>
                )}
              </ActionForm>
            )}
            {!order.packed_at && order.payment_status === "pagado" && order.status !== "cancelado" && (
              <p className="mt-3 text-xs text-carbon-500">Para despachar, primero armalo en el <Link href="/admin/deposito/armar" className="text-cuero underline">puesto de armado</Link>.</p>
            )}
          </section>

          <section className="rounded-lg border border-carbon/10 bg-white p-5">
            <h2 className="mb-3 font-display font-semibold text-xl">Estado del pedido</h2>
            {cancelled ? (
              <p className="text-sm text-carbon-500">El pedido está cancelado. El stock reservado ya fue devuelto.</p>
            ) : (
              <ActionForm action={orderStatusAction.bind(null, order.id)} resetOnSuccess className="space-y-3">
                <select name="status" defaultValue={order.status} className={field} aria-label="Estado del pedido">
                  {ORDER_STATUSES.map((s) => <option key={s} value={s}>{ORDER_STATUS_LABEL[s]}</option>)}
                </select>
                <label className="flex gap-2 rounded-md bg-punzo/5 p-3 text-xs text-punzo">
                  <input type="checkbox" name="confirm_cancel" className="mt-0.5 accent-punzo" />
                  Si elijo “Cancelado”, confirmo la cancelación (es definitiva y devuelve el stock).
                </label>
                <input name="note" placeholder="Nota (opcional)" className={field} />
                <SubmitButton className="w-full">Actualizar estado</SubmitButton>
              </ActionForm>
            )}
          </section>

          <section className="rounded-lg border border-carbon/10 bg-crudo-200/50 p-5 text-sm">
            <p className="mb-1 font-semibold">Enlace del cliente</p>
            <p className="break-all font-mono text-xs text-carbon-700">/pedido/{order.public_token}</p>
            <Link href={`/pedido/${order.public_token}`} target="_blank" className="mt-2 inline-block text-cuero hover:underline">Ver como cliente ↗</Link>
          </section>
        </aside>
      </div>
    </>
  );
}
