import "server-only";
import { getStore } from "@/lib/data";
import type { StoreRepository } from "@/lib/data/types";
import type { CartVariantInfo, StoreSettings } from "@/lib/types";
import { mergeCartItems } from "@/lib/validation";
import {
  buildBox,
  CORREO_SERVICE,
  postalDigits,
  qualifiesForFreeShipping,
  referenceRate,
  type ShippingQuote,
} from "@/lib/shipping";
import { importShipment, micorreoConfigured, quoteClasicoDomicilio } from "@/lib/shipping/micorreo";
import { createPreference, getPayment, mercadoPagoConfigured } from "@/lib/payments/mercadopago";

/**
 * Pasos del checkout que necesitan al servidor: cotizar el envío, cobrar con
 * Mercado Pago, confirmar pagos y cargar el envío en MiCorreo.
 */

type Line = { variant_id: string; quantity: number };

/** Cotiza el envío de un carrito con precios y pesos frescos de la base. */
export async function quoteShipping(
  store: StoreRepository,
  settings: StoreSettings,
  items: Line[],
  dest: { postal_code: string; province: string },
): Promise<ShippingQuote & { subtotal: number }> {
  const lines = mergeCartItems(items);
  const variants = await store.getCartVariants(lines.map((l) => l.variant_id));
  const byId = new Map<string, CartVariantInfo>(variants.map((v) => [v.variant_id, v]));
  let subtotal = 0;
  const parcels = [];
  for (const l of lines) {
    const v = byId.get(l.variant_id);
    if (!v) continue;
    subtotal += v.price * l.quantity;
    parcels.push({ ...v, quantity: l.quantity });
  }
  if (qualifiesForFreeShipping(subtotal, settings)) {
    return { cost: 0, free: true, service: CORREO_SERVICE, eta: "2 a 5 días hábiles", source: "micorreo", subtotal };
  }
  const box = buildBox(parcels);
  if (micorreoConfigured() && postalDigits(dest.postal_code)) {
    try {
      const r = await quoteClasicoDomicilio(settings.shipping_origin_cp || "1980", dest.postal_code, box);
      return { cost: r.cost, free: false, service: CORREO_SERVICE, eta: r.eta, source: "micorreo", subtotal };
    } catch (err) {
      console.error("[envio] MiCorreo no cotizó, uso la tarifa de referencia:", err);
    }
  }
  return { cost: referenceRate(dest.province, box), free: false, service: CORREO_SERVICE, eta: "2 a 5 días hábiles", source: "referencia", subtotal };
}

/** Crea la preferencia de Mercado Pago de un pedido. Devuelve la URL de pago o null si no se pudo. */
export async function mercadoPagoUrl(token: string): Promise<string | null> {
  if (!mercadoPagoConfigured()) return null;
  const store = await getStore();
  const order = await store.serverGetOrder(token);
  if (!order || order.payment_status !== "pendiente" || order.status === "cancelado") return null;
  try {
    return await createPreference(order);
  } catch (err) {
    console.error("[mercadopago] no se pudo crear la preferencia:", err);
    return null;
  }
}

/**
 * Consulta un pago a la API de Mercado Pago y, si está aprobado, marca el pedido como pagado
 * y carga el envío en MiCorreo. Nunca confía en datos que vengan del navegador: solo usa el id.
 */
export async function confirmMercadoPagoPayment(paymentId: string): Promise<"ok" | "no_aprobado" | "error" | string> {
  if (!mercadoPagoConfigured()) return "error";
  try {
    const p = await getPayment(paymentId);
    if (p.status !== "approved" || p.currency_id !== "ARS" || !p.external_reference) return "no_aprobado";
    const store = await getStore();
    const result = await store.serverMarkPaidMP(p.external_reference, String(p.id), Math.round(p.transaction_amount * 100));
    if (result === "ok") await importShipmentFor(p.external_reference);
    return result;
  } catch (err) {
    console.error("[mercadopago] no se pudo confirmar el pago", paymentId, err);
    return "error";
  }
}

/**
 * Carga en MiCorreo el envío de un pedido pagado (queda en Mis envíos → Pendientes para
 * pagar e imprimir la etiqueta). Deja una nota en el pedido con el resultado.
 */
export async function importShipmentFor(token: string): Promise<void> {
  const store = await getStore();
  const order = await store.serverGetOrder(token);
  if (!order || order.shipping_method !== "correo" || order.payment_status !== "pagado" || order.shipping_imported_at) return;
  if (!micorreoConfigured()) {
    await store.serverNoteOrder(token, "Pagado. Cargar el envío a mano en MiCorreo (la integración todavía no está configurada).");
    return;
  }
  try {
    await importShipment(order, await store.getSettings());
    await store.serverNoteOrder(token, "Envío cargado en MiCorreo: pagar e imprimir la etiqueta en Mis envíos → Pendientes.", true);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (/importada con anterioridad/i.test(msg)) {
      await store.serverNoteOrder(token, "El envío ya estaba cargado en MiCorreo.", true);
      return;
    }
    console.error("[micorreo] no se pudo cargar el envío", token, err);
    await store.serverNoteOrder(token, `No se pudo cargar el envío en MiCorreo (${msg.slice(0, 200)}). Cargarlo a mano.`);
  }
}
