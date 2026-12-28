import { z } from "zod";
import { MAX_LINES, MAX_QTY_PER_LINE } from "@/lib/limits";

// Sin compilación dinámica (evita eval/Function: compatible con la CSP estricta).
z.config({ jitless: true });
import { PROVINCES } from "@/config/site";
import { PAYMENT_METHODS, SUPPLIER_KINDS } from "@/lib/types";

const trimmed = (max: number) => z.string().trim().max(max);
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .optional()
    .transform((v) => v ?? null);

export { MAX_LINES, MAX_QTY_PER_LINE };

export const cartItemSchema = z.object({
  variant_id: z.string().min(1).max(64),
  quantity: z.number().int().min(1).max(MAX_QTY_PER_LINE),
});

/** Métodos de entrega que ofrece el checkout. */
export const CHECKOUT_SHIPPING = ["retiro", "correo"] as const;

/** Código postal argentino: 4 dígitos o CPA (B1980XXX). */
export const POSTAL_CODE_RE = /^([A-Za-z]\d{4}[A-Za-z]{3}|\d{4})$/;

export const checkoutSchema = z
  .object({
    customer_name: trimmed(120).min(3, "Ingresá tu nombre y apellido."),
    customer_email: z.email("Ingresá un email válido.").trim().max(160),
    customer_phone: trimmed(40)
      .min(6, "Ingresá un teléfono de contacto.")
      .regex(/^[\d\s()+-]+$/, "El teléfono solo puede tener números, espacios y + ( ) -."),
    customer_dni: optionalText(20),
    shipping_method: z.enum(CHECKOUT_SHIPPING, "Elegí cómo querés recibir el pedido."),
    payment_method: z.enum(PAYMENT_METHODS, "Elegí cómo querés pagar."),
    address_street: optionalText(120),
    address_number: optionalText(20),
    address_apartment: optionalText(40),
    address_city: optionalText(80),
    address_province: optionalText(80),
    address_postal_code: optionalText(10),
    notes: optionalText(600),
    accept_terms: z.literal(true, "Tenés que aceptar los términos y condiciones."),
    items: z.array(cartItemSchema).min(1, "El carrito está vacío.").max(MAX_LINES),
  })
  .superRefine((data, ctx) => {
    if (data.shipping_method !== "correo") return;
    const required: [keyof typeof data, string][] = [
      ["address_street", "Ingresá la calle."],
      ["address_number", "Ingresá la altura (o S/N)."],
      ["address_city", "Ingresá la localidad."],
      ["address_province", "Elegí la provincia."],
      ["address_postal_code", "Ingresá el código postal."],
    ];
    for (const [field, message] of required) {
      if (!data[field]) ctx.addIssue({ code: "custom", path: [field], message });
    }
    if (data.address_province && !(PROVINCES as readonly string[]).includes(data.address_province)) {
      ctx.addIssue({ code: "custom", path: ["address_province"], message: "Provincia inválida." });
    }
    if (data.address_postal_code && !POSTAL_CODE_RE.test(data.address_postal_code)) {
      ctx.addIssue({
        code: "custom",
        path: ["address_postal_code"],
        message: "Código postal inválido (ej.: 1980 o B1980XXX).",
      });
    }
  }, {
    // Revisa la dirección aunque falten otros datos, así todos los errores aparecen
    // juntos en el primer intento y no de a tandas.
    when: (payload) => typeof payload.value === "object" && payload.value !== null,
  });

export type CheckoutInput = z.infer<typeof checkoutSchema>;

/** Une líneas repetidas de la misma variante. */
export function mergeCartItems(items: { variant_id: string; quantity: number }[]) {
  const map = new Map<string, number>();
  for (const it of items) map.set(it.variant_id, (map.get(it.variant_id) ?? 0) + it.quantity);
  return [...map.entries()].map(([variant_id, quantity]) => ({ variant_id, quantity }));
}

// ---------- Panel ----------

export const productSchema = z.object({
  name: trimmed(140).min(2, "El nombre es obligatorio."),
  slug: trimmed(80)
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Solo minúsculas, números y guiones.")
    .or(z.literal("")),
  description: trimmed(5000),
  category_id: z.string().trim().max(64).transform((v) => (v === "" ? null : v)),
  active: z.boolean(),
  featured: z.boolean(),
});
export type ProductInput = z.infer<typeof productSchema>;

export const variantSchema = z.object({
  name: trimmed(120).min(1, "Indicá el nombre de la variante (ej.: Único, Grande, Negro)."),
  sku: optionalText(60),
  price: z.number().int().min(0, "Precio inválido."),
  compare_at_price: z.number().int().min(0).nullable(),
  stock: z.number().int().min(0, "El stock no puede ser negativo.").max(100000),
  active: z.boolean(),
  weight_g: z.number().int().min(1, "Peso inválido.").max(50000, "El Correo acepta hasta 50 kg.").nullable(),
  length_cm: z.number().int().min(1, "Largo inválido.").max(200, "Máximo 200 cm por lado.").nullable(),
  width_cm: z.number().int().min(1, "Ancho inválido.").max(200, "Máximo 200 cm por lado.").nullable(),
  height_cm: z.number().int().min(1, "Alto inválido.").max(200, "Máximo 200 cm por lado.").nullable(),
});
export type VariantInput = z.infer<typeof variantSchema>;

export const categorySchema = z.object({
  name: trimmed(80).min(2, "El nombre es obligatorio."),
  slug: trimmed(80).regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Solo minúsculas, números y guiones.").or(z.literal("")),
  description: trimmed(500),
  sort_order: z.number().int().min(0).max(999),
  active: z.boolean(),
});
export type CategoryInput = z.infer<typeof categorySchema>;

export const settingsSchema = z.object({
  transfer_bank: trimmed(80),
  transfer_holder: trimmed(120),
  transfer_cuit: trimmed(20),
  transfer_cbu: trimmed(30).regex(/^(\d{22})?$/, "El CBU/CVU debe tener 22 dígitos."),
  transfer_alias: trimmed(40),
  transfer_instructions: trimmed(1000),
  contact_email: z.email("Email inválido.").or(z.literal("")),
  contact_whatsapp: trimmed(30),
  contact_instagram: trimmed(120).regex(/^(@?[A-Za-z0-9._]{1,30}|(https?:\/\/)?(www\.)?instagram\.com\/[A-Za-z0-9._]{1,30}\/?)?$/, "Instagram: escribí el usuario (ej.: @lafaustina) o el enlace del perfil."),
  pickup_address: trimmed(200),
  pickup_hours: trimmed(200),
  business_legal_name: trimmed(160),
  business_cuit: trimmed(20),
  business_address: trimmed(200),
  free_shipping_min: trimmed(12).regex(/^(\d{1,9})?$/, "Envío gratis: escribí el monto en pesos, sin puntos (ej.: 100000), o dejalo vacío."),
  receipts_whatsapp: trimmed(30).regex(/^[\d\s()+-]*$/, "WhatsApp de comprobantes: solo números, espacios y + ( ) -."),
  shipping_origin_cp: trimmed(10).regex(/^(\d{4})?$/, "Código postal de despacho: 4 dígitos (Brandsen es 1980)."),
  reco_weights: trimmed(40).regex(/^\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*$/, "Pesos: cuatro números separados por coma (precio, calidad, demora, reclamos)."),
});

// ---------- Proveedores ----------

const optionalInt = (min: number, max: number) =>
  z.number().int().min(min).max(max).nullable();

export const supplierSchema = z.object({
  name: trimmed(120).min(2, "El nombre del proveedor es obligatorio."),
  kind: z.enum(SUPPLIER_KINDS),
  shipping_cost: z.number().int().min(0).nullable(),
  commercial_terms: trimmed(1000),
  warranty: trimmed(1000),
  contact_name: trimmed(120),
  whatsapp: trimmed(40),
  email: z.email("Email inválido.").or(z.literal("")),
  city: trimmed(80),
  province: trimmed(80),
  cuit: trimmed(20),
  payment_terms: trimmed(200),
  lead_time_days: optionalInt(0, 365),
  min_order: trimmed(200),
  rating: optionalInt(1, 5),
  notes: trimmed(2000),
  active: z.boolean(),
});
export type SupplierInput = z.infer<typeof supplierSchema>;

export const offerSchema = z.object({
  supplier_id: z.string().min(1, "Elegí un proveedor.").max(64),
  variant_id: z.string().max(64).transform((v) => (v === "" ? null : v)),
  supplier_sku: optionalText(60),
  description: trimmed(300),
  cost: z.number().int().min(0, "Costo inválido."),
  min_qty: optionalInt(1, 100000),
  quality: optionalInt(1, 5),
  lead_time_days: optionalInt(0, 365),
  notes: trimmed(1000),
  finish: trimmed(200),
  material: trimmed(200),
  active: z.boolean(),
});
export type OfferInput = z.infer<typeof offerSchema>;

export const purchaseItemSchema = z.object({
  offer_id: z.string().max(64).nullable(),
  variant_id: z.string().max(64).nullable(),
  description: trimmed(300),
  qty_ordered: z.number().int().min(1, "La cantidad debe ser al menos 1.").max(100000),
  unit_cost: z.number().int().min(0, "Costo inválido."),
});
export type PurchaseItemInput = z.infer<typeof purchaseItemSchema>;

export const purchaseOrderSchema = z.object({
  shipping_cost: z.number().int().min(0).nullable(),
  expected_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  notes: trimmed(1000),
});
export type PurchaseOrderInput = z.infer<typeof purchaseOrderSchema>;

export const claimSchema = z.object({
  supplier_id: z.string().min(1).max(64),
  offer_id: z.string().max(64).nullable(),
  variant_id: z.string().max(64).nullable(),
  reason: trimmed(500).min(3, "Describí el problema."),
  qty: z.number().int().min(1).max(100000),
});
export type ClaimInput = z.infer<typeof claimSchema>;
