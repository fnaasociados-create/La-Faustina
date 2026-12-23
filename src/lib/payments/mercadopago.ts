import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { site } from "@/config/site";
import { formatOrderNumber } from "@/lib/format";
import type { ServerOrder } from "@/lib/types";
import { HORAS_PARA_PAGAR } from "@/config/pagos";

/**
 * Mercado Pago · Checkout Pro (API REST oficial, sin SDK).
 *
 * Variables de entorno del servidor:
 *  - MP_ACCESS_TOKEN: Access Token de la aplicación (Tus integraciones → Credenciales).
 *    Para probar se usa el de prueba; para cobrar de verdad, el de producción.
 *  - MP_WEBHOOK_SECRET: clave secreta de las notificaciones Webhooks (se usa para validar la firma).
 *  - SITE_URL: dirección pública de la tienda, ej. https://lafaustina.com.ar
 *
 * El plazo para recibir la plata (18 días) se elige en la cuenta de Mercado Pago, no acá.
 */

const API = "https://api.mercadopago.com";
const TIMEOUT_MS = 10_000;

export function mercadoPagoConfigured(): boolean {
  return Boolean(process.env.MP_ACCESS_TOKEN && siteUrl());
}

export function siteUrl(): string | null {
  const raw = process.env.SITE_URL?.trim();
  if (!raw) return null;
  try {
    const u = new URL(raw);
    return u.origin;
  } catch {
    return null;
  }
}

async function mp<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${process.env.MP_ACCESS_TOKEN}`);
  headers.set("Accept", "application/json");
  if (init.body) headers.set("Content-Type", "application/json");
  const res = await fetch(`${API}${path}`, { ...init, headers, signal: AbortSignal.timeout(TIMEOUT_MS), cache: "no-store" });
  const data = (await res.json().catch(() => null)) as T & { message?: string };
  if (!res.ok) throw new Error(`Mercado Pago ${path}: ${data?.message ?? `HTTP ${res.status}`}`);
  return data;
}

const pesos = (cents: number) => Math.round(cents) / 100;

/** Crea la preferencia de pago de un pedido y devuelve la URL a la que hay que mandar al cliente. */
export async function createPreference(order: ServerOrder, opts: { idempotencyKey?: string } = {}): Promise<string> {
  const origin = siteUrl();
  if (!origin) throw new Error("Falta SITE_URL");
  const back = `${origin}/pedido/${order.public_token}`;
  const items = order.items.map((i, idx) => ({
    id: i.sku || `item-${idx + 1}`,
    title: `${i.product_name} · ${i.variant_name}`.slice(0, 250),
    quantity: i.quantity,
    unit_price: pesos(i.unit_price),
    currency_id: "ARS",
  }));
  if (order.shipping_cost && order.shipping_cost > 0) {
    items.push({ id: "envio", title: "Envío por Correo Argentino", quantity: 1, unit_price: pesos(order.shipping_cost), currency_id: "ARS" });
  }
  const [first, ...rest] = order.customer_name.trim().split(/\s+/);
  const pref = await mp<{ id: string; init_point: string }>("/checkout/preferences", {
    method: "POST",
    headers: opts.idempotencyKey ? { "X-Idempotency-Key": opts.idempotencyKey } : undefined,
    body: JSON.stringify({
      items,
      payer: { name: first, surname: rest.join(" ") || undefined, email: order.customer_email },
      external_reference: order.public_token,
      notification_url: `${origin}/api/webhooks/mercadopago?source_news=webhooks`,
      // nuevo=1 vacía el carrito al volver a la tienda.
      back_urls: { success: `${back}?nuevo=1`, failure: `${back}?nuevo=1&mp=fallo`, pending: `${back}?nuevo=1` },
      auto_return: "approved",
      // Solo aprobado o rechazado (sin pagos "pendientes" en efectivo que traban el stock).
      binary_mode: true,
      payment_methods: { excluded_payment_types: [{ id: "ticket" }, { id: "atm" }] },
      statement_descriptor: site.name.toUpperCase().slice(0, 22),
      metadata: { order_number: formatOrderNumber(order.number) },
      // Los pedidos impagos se cancelan a las HORAS_PARA_PAGAR h: el link vence 15 minutos antes.
      expires: true,
      expiration_date_to: new Date(Date.now() + HORAS_PARA_PAGAR * 3600_000 - 15 * 60_000).toISOString(),
    }),
  });
  return pref.init_point;
}

export type MpPayment = {
  id: number;
  status: string;
  external_reference: string | null;
  transaction_amount: number;
  currency_id: string;
};

export function getPayment(id: string): Promise<MpPayment> {
  if (!/^\d{1,20}$/.test(id)) throw new Error("Id de pago inválido");
  return mp<MpPayment>(`/v1/payments/${id}`);
}

/**
 * Valida la firma de una notificación (cabeceras x-signature y x-request-id).
 * Plantilla oficial: "id:[data.id];request-id:[x-request-id];ts:[ts];" firmada con HMAC-SHA256.
 */
export function verifyWebhookSignature(args: {
  secret: string;
  xSignature: string | null;
  xRequestId: string | null;
  dataId: string | null;
  now?: number;
}): boolean {
  const { secret, xSignature, xRequestId, dataId } = args;
  if (!secret || !xSignature) return false;
  const parts = Object.fromEntries(
    xSignature.split(",").map((p) => {
      const [k, ...v] = p.trim().split("=");
      return [k, v.join("=")];
    }),
  );
  const ts = parts.ts;
  const v1 = parts.v1;
  if (!ts || !v1 || !/^[0-9a-f]{64}$/i.test(v1)) return false;
  let manifest = "";
  if (dataId) manifest += `id:${/^[a-z0-9]+$/i.test(dataId) ? dataId.toLowerCase() : dataId};`;
  if (xRequestId) manifest += `request-id:${xRequestId};`;
  manifest += `ts:${ts};`;
  const expected = createHmac("sha256", secret).update(manifest).digest();
  const given = Buffer.from(v1, "hex");
  return given.length === expected.length && timingSafeEqual(given, expected);
}
