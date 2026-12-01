import "server-only";
import type { ServerOrder, StoreSettings } from "@/lib/types";
import { buildBox, postalDigits, provinceCode, type Box } from "@/lib/shipping";
import { formatOrderNumber } from "@/lib/format";
import { site } from "@/config/site";

/**
 * Cliente de la API MiCorreo de Correo Argentino.
 *
 * Credenciales (variables de entorno del servidor):
 *  - MICORREO_API_USER / MICORREO_API_PASSWORD: usuario y clave de la API (los da Correo
 *    por el formulario de contacto de MiCorreo; son distintos para prueba y producción).
 *  - MICORREO_CUSTOMER_ID: el customerId de la cuenta. Si no está, se obtiene con
 *    MICORREO_EMAIL y MICORREO_PASSWORD (los de la cuenta de MiCorreo).
 *  - MICORREO_ENV: "prod" o "test" (por defecto "test").
 *
 * La API cotiza y carga los envíos en la cuenta de MiCorreo. Las etiquetas se pagan e
 * imprimen desde el panel de MiCorreo (Mis envíos → Pendientes).
 */

const BASE = {
  test: "https://apitest.correoargentino.com.ar/micorreo/v1",
  prod: "https://api.correoargentino.com.ar/micorreo/v1",
};
const TIMEOUT_MS = 8000;

export function micorreoConfigured(): boolean {
  const e = process.env;
  return Boolean(e.MICORREO_API_USER && e.MICORREO_API_PASSWORD && (e.MICORREO_CUSTOMER_ID || (e.MICORREO_EMAIL && e.MICORREO_PASSWORD)));
}

const base = () => (process.env.MICORREO_ENV === "prod" ? BASE.prod : BASE.test);

let cachedToken: { token: string; until: number } | null = null;
let cachedCustomer: string | null = null;

async function call<T>(path: string, init: RequestInit & { auth?: "basic" | "bearer" }): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set("Accept", "application/json");
  if (init.body) headers.set("Content-Type", "application/json");
  if (init.auth === "basic") {
    const raw = `${process.env.MICORREO_API_USER}:${process.env.MICORREO_API_PASSWORD}`;
    headers.set("Authorization", `Basic ${Buffer.from(raw).toString("base64")}`);
  } else {
    headers.set("Authorization", `Bearer ${await token()}`);
  }
  const res = await fetch(`${base()}${path}`, { ...init, headers, signal: AbortSignal.timeout(TIMEOUT_MS), cache: "no-store" });
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  if (!res.ok) {
    const msg = (data && typeof data === "object" && "message" in data && String((data as { message: unknown }).message)) || `HTTP ${res.status}`;
    throw new Error(`MiCorreo ${path}: ${msg}`);
  }
  return data as T;
}

async function token(): Promise<string> {
  if (cachedToken && cachedToken.until > Date.now()) return cachedToken.token;
  const r = await call<{ token: string; expires?: string }>("/token", { method: "POST", auth: "basic" });
  // "expires" viene como "AAAA-MM-DD hh:mm:ss" (hora de Argentina). Renovamos 5 minutos antes.
  const exp = r.expires ? Date.parse(r.expires.replace(" ", "T") + "-03:00") : NaN;
  cachedToken = { token: r.token, until: Number.isFinite(exp) ? exp - 5 * 60_000 : Date.now() + 30 * 60_000 };
  return r.token;
}

async function customerId(): Promise<string> {
  if (process.env.MICORREO_CUSTOMER_ID) return process.env.MICORREO_CUSTOMER_ID;
  if (cachedCustomer) return cachedCustomer;
  const r = await call<{ customerId: string }>("/users/validate", {
    method: "POST",
    body: JSON.stringify({ email: process.env.MICORREO_EMAIL, password: process.env.MICORREO_PASSWORD }),
  });
  cachedCustomer = String(r.customerId);
  return cachedCustomer;
}

type Rate = { deliveredType: string; productType: string; productName: string; price: number; deliveryTimeMin?: string; deliveryTimeMax?: string };

/** Cotiza Clásico a domicilio. Devuelve el precio en CENTAVOS y el plazo. */
export async function quoteClasicoDomicilio(originCp: string, destinationCp: string, box: Box): Promise<{ cost: number; eta: string | null }> {
  const dest = postalDigits(destinationCp);
  if (!dest) throw new Error("Código postal inválido");
  const r = await call<{ rates?: Rate[] }>("/rates", {
    method: "POST",
    body: JSON.stringify({
      customerId: await customerId(),
      postalCodeOrigin: postalDigits(originCp) ?? "1980",
      postalCodeDestination: dest,
      deliveredType: "D",
      dimensions: { weight: box.weight_g, height: box.height_cm, width: box.width_cm, length: box.length_cm },
    }),
  });
  const rates = (r.rates ?? []).filter((x) => x.deliveredType === "D" && Number.isFinite(Number(x.price)));
  const rate = rates.find((x) => x.productType === "CP") ?? rates.sort((a, b) => Number(a.price) - Number(b.price))[0];
  if (!rate) throw new Error("MiCorreo no devolvió tarifas para ese destino");
  const eta = rate.deliveryTimeMin && rate.deliveryTimeMax ? `${rate.deliveryTimeMin} a ${rate.deliveryTimeMax} días hábiles` : null;
  return { cost: Math.round(Number(rate.price) * 100), eta };
}

/** Carga el envío de un pedido pagado en la cuenta de MiCorreo (queda en "Pendientes"). */
export async function importShipment(order: ServerOrder, settings: StoreSettings): Promise<void> {
  const box = buildBox(order.items);
  const prov = provinceCode(order.address_province);
  const cp = postalDigits(order.address_postal_code);
  if (!prov || !cp) throw new Error("Falta la provincia o el código postal del destino");
  const apt = (order.address_apartment ?? "").trim();
  await call("/shipping/import", {
    method: "POST",
    body: JSON.stringify({
      customerId: await customerId(),
      extOrderId: String(order.number),
      orderNumber: formatOrderNumber(order.number),
      sender: {
        name: settings.business_legal_name || site.name,
        phone: settings.contact_whatsapp || null,
        cellPhone: settings.contact_whatsapp || null,
        email: settings.contact_email || null,
      },
      recipient: {
        name: order.customer_name,
        phone: order.customer_phone,
        cellPhone: order.customer_phone,
        email: order.customer_email,
      },
      shipping: {
        deliveryType: "D",
        productType: "CP",
        address: {
          streetName: order.address_street ?? "",
          streetNumber: order.address_number || "S/N",
          floor: apt.slice(0, 3),
          apartment: apt.slice(3, 6),
          city: order.address_city ?? "",
          provinceCode: prov,
          postalCode: cp,
        },
        weight: box.weight_g,
        declaredValue: Math.round(order.subtotal / 100),
        height: box.height_cm,
        length: box.length_cm,
        width: box.width_cm,
      },
    }),
  });
}
