import { site } from "@/config/site";
import type { OrderStatus, PaymentStatus, ShippingMethod } from "@/lib/types";

const ars = new Intl.NumberFormat("es-AR", {
  style: "currency",
  currency: "ARS",
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

/** Formatea centavos como pesos: 1250000 -> "$ 12.500". */
export function formatPrice(cents: number): string {
  return ars.format(cents / 100).replace(/ /g, " ");
}

/**
 * Convierte lo que escribe una persona en el panel a centavos.
 * Acepta "12500", "12.500", "12.500,50", "12500,5", "$ 12.500".
 * Devuelve null si el texto no es un importe válido.
 */
export function parsePriceToCents(input: string): number | null {
  const raw = input.replace(/[$\s]/g, "").trim();
  if (!raw) return null;
  if (!/^\d{1,3}(\.\d{3})*(,\d{1,2})?$|^\d+(,\d{1,2})?$|^\d+\.\d{1,2}$/.test(raw)) {
    return null;
  }
  let normalized: string;
  if (raw.includes(",")) {
    normalized = raw.replace(/\./g, "").replace(",", ".");
  } else if (/^\d+\.\d{1,2}$/.test(raw)) {
    // "12500.5" -> punto decimal (sin separador de miles)
    normalized = raw;
  } else {
    normalized = raw.replace(/\./g, "");
  }
  const value = Math.round(Number(normalized) * 100);
  if (!Number.isFinite(value) || value < 0 || value > 100_000_000_00) return null;
  return value;
}

/** Centavos -> texto editable en un input ("12500" o "12500,50"). */
export function centsToInput(cents: number | null | undefined): string {
  if (cents === null || cents === undefined) return "";
  const pesos = Math.floor(cents / 100);
  const rest = cents % 100;
  return rest ? `${pesos},${String(rest).padStart(2, "0")}` : String(pesos);
}

export function formatOrderNumber(n: number): string {
  return `${site.orderPrefix}${String(n).padStart(6, "0")}`;
}

const dateFmt = new Intl.DateTimeFormat("es-AR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Argentina/Buenos_Aires",
});
export function formatDateTime(iso: string): string {
  return dateFmt.format(new Date(iso));
}

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  nuevo: "Nuevo",
  confirmado: "Confirmado",
  preparando: "En preparación",
  enviado: "Enviado / listo para retirar",
  entregado: "Entregado",
  cancelado: "Cancelado",
};

export const PAYMENT_STATUS_LABEL: Record<PaymentStatus, string> = {
  pendiente: "Pago pendiente",
  pagado: "Pagado",
  reembolsado: "Reembolsado",
};

export const SHIPPING_LABEL: Record<ShippingMethod, string> = {
  retiro: "Retiro en Brandsen",
  correo: "Envío por Correo Argentino",
  envio_coordinar: "Envío a coordinar",
};

/**
 * Link de WhatsApp (wa.me) con un mensaje armado. Acepta el número como lo escriban
 * en Configuración: "+54 9 2223 123456", "02223 15-123456", "5492223123456"…
 * Devuelve null si el número no parece válido.
 */
export function whatsappLink(phone: string, text: string): string | null {
  let d = phone.replace(/\D/g, "");
  if (!d) return null;
  if (d.startsWith("54")) d = d.slice(2);
  if (d.startsWith("9")) d = d.slice(1);
  if (d.startsWith("0")) d = d.slice(1);
  // "15" después del código de área (formato local de celular): se saca.
  const m = /^(\d{2,4})15(\d{6,8})$/.exec(d);
  if (m && (m[1] + m[2]).length === 10) d = m[1] + m[2];
  if (d.length !== 10) return null;
  return `https://wa.me/549${d}?text=${encodeURIComponent(text)}`;
}

/** Texto sin tildes y en minúsculas para buscar. Debe coincidir con la función SQL `tc_normalize`. */
export function normalizeSearch(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9ñ\s-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Términos de búsqueda seguros para usar en un patrón ILIKE. */
export function searchTerms(q: string): string[] {
  return normalizeSearch(q)
    .split(" ")
    .filter((t) => t.length >= 2)
    .slice(0, 6);
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/ñ/g, "n")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

/** "2026-11-18" (o ISO) -> "18/11/2026". */
export function formatDate(isoOrDate: string): string {
  const [y, m, d] = isoOrDate.slice(0, 10).split("-");
  return y && m && d ? `${d}/${m}/${y}` : isoOrDate;
}

/**
 * Enlace al perfil de Instagram. Acepta "@usuario", "usuario" o el enlace del perfil.
 * Devuelve null si está vacío o no parece un usuario válido.
 */
export function instagramLink(value: string): string | null {
  const v = value.trim();
  if (!v) return null;
  const m = /^(?:(?:https?:\/\/)?(?:www\.)?instagram\.com\/)?@?([A-Za-z0-9._]{1,30})\/?$/.exec(v);
  return m ? `https://www.instagram.com/${m[1]}/` : null;
}
