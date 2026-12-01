"use server";

import { redirect } from "next/navigation";
import { getStore } from "@/lib/data";
import { StoreError } from "@/lib/data/types";
import { cartItemSchema, checkoutSchema, POSTAL_CODE_RE } from "@/lib/validation";
import type { CartVariantInfo } from "@/lib/types";
import { clientIp, hit } from "@/lib/rate-limit";
import { mercadoPagoUrl, quoteShipping } from "@/lib/checkout-flow";
import { PROVINCES } from "@/config/site";

/** Datos frescos (precio, stock, disponibilidad) de las variantes del carrito. */
export async function refreshCartAction(variantIds: string[]): Promise<CartVariantInfo[]> {
  const ids = Array.isArray(variantIds) ? variantIds.filter((x) => typeof x === "string").slice(0, 30) : [];
  if (!ids.length) return [];
  if (!hit(`cart:${await clientIp()}`, 120, 60_000).ok) return [];
  return (await getStore()).getCartVariants(ids);
}

export type ShippingQuoteState =
  | { ok: true; cost: number; free: boolean; eta: string | null; estimated: boolean }
  | { ok: false; error: string };

/** Cotización del envío para mostrar en el checkout (el pedido se vuelve a cotizar al confirmarlo). */
export async function quoteShippingAction(
  items: { variant_id: string; quantity: number }[],
  postalCode: string,
  province: string,
): Promise<ShippingQuoteState> {
  const parsed = cartItemSchema.array().max(30).safeParse(items);
  if (!parsed.success || !parsed.data.length) return { ok: false, error: "El carrito está vacío." };
  if (!POSTAL_CODE_RE.test(postalCode.trim())) return { ok: false, error: "Ingresá un código postal válido." };
  if (!(PROVINCES as readonly string[]).includes(province)) return { ok: false, error: "Elegí la provincia." };
  if (!hit(`quote:${await clientIp()}`, 40, 60_000).ok) return { ok: false, error: "Esperá un momento y probá de nuevo." };
  const store = await getStore();
  const q = await quoteShipping(store, await store.getSettings(), parsed.data, { postal_code: postalCode.trim(), province });
  return { ok: true, cost: q.cost, free: q.free, eta: q.eta, estimated: q.source === "referencia" };
}

export type CheckoutState = {
  error?: string;
  fieldErrors?: Record<string, string>;
  values?: Record<string, string>;
};

export async function placeOrderAction(_prev: CheckoutState, formData: FormData): Promise<CheckoutState> {
  const values: Record<string, string> = {};
  for (const [k, v] of formData.entries()) if (typeof v === "string" && k !== "items") values[k] = v;

  let items: unknown = [];
  try {
    items = JSON.parse(String(formData.get("items") ?? "[]"));
  } catch {
    return { error: "No pudimos leer el carrito. Recargá la página.", values };
  }

  const parsed = checkoutSchema.safeParse({ ...values, accept_terms: values.accept_terms === "on", items });
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? "form");
      fieldErrors[key] ??= issue.message;
    }
    return {
      error: fieldErrors.items ?? "Revisá los datos marcados.",
      fieldErrors,
      values,
    };
  }

  if (!hit(`checkout:${await clientIp()}`, 6, 60 * 60_000).ok) {
    return { error: "Recibimos demasiados pedidos desde tu conexión. Esperá un rato o escribinos por WhatsApp.", values };
  }

  const input = parsed.data;
  let token: string;
  try {
    const store = await getStore();
    let shipping_cost = 0;
    let shipping_service: string | null = null;
    if (input.shipping_method === "correo") {
      const q = await quoteShipping(store, await store.getSettings(), input.items, {
        postal_code: input.address_postal_code ?? "",
        province: input.address_province ?? "",
      });
      shipping_cost = q.cost;
      shipping_service = q.source === "referencia" ? `${q.service} (tarifa de referencia)` : q.service;
    }
    const order = await store.createOrder({ ...input, shipping_cost, shipping_service });
    token = order.public_token;
  } catch (err) {
    if (err instanceof StoreError) return { error: err.message, values };
    console.error("[checkout]", err);
    return { error: "No pudimos registrar el pedido. Intentá nuevamente en unos minutos.", values };
  }

  if (input.payment_method === "mercadopago") {
    const url = await mercadoPagoUrl(token);
    // Si Mercado Pago no responde, el pedido queda registrado y el cliente puede reintentar desde su página.
    redirect(url ?? `/pedido/${token}?nuevo=1&mp=error`);
  }
  redirect(`/pedido/${token}?nuevo=1`);
}
