import { NextResponse, type NextRequest } from "next/server";
import { verifyWebhookSignature } from "@/lib/payments/mercadopago";
import { confirmMercadoPagoPayment } from "@/lib/checkout-flow";

/**
 * Notificaciones (Webhooks) de Mercado Pago.
 *
 * Configurar en Mercado Pago → Tus integraciones → (aplicación) → Webhooks:
 *   URL: https://TU-DOMINIO/api/webhooks/mercadopago   ·   Evento: Pagos
 * y copiar la "clave secreta" en MP_WEBHOOK_SECRET.
 *
 * Nunca se confía en el contenido de la notificación: con el id se consulta el pago a la
 * API de Mercado Pago y recién ahí se marca el pedido como pagado.
 */
export async function POST(request: NextRequest) {
  const url = request.nextUrl;
  let body: { type?: string; data?: { id?: string | number } } = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }
  const type = url.searchParams.get("type") ?? body.type ?? "";
  const dataId = url.searchParams.get("data.id") ?? (body.data?.id != null ? String(body.data.id) : null);

  const secret = process.env.MP_WEBHOOK_SECRET ?? "";
  if (secret) {
    const ok = verifyWebhookSignature({
      secret,
      xSignature: request.headers.get("x-signature"),
      xRequestId: request.headers.get("x-request-id"),
      dataId,
    });
    if (!ok) return NextResponse.json({ error: "firma inválida" }, { status: 401 });
  } else if (process.env.NODE_ENV === "production") {
    console.warn("[mercadopago] MP_WEBHOOK_SECRET no está configurado: no se valida la firma de las notificaciones.");
  }

  if (type === "payment" && dataId && /^\d{1,20}$/.test(dataId)) {
    const result = await confirmMercadoPagoPayment(dataId);
    // Si falló al consultar, devolvemos 500 para que Mercado Pago reintente más tarde.
    if (result === "error") return NextResponse.json({ ok: false }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
