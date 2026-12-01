/**
 * Envíos (funciones puras: se pueden probar sin red).
 *
 * - Retiro en Brandsen: sin costo.
 * - Correo Argentino (MiCorreo), Clásico a domicilio: se cotiza con la API de MiCorreo
 *   (ver ./micorreo.ts). Si la API no está configurada o no responde, se usa la
 *   tarifa de referencia de abajo para no frenar la venta.
 * - Envío gratis cuando el subtotal llega al monto de Configuración (free_shipping_min).
 *   La base lo vuelve a aplicar al crear el pedido (create_order), así que no se puede saltear.
 */
import { PROVINCES } from "@/config/site";
import type { Parcel, StoreSettings } from "@/lib/types";

/** Código de provincia que usa Correo Argentino (ISO 3166-2:AR). */
export const PROVINCE_CODES: Record<(typeof PROVINCES)[number], string> = {
  "Buenos Aires": "B",
  "Ciudad Autónoma de Buenos Aires": "C",
  Catamarca: "K",
  Chaco: "H",
  Chubut: "U",
  Córdoba: "X",
  Corrientes: "W",
  "Entre Ríos": "E",
  Formosa: "P",
  Jujuy: "Y",
  "La Pampa": "L",
  "La Rioja": "F",
  Mendoza: "M",
  Misiones: "N",
  Neuquén: "Q",
  "Río Negro": "R",
  Salta: "A",
  "San Juan": "J",
  "San Luis": "D",
  "Santa Cruz": "Z",
  "Santa Fe": "S",
  "Santiago del Estero": "G",
  "Tierra del Fuego, Antártida e Islas del Atlántico Sur": "V",
  Tucumán: "T",
};

export function provinceCode(province: string | null | undefined): string | null {
  return (province && PROVINCE_CODES[province as keyof typeof PROVINCE_CODES]) || null;
}

/** Zonas tarifarias de MiCorreo (el precio no depende del origen). */
const ZONE_1 = new Set(["C", "B", "X", "E", "L", "S"]);
const ZONE_3 = new Set(["U", "Y", "A", "Z", "V"]);
export function zoneOf(province: string | null | undefined): 1 | 2 | 3 {
  const code = provinceCode(province);
  if (code && ZONE_1.has(code)) return 1;
  if (code && ZONE_3.has(code)) return 3;
  return 2;
}

/** Valores que se usan cuando una variante no tiene peso o medidas cargadas. */
export const DEFAULT_ITEM: Required<{ [K in keyof Parcel]: number }> = { weight_g: 800, length_cm: 25, width_cm: 20, height_cm: 12 };
/** Peso de la caja y el relleno. */
export const PACKAGING_G = 150;

export type Box = { weight_g: number; length_cm: number; width_cm: number; height_cm: number };

/**
 * Arma un bulto con todo el pedido: suma los pesos, toma el largo y el ancho más grandes
 * y apila las alturas. Es una estimación; MiCorreo cobra por el mayor entre peso real y volumétrico.
 */
export function buildBox(lines: (Parcel & { quantity: number })[]): Box {
  let weight = PACKAGING_G;
  let length = 1;
  let width = 1;
  let height = 0;
  for (const l of lines) {
    const q = Math.max(1, Math.floor(l.quantity));
    weight += (l.weight_g ?? DEFAULT_ITEM.weight_g) * q;
    length = Math.max(length, l.length_cm ?? DEFAULT_ITEM.length_cm);
    width = Math.max(width, l.width_cm ?? DEFAULT_ITEM.width_cm);
    height += (l.height_cm ?? DEFAULT_ITEM.height_cm) * q;
  }
  return {
    weight_g: Math.min(50000, Math.max(1, Math.round(weight))),
    length_cm: Math.min(200, length),
    width_cm: Math.min(200, width),
    height_cm: Math.min(200, Math.max(1, height)),
  };
}

/** Peso que cobra el Correo: el mayor entre el real y el volumétrico (L×A×H / 6000). */
export function billableWeightG(box: Box): number {
  const volumetric = Math.ceil(((box.length_cm * box.width_cm * box.height_cm) / 6000) * 1000);
  return Math.max(box.weight_g, volumetric);
}

/**
 * Tarifa de REFERENCIA: Clásico a domicilio de MiCorreo, lista de noviembre de 2026, en pesos.
 * Solo se usa si la API de MiCorreo no está configurada o falla. Actualizarla si cambian los precios.
 */
const REFERENCE: Record<1 | 2 | 3, [number, number][]> = {
  1: [[1000, 10227], [5000, 16914], [10000, 22623]],
  2: [[1000, 11140], [5000, 18953], [10000, 26948]],
  3: [[1000, 11221], [5000, 20907], [10000, 32402]],
};

/** Precio de referencia en CENTAVOS (redondeado hacia arriba a $500). */
export function referenceRate(province: string | null | undefined, box: Box): number {
  const table = REFERENCE[zoneOf(province)];
  const w = billableWeightG(box);
  let pesos: number;
  if (w <= table[0][0]) {
    pesos = table[0][1];
  } else {
    let i = 1;
    while (i < table.length - 1 && w > table[i][0]) i++;
    const [w0, p0] = table[i - 1];
    const [w1, p1] = table[i];
    pesos = p0 + ((w - w0) * (p1 - p0)) / (w1 - w0);
  }
  return Math.ceil(pesos / 500) * 500 * 100;
}

/** Monto de envío gratis en centavos, o null si no hay envío gratis. */
export function freeShippingMin(settings: Pick<StoreSettings, "free_shipping_min">): number | null {
  const v = settings.free_shipping_min.trim();
  return /^\d{1,9}$/.test(v) ? Number(v) * 100 : null;
}

export function qualifiesForFreeShipping(subtotal: number, settings: Pick<StoreSettings, "free_shipping_min">) {
  const min = freeShippingMin(settings);
  return min !== null && subtotal >= min;
}

/** Los 4 dígitos del código postal (acepta 1980 o B1980XXX). */
export function postalDigits(cp: string | null | undefined): string | null {
  const m = /^(?:[A-Za-z]?)(\d{4})(?:[A-Za-z]{3})?$/.exec((cp ?? "").trim());
  return m ? m[1] : null;
}

export type ShippingQuote = {
  /** Costo en centavos (0 si es gratis). */
  cost: number;
  free: boolean;
  service: string;
  /** Plazo informado por el Correo (ej. "2 a 5 días hábiles"). */
  eta: string | null;
  source: "micorreo" | "referencia" | "retiro";
};

export const CORREO_SERVICE = "Correo Argentino · Clásico a domicilio";
