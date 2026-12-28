/**
 * Borrador del formulario de compra, guardado en el navegador del comprador.
 *
 * El navegador de Instagram (y otros navegadores dentro de apps) recarga la página
 * cuando la persona sale de la app y vuelve, por ejemplo para mirar el home banking.
 * Sin borrador, al volver encuentra el formulario vacío y suele abandonar la compra.
 * Se guarda solo en el teléfono de la persona, vence a los 3 días y se borra al
 * registrar el pedido. Nunca incluye el carrito ni la aceptación de los términos.
 */

export const CHECKOUT_DRAFT_KEY = "lf-checkout-borrador-v1";
export const CHECKOUT_DRAFT_TTL_MS = 3 * 24 * 60 * 60 * 1000;

export const CHECKOUT_DRAFT_FIELDS = [
  "customer_name",
  "customer_email",
  "customer_phone",
  "customer_dni",
  "shipping_method",
  "payment_method",
  "address_street",
  "address_number",
  "address_apartment",
  "address_city",
  "address_province",
  "address_postal_code",
  "notes",
] as const;

export type CheckoutDraft = Partial<Record<(typeof CHECKOUT_DRAFT_FIELDS)[number], string>>;

const MAX_LEN = 600;

/** Toma solo los campos conocidos, como texto y recortados. */
export function pickDraft(values: Record<string, unknown>): CheckoutDraft {
  const out: CheckoutDraft = {};
  for (const k of CHECKOUT_DRAFT_FIELDS) {
    const v = values[k];
    if (typeof v === "string" && v.trim() !== "") out[k] = v.slice(0, MAX_LEN);
  }
  return out;
}

export function serializeDraft(values: Record<string, unknown>, now = Date.now()): string {
  return JSON.stringify({ at: now, v: pickDraft(values) });
}

/** Lee un borrador guardado. Devuelve null si no hay, está roto o venció. */
export function parseDraft(raw: string | null, now = Date.now()): CheckoutDraft | null {
  if (!raw) return null;
  try {
    const data = JSON.parse(raw) as { at?: unknown; v?: unknown };
    if (typeof data?.at !== "number" || now - data.at > CHECKOUT_DRAFT_TTL_MS || now < data.at - 60_000) return null;
    if (!data.v || typeof data.v !== "object") return null;
    const draft = pickDraft(data.v as Record<string, unknown>);
    return Object.keys(draft).length ? draft : null;
  } catch {
    return null;
  }
}

export function loadDraft(): CheckoutDraft | null {
  try {
    const draft = parseDraft(localStorage.getItem(CHECKOUT_DRAFT_KEY));
    if (!draft) localStorage.removeItem(CHECKOUT_DRAFT_KEY);
    return draft;
  } catch {
    return null;
  }
}

export function saveDraft(values: Record<string, unknown>) {
  try {
    const draft = pickDraft(values);
    if (Object.keys(draft).length) localStorage.setItem(CHECKOUT_DRAFT_KEY, serializeDraft(draft));
  } catch {
    // almacenamiento no disponible (modo privado): no se guarda nada
  }
}

export function clearDraft() {
  try {
    localStorage.removeItem(CHECKOUT_DRAFT_KEY);
  } catch {
    // nada que borrar
  }
}
