import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Check } from "lucide-react";
import { getStore } from "@/lib/data";
import {
  formatDateTime,
  formatOrderNumber,
  formatPrice,
  ORDER_STATUS_LABEL,
  PAYMENT_STATUS_LABEL,
  SHIPPING_LABEL,
  whatsappLink,
} from "@/lib/format";
import { PAYMENT_LABEL } from "@/lib/payments";
import { confirmMercadoPagoPayment } from "@/lib/checkout-flow";
import { ClearCart } from "@/components/tienda/clear-cart";
import { Badge } from "@/components/ui/badges";
import { CopyButton } from "@/components/ui/copy-button";
import { btn } from "@/components/ui/styles";
import { HORAS_PARA_PAGAR } from "@/config/pagos";

export const metadata: Metadata = { title: "Tu pedido", robots: { index: false, follow: false } };

export default async function PedidoPage({ params, searchParams }: PageProps<"/pedido/[token]">) {
  const [{ token }, sp] = await Promise.all([params, searchParams]);
  const store = await getStore();
  // Al volver de Mercado Pago llega el id del pago: lo confirmamos con la API de MP antes de mostrar.
  const paymentId = [sp.payment_id, sp.collection_id].map((v) => (typeof v === "string" ? v : "")).find((v) => /^\d{1,20}$/.test(v));
  if (paymentId) await confirmMercadoPagoPayment(paymentId);
  const [order, settings] = await Promise.all([store.getPublicOrder(token), store.getSettings()]);
  if (!order) notFound();
  const isNew = sp.nuevo === "1";
  const mpProblem = sp.mp === "error" ? "No pudimos abrir Mercado Pago. Probá de nuevo con el botón de abajo." : sp.mp === "fallo" ? "El pago no se completó. Podés intentar de nuevo." : null;
  const pending = order.status !== "cancelado" && order.payment_status === "pendiente";
  const isMP = order.payment_method === "mercadopago";
  const hasTransferData = Boolean(settings.transfer_cbu || settings.transfer_alias);
  const number = formatOrderNumber(order.number);
  const receiptLink = settings.receipts_whatsapp
    ? whatsappLink(settings.receipts_whatsapp, `Hola! Te mando el comprobante de la transferencia del pedido ${number} por ${formatPrice(order.total)}.`)
    : null;
  const transferRows: [string, string, boolean][] = (
    [
      ["Banco", settings.transfer_bank, false],
      ["Titular", settings.transfer_holder, false],
      ["CUIT", settings.transfer_cuit, true],
      ["CBU / CVU", settings.transfer_cbu, true],
      ["Alias", settings.transfer_alias, true],
    ] as [string, string, boolean][]
  ).filter(([, v]) => v);

  return (
    <div className="pagina-pago mx-auto w-full max-w-2xl px-5 pt-16 sm:px-8 sm:pt-20">
      {isNew && <ClearCart />}
      <div className="text-center">
        <div className="mx-auto flex h-14 w-14 animate-fade-up items-center justify-center rounded-full bg-campo/10">
          <Check className="h-7 w-7 text-campo" strokeWidth={2} aria-hidden />
        </div>
        <p className="mt-6 text-[15px] text-crudo-100/60">Pedido {number}</p>
        <h1 className="mt-2 text-5xl sm:text-6xl">
          {isNew ? `Gracias, ${order.customer_name.split(" ")[0]}.` : "Estado de tu pedido"}
        </h1>
        <p className="mx-auto mt-4 max-w-lg text-lg text-crudo-100/60">
          {order.payment_status === "pagado"
            ? "Recibimos tu pago. Te avisamos cuando despachemos el pedido."
            : isNew
              ? isMP
                ? "Tu pedido quedó registrado y reservamos el stock. Para completarlo, pagá con Mercado Pago."
                : "Tu pedido quedó registrado y reservamos el stock. Para completarlo, realizá la transferencia."
              : `Realizado el ${formatDateTime(order.created_at)}`}
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <Badge tone={order.status === "cancelado" ? "danger" : "neutral"}>{ORDER_STATUS_LABEL[order.status]}</Badge>
          <Badge tone={order.payment_status === "pagado" ? "ok" : "warn"}>{PAYMENT_STATUS_LABEL[order.payment_status]}</Badge>
        </div>
      </div>

      {pending && isMP && (
        <section className="mt-12 rounded-[3px] bg-white/[0.05] p-6 sm:p-8" aria-labelledby="titulo-mp">
          <h2 id="titulo-mp" className="text-xl font-semibold">Pagar con Mercado Pago</h2>
          <p className="mt-4 text-4xl font-semibold tabular-nums tracking-tight">{formatPrice(order.total)}</p>
          {mpProblem && <p className="mt-4 rounded-[3px] bg-punzo/[0.12] p-4 text-[15px]" role="alert">{mpProblem}</p>}
          <a href={`/pedido/${token}/pagar`} className={`${btn.claro} mt-6 w-full`}>Ir a pagar</a>
          <p className="mt-4 text-sm text-crudo-100/60">
            Si ya pagaste, puede demorar unos minutos en verse acá. El link de pago vence a las {HORAS_PARA_PAGAR} horas: después el pedido se cancela y el stock se libera.
          </p>
        </section>
      )}

      {pending && !isMP && (
        <section className="mt-12 rounded-[3px] bg-white/[0.05] p-6 sm:p-8" aria-labelledby="titulo-transferencia">
          <h2 id="titulo-transferencia" className="text-xl font-semibold">Datos para transferir</h2>
          <p className="mt-4 text-4xl font-semibold tabular-nums tracking-tight">
            {formatPrice(order.total)}
            {order.shipping_cost === null && <span className="ml-2 text-base font-normal text-crudo-100/60">+ envío a coordinar</span>}
          </p>
          {hasTransferData ? (
            <dl className="mt-6 divide-y divide-crudo-100/[0.08] border-y border-crudo-100/[0.08]">
              {transferRows.map(([k, v, copy]) => (
                <div key={k} className="flex items-center justify-between gap-4 py-3">
                  <dt className="text-[15px] text-crudo-100/60">{k}</dt>
                  <dd className="flex min-w-0 items-center gap-3">
                    <span className="truncate font-mono text-[15px] select-all">{v}</span>
                    {copy && <CopyButton value={v} label={k} />}
                  </dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="mt-6 rounded-[3px] bg-white/[0.05] p-4 text-[15px]">Te vamos a enviar los datos bancarios por email o WhatsApp para que puedas transferir.</p>
          )}
          <div className="mt-6 flex items-center justify-between gap-4 rounded-[3px] bg-white/[0.05] p-4">
            <p className="text-[15px]">Indicá el número <span className="font-semibold">{number}</span> en el concepto.</p>
            <CopyButton value={number} label="número de pedido" />
          </div>
          {settings.transfer_instructions && <p className="mt-4 whitespace-pre-line text-[15px] text-crudo-100/80">{settings.transfer_instructions}</p>}
          <div className="mt-6 rounded-[3px] border border-crudo-100/15 p-5">
            <p className="font-medium">Mandanos el comprobante</p>
            {receiptLink ? (
              <>
                <p className="mt-1 text-sm text-crudo-100/60">Cuando transfieras, envianos la foto o el PDF del comprobante por WhatsApp al {settings.receipts_whatsapp}.</p>
                <a href={receiptLink} target="_blank" rel="noopener noreferrer" className={`${btn.claro} mt-4 w-full`}>Enviar comprobante por WhatsApp</a>
              </>
            ) : (
              <p className="mt-1 text-sm text-crudo-100/60">
                {settings.contact_whatsapp || settings.contact_email
                  ? `Envialo con el número de pedido a ${[settings.contact_whatsapp && `WhatsApp ${settings.contact_whatsapp}`, settings.contact_email].filter(Boolean).join(" o ")}.`
                  : "Guardalo: te lo vamos a pedir para confirmar el pago."}
              </p>
            )}
          </div>
          <p className="mt-4 text-sm text-crudo-100/60">
            Tenés {HORAS_PARA_PAGAR} horas desde que hiciste el pedido para transferir y mandarnos el comprobante. Si en ese plazo no recibimos el pago, el pedido se cancela y el stock se libera.
          </p>
        </section>
      )}

      <section className="mt-12" aria-labelledby="titulo-detalle">
        <h2 id="titulo-detalle" className="text-xl font-semibold">Detalle</h2>
        <ul className="mt-4 divide-y divide-crudo-100/[0.08] border-y border-crudo-100/[0.08] text-[15px]">
          {order.items.map((i, idx) => (
            <li key={idx} className="flex justify-between gap-3 py-3">
              <span>{i.product_name} <span className="text-crudo-100/60">· {i.variant_name} × {i.quantity}</span></span>
              <span className="whitespace-nowrap tabular-nums">{formatPrice(i.line_total)}</span>
            </li>
          ))}
        </ul>
        <dl className="mt-4 space-y-2 text-[15px]">
          <div className="flex justify-between gap-4"><dt className="text-crudo-100/60">Pago</dt><dd className="text-right">{PAYMENT_LABEL[order.payment_method]}</dd></div>
          <div className="flex justify-between gap-4"><dt className="text-crudo-100/60">Entrega</dt><dd className="text-right">{SHIPPING_LABEL[order.shipping_method]}{order.address_city ? ` · ${order.address_city}, ${order.address_province}` : ""}</dd></div>
          {order.tracking_number && (
            <div className="flex justify-between gap-4"><dt className="text-crudo-100/60">Seguimiento</dt><dd className="text-right font-mono">{order.carrier ? `${order.carrier} · ` : ""}{order.tracking_number}</dd></div>
          )}
          <div className="flex justify-between"><dt className="text-crudo-100/60">Envío</dt><dd>{order.shipping_cost === null ? "A coordinar" : order.shipping_cost === 0 ? (order.shipping_method === "retiro" ? "Sin costo" : "Gratis") : formatPrice(order.shipping_cost)}</dd></div>
          <div className="flex justify-between pt-2 text-xl font-semibold"><dt>Total</dt><dd className="tabular-nums">{formatPrice(order.total)}</dd></div>
        </dl>
      </section>

      <div className="mt-12 space-y-4 text-center text-[15px] text-crudo-100/60">
        <p>Guardá este enlace para consultar el estado de tu pedido.</p>
        {(settings.contact_whatsapp || settings.contact_email) && (
          <p>Consultas: {[settings.contact_whatsapp && `WhatsApp ${settings.contact_whatsapp}`, settings.contact_email].filter(Boolean).join(" · ")}</p>
        )}
        <Link href="/productos" className={btn.contorno}>Volver a la tienda</Link>
      </div>
    </div>
  );
}
