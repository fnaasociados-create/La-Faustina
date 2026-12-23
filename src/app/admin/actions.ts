"use server";

import { revalidatePath } from "next/cache";
import { redirect, unstable_rethrow } from "next/navigation";
import { getAdminRepo, getAuth } from "@/lib/data";
import { requireAdmin } from "@/lib/auth";
import { StoreError, type VariantCost } from "@/lib/data/types";
import { formatPrice, parsePriceToCents } from "@/lib/format";
import { diaAR } from "@/lib/caja";
import {
  categorySchema,
  claimSchema,
  purchaseItemSchema,
  purchaseOrderSchema,
  offerSchema,
  productSchema,
  settingsSchema,
  supplierSchema,
  variantSchema,
} from "@/lib/validation";
import {
  CAJA_METHODS,
  ORDER_STATUSES,
  PAYMENT_STATUSES,
  VENTA_CHANNELS,
  type CajaMethod,
  type CompraItemInput,
  type OrderStatus,
  type PaymentStatus,
  type VentaChannel,
  type VentaLocalInput,
} from "@/lib/types";
import type { ZodError } from "zod";
import { clientIp, hit, reset } from "@/lib/rate-limit";
import { assertRealImage } from "@/lib/image-check";
import { importShipmentFor } from "@/lib/checkout-flow";
import { mesActual } from "@/lib/compras";

export type ActionState = { ok?: string; error?: string; at?: number; email?: string };

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "");
const bool = (fd: FormData, k: string) => fd.get(k) === "on" || fd.get(k) === "true";

function zodMessage(e: ZodError) {
  return e.issues.map((i) => i.message).join(" ");
}

/** Ejecuta una acción administrativa: verifica sesión, captura errores y revalida la tienda. */
async function run(fn: () => Promise<string | void>): Promise<ActionState> {
  await requireAdmin();
  try {
    const ok = (await fn()) ?? "Cambios guardados.";
    revalidatePath("/", "layout");
    return { ok, at: Date.now() };
  } catch (err) {
    unstable_rethrow(err);
    if (err instanceof StoreError) return { error: err.message, at: Date.now() };
    if (err instanceof Error && err.message.startsWith("VALIDATION:")) return { error: err.message.slice(11), at: Date.now() };
    console.error("[admin]", err);
    return { error: "Ocurrió un error inesperado. Intentá nuevamente.", at: Date.now() };
  }
}

function invalid(message: string): never {
  throw new Error(`VALIDATION:${message}`);
}

// ---------- sesión ----------

export async function loginAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const email = str(fd, "email");
  const password = str(fd, "password");
  if (!email || !password) return { error: "Completá email y contraseña.", email };
  const key = `login:${await clientIp()}:${email.trim().toLowerCase()}`;
  const ipKey = `login-ip:${await clientIp()}`;
  const limited = hit(ipKey, 30, 15 * 60_000);
  const attempt = hit(key, 5, 15 * 60_000);
  if (!limited.ok || !attempt.ok) {
    const wait = Math.ceil(Math.max(limited.retryInSec, attempt.retryInSec) / 60);
    return { error: `Demasiados intentos. Probá de nuevo en ${wait} minuto${wait === 1 ? "" : "s"}.`, email };
  }
  const res = await getAuth().signIn(email, password);
  if (!res.ok) return { error: res.error, email };
  reset(key);
  // Segundo paso: código de la app del celular (o vincularla la primera vez).
  redirect((await getAuth().mfaState()) === "ok" ? "/admin" : "/admin/verificar");
}

export async function mfaVerifyAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const code = str(fd, "code").replace(/\s/g, "");
  const factorId = str(fd, "factor_id").trim() || undefined;
  if (!/^\d{6}$/.test(code)) return { error: "El código tiene 6 números." };
  const ip = await clientIp();
  const limited = hit(`mfa:${ip}`, 8, 15 * 60_000);
  if (!limited.ok) {
    const wait = Math.ceil(limited.retryInSec / 60);
    return { error: `Demasiados intentos. Probá de nuevo en ${wait} minuto${wait === 1 ? "" : "s"}.` };
  }
  const state = await getAuth().mfaState();
  if (state === "sin_sesion") redirect("/admin/login");
  const res = await getAuth().mfaVerify(code, factorId);
  if (!res.ok) return { error: res.error };
  reset(`mfa:${ip}`);
  redirect("/admin");
}

export async function logoutAction() {
  await getAuth().signOut();
  redirect("/admin/login");
}

// ---------- productos ----------

function parseProduct(fd: FormData) {
  const parsed = productSchema.safeParse({
    name: str(fd, "name"),
    slug: str(fd, "slug"),
    description: str(fd, "description"),
    category_id: str(fd, "category_id"),
    active: bool(fd, "active"),
    featured: bool(fd, "featured"),
  });
  if (!parsed.success) invalid(zodMessage(parsed.error));
  return parsed.data;
}

/** Costo privado y % de ganancia (opcionales). Vacío = sin costo cargado. */
function parseCost(fd: FormData): VariantCost | null {
  const raw = str(fd, "cost").trim();
  if (!raw) return null;
  const cost = parsePriceToCents(raw);
  if (cost === null) invalid("Costo inválido. Ejemplo: 12000 o 12.000,50");
  const m = str(fd, "margin_pct").trim().replace(",", ".");
  const margin = m ? Number(m) : null;
  if (margin !== null && (!Number.isFinite(margin) || margin < -100 || margin > 10000)) invalid("Porcentaje de ganancia inválido.");
  return { cost, margin_pct: margin === null ? null : Math.round(margin * 100) / 100 };
}

/**
 * Proveedor opcional al crear un producto: a quién se lo compramos, cómo lo
 * llama, calidad y notas internas. Su precio es el costo que cargaron arriba.
 */
function parseNewProductSupplier(fd: FormData, cost: VariantCost | null) {
  const name = str(fd, "supplier_name").trim().slice(0, 120);
  if (!name) return null;
  if (name.length < 2) invalid("Poné el nombre del proveedor.");
  if (!cost) invalid("Para guardar el proveedor, poné cuánto nos cuesta.");
  const phone = str(fd, "supplier_phone").trim().slice(0, 40);
  if (phone && !/^[\d\s()+-]*$/.test(phone)) invalid("Teléfono: solo números, espacios y + ( ) -.");
  const offer = {
    supplier_sku: "",
    description: str(fd, "their_name").trim().slice(0, 300),
    cost: cost.cost,
    min_qty: null,
    quality: optInt(fd, "quality"),
    lead_time_days: null,
    notes: str(fd, "offer_notes"),
    finish: "",
    material: "",
    active: bool(fd, "offer_active"),
  };
  const check = offerSchema.safeParse({ ...offer, supplier_id: "00000000-0000-4000-8000-000000000000", variant_id: "00000000-0000-4000-8000-000000000000" });
  if (!check.success) invalid(zodMessage(check.error));
  return { name, phone, offer };
}

/** Precio, stock y paquete del producto simple (se guardan en su única variante). */
function parseSimpleVariant(fd: FormData, name = "Único") {
  const copy = new FormData();
  for (const [k, v] of fd.entries()) copy.append(k, v);
  copy.set("name", str(fd, "variant_name") || name);
  copy.set("active", "on");
  return parseVariant(copy);
}

export async function createProductAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  let id: string | null = null;
  const res = await run(async () => {
    const product = parseProduct(fd);
    // Validamos precio, stock y proveedor antes de crear nada, así no queda un producto a medias.
    const variant = parseSimpleVariant(fd);
    const cost = parseCost(fd);
    const supplier = parseNewProductSupplier(fd, cost);
    const repo = await getAdminRepo();
    const created = await repo.createProduct(product);
    const variantId = await repo.createVariant(created.id, variant);
    if (cost) await repo.setVariantCost(variantId, cost);
    id = created.id;
    if (supplier) {
      const supplierId = await supplierByName(supplier.name, supplier.phone);
      const offer = offerSchema.safeParse({ ...supplier.offer, supplier_id: supplierId, variant_id: variantId });
      if (offer.success) await repo.createOffer(offer.data);
    }
  });
  if (id) redirect(`/admin/productos/${id}?creado=1`);
  return res;
}

export async function updateProductAction(id: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const product = parseProduct(fd);
    const variantId = str(fd, "variant_id");
    const repo = await getAdminRepo();
    // Producto simple: el mismo botón guarda precio y stock.
    if (fd.has("price")) {
      const variant = parseSimpleVariant(fd);
      const cost = parseCost(fd);
      await repo.updateProduct(id, product);
      const vid = variantId || (await repo.createVariant(id, variant));
      if (variantId) await repo.updateVariant(variantId, variant);
      await repo.setVariantCost(vid, cost);
    } else {
      await repo.updateProduct(id, product);
    }
  });
}

export async function deleteProductAction(id: string): Promise<ActionState> {
  const res = await run(async () => {
    await (await getAdminRepo()).deleteProduct(id);
  });
  if (res.ok) redirect("/admin/productos?eliminado=1");
  return res;
}

export async function deleteDemoProductsAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    if (str(fd, "confirm") !== "ELIMINAR") invalid("Escribí ELIMINAR para confirmar.");
    const n = await (await getAdminRepo()).deleteDemoProducts();
    return n ? `Se eliminaron ${n} productos DEMO.` : "No había productos DEMO.";
  });
}

// ---------- variantes ----------

function parseVariant(fd: FormData) {
  const price = parsePriceToCents(str(fd, "price"));
  if (price === null) invalid("Precio inválido. Ejemplo: 12500 o 12.500,50");
  const compareRaw = str(fd, "compare_at_price").trim();
  const compare = compareRaw ? parsePriceToCents(compareRaw) : null;
  if (compareRaw && compare === null) invalid("Precio anterior inválido.");
  const stock = Number(str(fd, "stock"));
  /** "" -> null; número -> entero (redondeado); otra cosa -> NaN (lo rechaza zod). */
  const size = (k: string) => {
    const raw = str(fd, k).trim().replace(",", ".");
    if (!raw) return null;
    const n = Number(raw);
    return Number.isFinite(n) ? Math.round(n) : NaN;
  };
  const kg = str(fd, "weight_kg").trim().replace(",", ".");
  const parsed = variantSchema.safeParse({
    name: str(fd, "name"),
    sku: str(fd, "sku"),
    price,
    compare_at_price: compare,
    stock: Number.isInteger(stock) ? stock : NaN,
    active: bool(fd, "active"),
    // El peso se carga en kilos (ej. 0,45) y se guarda en gramos.
    weight_g: kg ? (Number.isFinite(Number(kg)) ? Math.round(Number(kg) * 1000) : NaN) : null,
    length_cm: size("length_cm"),
    width_cm: size("width_cm"),
    height_cm: size("height_cm"),
  });
  if (!parsed.success) invalid(zodMessage(parsed.error));
  return parsed.data;
}

export async function createVariantAction(productId: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const repo = await getAdminRepo();
    const input = parseVariant(fd);
    // Al pasar de producto simple a "con talles", el que ya estaba cargado
    // (llamado "Único") recibe su nombre de talle/color.
    const firstId = str(fd, "first_variant_id");
    const firstName = str(fd, "first_name").trim();
    if (firstId) {
      if (!firstName) invalid("Poné el talle o color del que ya tenías cargado (ej.: L).");
      const product = await repo.getProduct(productId);
      const first = product?.variants.find((v) => v.id === firstId);
      if (first) {
        await repo.updateVariant(first.id, {
          name: firstName.slice(0, 120), sku: first.sku, price: first.price, compare_at_price: first.compare_at_price,
          stock: first.stock, active: first.active, weight_g: first.weight_g, length_cm: first.length_cm,
          width_cm: first.width_cm, height_cm: first.height_cm,
        });
      }
    }
    const cost = parseCost(fd);
    const newId = await repo.createVariant(productId, input);
    if (cost) await repo.setVariantCost(newId, cost);
    return "Talle/color agregado.";
  });
}

export async function updateVariantAction(id: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const input = parseVariant(fd);
    const cost = parseCost(fd);
    const repo = await getAdminRepo();
    await repo.updateVariant(id, input);
    await repo.setVariantCost(id, cost);
  });
}

export async function deleteVariantAction(id: string): Promise<ActionState> {
  return run(async () => {
    await (await getAdminRepo()).deleteVariant(id);
    return "Variante eliminada.";
  });
}

export async function bulkStockAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const ids = fd.getAll("variant_id").map(String);
    const updates = ids.map((id) => {
      const price = parsePriceToCents(str(fd, `price_${id}`));
      const stock = Number(str(fd, `stock_${id}`));
      if (price === null) invalid("Hay un precio inválido.");
      if (!Number.isInteger(stock) || stock < 0) invalid("Hay un stock inválido (debe ser un entero ≥ 0).");
      const changed = str(fd, `orig_${id}`) !== `${price}|${stock}`;
      return changed ? { variant_id: id, price, stock } : null;
    });
    const changed = updates.filter((u) => u !== null);
    if (!changed.length) return "No había cambios para guardar.";
    await (await getAdminRepo()).bulkUpdateStock(changed);
    return `Se actualizaron ${changed.length} variantes.`;
  });
}

// ---------- imágenes ----------

export async function uploadImageAction(productId: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const file = fd.get("image");
    if (!(file instanceof File) || file.size === 0) invalid("Elegí una imagen.");
    if (file.size > 5 * 1024 * 1024) invalid("La imagen supera los 5 MB.");
    await assertRealImage(file);
    await (await getAdminRepo()).addImage(productId, file, str(fd, "alt").slice(0, 200));
    return "Imagen subida.";
  });
}

export async function deleteImageAction(id: string): Promise<ActionState> {
  return run(async () => {
    await (await getAdminRepo()).deleteImage(id);
    return "Imagen eliminada.";
  });
}

// ---------- categorías ----------

function parseCategory(fd: FormData) {
  const parsed = categorySchema.safeParse({
    name: str(fd, "name"),
    slug: str(fd, "slug"),
    description: str(fd, "description"),
    sort_order: Number(str(fd, "sort_order") || 0),
    active: bool(fd, "active"),
  });
  if (!parsed.success) invalid(zodMessage(parsed.error));
  return parsed.data;
}

export async function createCategoryAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    await (await getAdminRepo()).createCategory(parseCategory(fd));
    return "Categoría creada.";
  });
}

export async function updateCategoryAction(id: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    await (await getAdminRepo()).updateCategory(id, parseCategory(fd));
  });
}

// ---------- pedidos ----------

export async function orderStatusAction(id: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const status = str(fd, "status") as OrderStatus;
    if (!ORDER_STATUSES.includes(status)) invalid("Estado inválido.");
    if (status === "cancelado" && str(fd, "confirm_cancel") !== "on") {
      invalid("Para cancelar, marcá la casilla de confirmación (el stock se devuelve).");
    }
    await (await getAdminRepo()).updateOrderStatus(id, status, str(fd, "note").trim().slice(0, 500) || null);
    return "Estado del pedido actualizado.";
  });
}

export async function paymentStatusAction(id: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const status = str(fd, "payment_status") as PaymentStatus;
    if (!PAYMENT_STATUSES.includes(status)) invalid("Estado de pago inválido.");
    if (status === "pagado" && str(fd, "confirm_paid") !== "on") {
      invalid("Confirmá que verificaste la acreditación en la cuenta bancaria.");
    }
    const repo = await getAdminRepo();
    await repo.setPaymentStatus(id, status, str(fd, "note").trim().slice(0, 500) || null);
    if (status === "pagado") {
      // Transferencia verificada: se carga el envío en MiCorreo (queda en Pendientes para imprimir la etiqueta).
      const order = await repo.getOrder(id);
      if (order?.shipping_method === "correo") {
        await importShipmentFor(order.public_token);
        return "Pago confirmado. Revisá en el historial si el envío quedó cargado en MiCorreo.";
      }
    }
    return "Estado de pago actualizado.";
  });
}

export async function orderNoteAction(id: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const note = str(fd, "note").trim();
    if (!note) invalid("Escribí una nota.");
    await (await getAdminRepo()).addOrderNote(id, note.slice(0, 1000));
    return "Nota agregada.";
  });
}

// ---------- configuración ----------

export async function saveSettingsAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const raw = Object.fromEntries(
      [...fd.entries()].filter(([k]) => !k.startsWith("$")).map(([k, v]) => [k, String(v)]),
    );
    raw.transfer_cbu = (raw.transfer_cbu ?? "").replace(/\D/g, "");
    const parsed = settingsSchema.safeParse(raw);
    if (!parsed.success) invalid(zodMessage(parsed.error));
    await (await getAdminRepo()).saveSettings(parsed.data);
    return "Configuración guardada.";
  });
}

// ---------- proveedores ----------

/** "" -> null; texto numérico -> entero; otra cosa -> NaN (lo rechaza zod). */
function optInt(fd: FormData, k: string): number | null {
  const raw = str(fd, k).trim();
  if (!raw) return null;
  const n = Number(raw);
  return Number.isInteger(n) ? n : NaN;
}

function parseSupplier(fd: FormData) {
  const shippingRaw = str(fd, "shipping_cost").trim();
  const shipping = shippingRaw ? parsePriceToCents(shippingRaw) : null;
  if (shippingRaw && shipping === null) invalid("Costo de envío inválido.");
  const parsed = supplierSchema.safeParse({
    name: str(fd, "name"),
    kind: str(fd, "kind") || "proveedor",
    shipping_cost: shipping,
    commercial_terms: str(fd, "commercial_terms"),
    warranty: str(fd, "warranty"),
    contact_name: str(fd, "contact_name"),
    whatsapp: str(fd, "whatsapp"),
    email: str(fd, "email").trim(),
    city: str(fd, "city"),
    province: str(fd, "province"),
    cuit: str(fd, "cuit"),
    payment_terms: str(fd, "payment_terms"),
    lead_time_days: optInt(fd, "lead_time_days"),
    min_order: str(fd, "min_order"),
    rating: optInt(fd, "rating"),
    notes: str(fd, "notes"),
    active: bool(fd, "active"),
  });
  if (!parsed.success) invalid(zodMessage(parsed.error));
  return parsed.data;
}

export async function createSupplierAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  let id: string | null = null;
  const res = await run(async () => {
    id = (await (await getAdminRepo()).createSupplier(parseSupplier(fd))).id;
  });
  if (id) redirect(`/admin/proveedores/${id}?creado=1`);
  return res;
}

export async function updateSupplierAction(id: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    await (await getAdminRepo()).updateSupplier(id, parseSupplier(fd));
  });
}

export async function deleteSupplierAction(id: string): Promise<ActionState> {
  const res = await run(async () => {
    await (await getAdminRepo()).deleteSupplier(id);
  });
  if (res.ok) redirect("/admin/proveedores?eliminado=1");
  return res;
}

function parseOffer(fd: FormData) {
  const cost = parsePriceToCents(str(fd, "cost"));
  if (cost === null) invalid("Costo inválido. Ejemplo: 8500 o 8.500,50");
  const parsed = offerSchema.safeParse({
    supplier_id: str(fd, "supplier_id"),
    variant_id: str(fd, "variant_id"),
    supplier_sku: str(fd, "supplier_sku"),
    description: str(fd, "description"),
    cost,
    min_qty: optInt(fd, "min_qty"),
    quality: optInt(fd, "quality"),
    lead_time_days: optInt(fd, "lead_time_days"),
    notes: str(fd, "notes"),
    finish: str(fd, "finish"),
    material: str(fd, "material"),
    active: bool(fd, "active"),
  });
  if (!parsed.success) invalid(zodMessage(parsed.error));
  if (!parsed.data.variant_id && !parsed.data.description) {
    invalid("Vinculá la oferta a un producto o escribí una descripción.");
  }
  return parsed.data;
}

export async function createOfferAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    await (await getAdminRepo()).createOffer(parseOffer(fd));
    return "Oferta agregada.";
  });
}

export async function updateOfferAction(id: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    await (await getAdminRepo()).updateOffer(id, parseOffer(fd));
  });
}

export async function deleteOfferAction(id: string): Promise<ActionState> {
  return run(async () => {
    await (await getAdminRepo()).deleteOffer(id);
    return "Oferta eliminada.";
  });
}

// ---------- vincular ofertas con el catálogo ----------

async function findOffer(offerId: string) {
  const offer = (await (await getAdminRepo()).listOffers()).find((o) => o.id === offerId);
  if (!offer) throw new StoreError("NOT_FOUND", "Oferta inexistente.");
  return offer;
}

function offerToInput(o: Awaited<ReturnType<typeof findOffer>>, variantId: string | null) {
  return {
    supplier_id: o.supplier_id, variant_id: variantId, supplier_sku: o.supplier_sku, description: o.description,
    cost: o.cost, min_qty: o.min_qty, quality: o.quality, lead_time_days: o.lead_time_days, notes: o.notes,
    finish: o.finish, material: o.material, active: o.active,
  };
}

export async function linkOfferAction(offerId: string, variantId: string): Promise<ActionState> {
  return run(async () => {
    const offer = await findOffer(offerId);
    await (await getAdminRepo()).updateOffer(offerId, offerToInput(offer, variantId));
    return "Oferta vinculada al producto.";
  });
}

/** Crea un producto OCULTO en la tienda a partir de una oferta sin vincular, y los vincula. */
export async function draftProductFromOfferAction(offerId: string): Promise<ActionState> {
  return run(async () => {
    const repo = await getAdminRepo();
    const offer = await findOffer(offerId);
    const name = (offer.description || `Producto de ${offer.supplier_name}`).slice(0, 140);
    const product = await repo.createProduct({ name, slug: "", description: "", category_id: null, active: false, featured: false });
    await repo.createVariant(product.id, { name: "Único", sku: null, price: 0, compare_at_price: null, stock: 0, active: true, weight_g: null, length_cm: null, width_cm: null, height_cm: null });
    const variant = (await repo.getProduct(product.id))!.variants[0];
    await repo.updateOffer(offerId, offerToInput(offer, variant.id));
    return `Producto borrador “${name}” creado (oculto en la tienda) y vinculado.`;
  });
}

// ---------- fotos y muestras de proveedores ----------

export async function uploadSupplierImageAction(supplierId: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const file = fd.get("image");
    if (!(file instanceof File) || file.size === 0) invalid("Elegí una imagen.");
    if (file.size > 5 * 1024 * 1024) invalid("La imagen supera los 5 MB.");
    await assertRealImage(file);
    const offerId = str(fd, "offer_id") || null;
    await (await getAdminRepo()).addSupplierImage(supplierId, offerId, file, str(fd, "alt").slice(0, 200));
    return "Foto subida.";
  });
}

export async function deleteSupplierImageAction(id: string): Promise<ActionState> {
  return run(async () => {
    await (await getAdminRepo()).deleteSupplierImage(id);
    return "Foto eliminada.";
  });
}

// ---------- órdenes de compra ----------

export async function addOfferToPurchaseOrderAction(offerId: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const qty = Number(str(fd, "qty"));
    if (!Number.isInteger(qty) || qty < 1) invalid("Cantidad inválida.");
    const repo = await getAdminRepo();
    const offer = await findOffer(offerId);
    const poId = await repo.draftPurchaseOrderFor(offer.supplier_id);
    await repo.addPurchaseItem(poId, {
      offer_id: offer.id,
      variant_id: offer.variant_id,
      description: offer.product_name ? `${offer.product_name} · ${offer.variant_name}` : offer.description,
      qty_ordered: qty,
      unit_cost: offer.cost,
    });
    const po = await repo.getPurchaseOrder(poId);
    return `Agregado al borrador OC #${po?.number} de ${offer.supplier_name}.`;
  });
}

export async function createPurchaseOrderAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  let id: string | null = null;
  const res = await run(async () => {
    const supplierId = str(fd, "supplier_id");
    if (!supplierId) invalid("Elegí un proveedor.");
    id = await (await getAdminRepo()).createPurchaseOrder(supplierId);
  });
  if (id) redirect(`/admin/compras/${id}`);
  return res;
}

export async function updatePurchaseOrderAction(id: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const shippingRaw = str(fd, "shipping_cost").trim();
    const shipping = shippingRaw ? parsePriceToCents(shippingRaw) : null;
    if (shippingRaw && shipping === null) invalid("Costo de envío inválido.");
    const parsed = purchaseOrderSchema.safeParse({
      shipping_cost: shipping,
      expected_date: str(fd, "expected_date") || null,
      notes: str(fd, "notes"),
    });
    if (!parsed.success) invalid(zodMessage(parsed.error));
    await (await getAdminRepo()).updatePurchaseOrder(id, parsed.data);
  });
}

export async function addPurchaseItemAction(poId: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const repo = await getAdminRepo();
    const offerId = str(fd, "offer_id") || null;
    const offer = offerId ? await findOffer(offerId) : null;
    const costRaw = str(fd, "unit_cost").trim();
    const cost = costRaw ? parsePriceToCents(costRaw) : offer?.cost ?? null;
    if (cost === null) invalid("Indicá el costo unitario.");
    const parsed = purchaseItemSchema.safeParse({
      offer_id: offerId,
      variant_id: offer?.variant_id ?? (str(fd, "variant_id") || null),
      description: str(fd, "description") || (offer ? (offer.product_name ? `${offer.product_name} · ${offer.variant_name}` : offer.description) : ""),
      qty_ordered: Number(str(fd, "qty")),
      unit_cost: cost,
    });
    if (!parsed.success) invalid(zodMessage(parsed.error));
    if (!parsed.data.description && !parsed.data.variant_id) invalid("Elegí un producto o escribí una descripción.");
    await repo.addPurchaseItem(poId, parsed.data);
    return "Producto agregado a la orden.";
  });
}

export async function updatePurchaseItemAction(itemId: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const qty = Number(str(fd, "qty"));
    const cost = parsePriceToCents(str(fd, "unit_cost"));
    if (!Number.isInteger(qty) || qty < 1) invalid("Cantidad inválida.");
    if (cost === null) invalid("Costo inválido.");
    await (await getAdminRepo()).updatePurchaseItem(itemId, qty, cost);
  });
}

export async function removePurchaseItemAction(itemId: string): Promise<ActionState> {
  return run(async () => {
    await (await getAdminRepo()).removePurchaseItem(itemId);
    return "Producto quitado.";
  });
}

export async function sendPurchaseOrderAction(id: string): Promise<ActionState> {
  return run(async () => {
    await (await getAdminRepo()).setPurchaseOrderStatus(id, "enviada");
    return "Orden marcada como enviada.";
  });
}

export async function cancelPurchaseOrderAction(id: string): Promise<ActionState> {
  return run(async () => {
    await (await getAdminRepo()).setPurchaseOrderStatus(id, "cancelada");
    return "Orden cancelada.";
  });
}

export async function receivePurchaseOrderAction(id: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const key = str(fd, "receipt_key");
    if (!/^[0-9a-f-]{36}$/i.test(key)) invalid("Formulario vencido: recargá la página.");
    const lines = fd.getAll("item_id").map(String).map((itemId) => {
      const good = Number(str(fd, `good_${itemId}`) || 0);
      const bad = Number(str(fd, `bad_${itemId}`) || 0);
      const invRaw = str(fd, `inv_${itemId}`).trim();
      const inv = invRaw ? parsePriceToCents(invRaw) : null;
      if (!Number.isInteger(good) || !Number.isInteger(bad) || good < 0 || bad < 0) invalid("Cantidades inválidas.");
      if (invRaw && inv === null) invalid("Costo facturado inválido.");
      return { item_id: itemId, qty_good: good, qty_defective: bad, invoiced_unit_cost: inv };
    });
    if (!lines.some((l) => l.qty_good || l.qty_defective || l.invoiced_unit_cost !== null)) invalid("No cargaste ninguna cantidad recibida.");
    const status = await (await getAdminRepo()).receivePurchaseOrder(id, key, lines, str(fd, "note").trim() || null);
    return status === "recibida" ? "Mercadería recibida completa. El stock ya está actualizado." : "Recepción parcial registrada. El stock ya está actualizado.";
  });
}

// ---------- stock ----------

export async function adjustStockAction(variantId: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const qty = Number(str(fd, "qty"));
    if (!Number.isInteger(qty) || qty === 0) invalid("Indicá una cantidad distinta de cero (negativa para restar).");
    const note = str(fd, "note").trim();
    if (!note) invalid("Indicá el motivo del ajuste.");
    const stock = await (await getAdminRepo()).adjustStock(variantId, qty, note);
    return `Ajuste registrado. Stock actual: ${stock}.`;
  });
}

// ---------- combos ----------

export async function setComboItemAction(comboVariantId: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const itemId = str(fd, "item_variant_id");
    if (!itemId) invalid("Elegí qué producto va en el combo.");
    const qty = Number(str(fd, "quantity") || 1);
    if (!Number.isInteger(qty) || qty < 1 || qty > 20) invalid("La cantidad va de 1 a 20.");
    await (await getAdminRepo()).setComboItem(comboVariantId, itemId, qty);
    return "Pieza guardada. El stock del combo se calcula solo.";
  });
}

export async function removeComboItemAction(id: string): Promise<ActionState> {
  return run(async () => {
    await (await getAdminRepo()).removeComboItem(id);
    return "Pieza quitada del combo.";
  });
}

// ---------- calidad ----------

export async function createClaimAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const parsed = claimSchema.safeParse({
      supplier_id: str(fd, "supplier_id"),
      offer_id: str(fd, "offer_id") || null,
      variant_id: str(fd, "variant_id") || null,
      reason: str(fd, "reason"),
      qty: Number(str(fd, "qty") || 1),
    });
    if (!parsed.success) invalid(zodMessage(parsed.error));
    await (await getAdminRepo()).createClaim(parsed.data);
    return "Reclamo registrado.";
  });
}

export async function resolveClaimAction(id: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const resolution = str(fd, "resolution").trim();
    if (!resolution) invalid("Contá cómo se resolvió.");
    await (await getAdminRepo()).resolveClaim(id, resolution);
    return "Reclamo resuelto.";
  });
}

// ---------- depósito ----------

export async function markLabelsPrintedAction(ids: string[]): Promise<ActionState> {
  return run(async () => {
    const list = Array.isArray(ids) ? ids.filter((x) => typeof x === "string").slice(0, 200) : [];
    const n = await (await getAdminRepo()).markLabelsPrinted(list);
    return `${n} etiqueta${n === 1 ? "" : "s"} marcada${n === 1 ? "" : "s"} como impresa${n === 1 ? "" : "s"}.`;
  });
}

export async function lookupPackingOrderAction(code: string) {
  await requireAdmin();
  const { parseOrderCode } = await import("@/lib/packing");
  const n = parseOrderCode(String(code ?? ""));
  if (n === null) return { error: "Eso no parece un número de pedido." } as const;
  const order = await (await getAdminRepo()).getPackingOrder(n);
  if (!order) return { error: `No existe el pedido ${code}.` } as const;
  return { order } as const;
}

export async function markPackedAction(id: string): Promise<ActionState> {
  return run(async () => {
    await (await getAdminRepo()).markPacked(id);
    return "Pedido armado y verificado.";
  });
}

export async function dispatchOrderAction(id: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    await (await getAdminRepo()).dispatchOrder(id, str(fd, "carrier"), str(fd, "tracking"));
    return "Pedido despachado.";
  });
}

// ---------- compras (un pedido = un proveedor) ----------

/** Lee hasta 3 gastos extra por unidad del formulario (ej.: Grabado $2.000). */
function parseItemExtras(fd: FormData) {
  const extras: { label: string; amount: number }[] = [];
  for (const n of [1, 2, 3]) {
    const label = str(fd, `extra_label_${n}`).trim().slice(0, 60);
    const raw = str(fd, `extra_amount_${n}`).trim();
    if (!label && !raw) continue;
    const amount = parsePriceToCents(raw);
    if (!label) invalid("Poné qué es el gasto extra (ej.: Grabado).");
    if (amount === null) invalid(`Monto inválido para "${label}".`);
    extras.push({ label, amount });
  }
  return extras;
}

/** Arma el ítem: producto nuestro (existente o nuevo), cantidad, costo y extras por unidad. */
async function buildCompraItem(fd: FormData, compra: { supplier_name: string; supplier_phone: string }): Promise<CompraItemInput> {
  const repo = await getAdminRepo();
  const qty = Number(str(fd, "qty"));
  if (!Number.isInteger(qty) || qty < 1 || qty > 100000) invalid("Cantidad inválida.");
  const unit_cost = parsePriceToCents(str(fd, "cost"));
  if (unit_cost === null) invalid("Costo inválido. Ejemplo: 12000 o 12.000,50");

  let variantId = str(fd, "variant_id");
  let productName = "";
  let salePrice: number | null = null;
  if (str(fd, "link_mode") === "nuevo") {
    const p = await createQuickProduct(fd, unit_cost);
    variantId = p.variantId;
    productName = p.name;
    salePrice = p.price;
  } else {
    if (!variantId) invalid("Elegí qué producto es, o creá uno nuevo.");
    const products = await repo.listProducts();
    const prod = products.find((x) => x.variants.some((v) => v.id === variantId));
    const v = prod?.variants.find((x) => x.id === variantId);
    if (!prod || !v) invalid("Ese producto ya no existe.");
    productName = prod.variants.length > 1 ? `${prod.name} · ${v.name}` : prod.name;
    salePrice = v.price;
  }
  return {
    variant_id: variantId,
    product_name: productName.slice(0, 160),
    supplier_name: compra.supplier_name,
    supplier_phone: compra.supplier_phone,
    qty,
    unit_cost,
    sale_price: salePrice,
    extras: parseItemExtras(fd),
  };
}

async function compraAbierta(id: string) {
  const compra = await (await getAdminRepo()).getCompra(id);
  if (!compra) invalid("Pedido de compra inexistente.");
  if (compra.status === "recibido") invalid("Este pedido ya llegó y se sumó al stock; no se puede cambiar.");
  return compra;
}

export async function createCompraAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  let id: string | null = null;
  const res = await run(async () => {
    const supplierName = str(fd, "supplier_name").trim().slice(0, 120);
    if (supplierName.length < 2) invalid("Elegí o escribí el proveedor.");
    const phone = str(fd, "supplier_phone").trim().slice(0, 40);
    if (phone && !/^[\d\s()+-]*$/.test(phone)) invalid("Teléfono: solo números, espacios y + ( ) -.");
    const supplierId = await supplierByName(supplierName, phone);
    const repo = await getAdminRepo();
    const sup = (await repo.listSuppliers()).find((x) => x.id === supplierId);
    const name = str(fd, "name").trim().slice(0, 120) || `${sup?.name ?? supplierName} – ${mesActual()}`;
    id = await repo.createCompra({ name, supplier_id: supplierId, supplier_name: sup?.name ?? supplierName, supplier_phone: phone || sup?.whatsapp || "" });
  });
  if (id) redirect(`/admin/mis-compras/${id}`);
  return res;
}

export async function updateCompraAction(id: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const repo = await getAdminRepo();
    const current = await repo.getCompra(id);
    if (!current) invalid("Pedido de compra inexistente.");
    const name = str(fd, "name").trim().slice(0, 120);
    if (!name) invalid("El pedido necesita un nombre.");
    const date = (k: string) => {
      const v = str(fd, k).trim();
      if (!v) return null;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) invalid("Fecha inválida.");
      return v;
    };
    const dm = str(fd, "delivery_method");
    // Un pedido que ya llegó queda "recibido" (no se puede deshacer la suma al stock).
    const status = current.status === "recibido" ? "recibido" : str(fd, "status") === "comprado" ? "comprado" : "armando";
    await repo.updateCompra(id, {
      name,
      status,
      note: str(fd, "note").trim().slice(0, 2000),
      delivery_method: dm === "retiro" || dm === "envio" ? dm : null,
      expected_at: date("expected_at"),
      shipped_at: date("shipped_at"),
      tracking: str(fd, "tracking").trim().slice(0, 120),
    });
  });
}

/** Llegó el pedido: suma al stock lo pedido (una sola vez) y actualiza costos con los extras. */
export async function receiveCompraAction(id: string): Promise<ActionState> {
  return run(async () => {
    const units = await (await getAdminRepo()).receiveCompra(id);
    return `Listo: se sumaron ${units} unidades al stock.`;
  });
}

export async function deleteCompraAction(id: string): Promise<ActionState> {
  const res = await run(async () => {
    await (await getAdminRepo()).deleteCompra(id);
  });
  if (res.ok) redirect("/admin/mis-compras");
  return res;
}

export async function duplicateCompraAction(id: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  let newId: string | null = null;
  const res = await run(async () => {
    const name = str(fd, "name").trim().slice(0, 120);
    if (!name) invalid("Ponele un nombre al pedido nuevo.");
    newId = await (await getAdminRepo()).duplicateCompra(id, name);
  });
  if (newId) redirect(`/admin/mis-compras/${newId}`);
  return res;
}

export async function addCompraItemAction(compraId: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const compra = await compraAbierta(compraId);
    const input = await buildCompraItem(fd, compra);
    const repo = await getAdminRepo();
    await repo.addCompraItem(compraId, input);
    if (compra.supplier_id && input.variant_id) await upsertOffer(compra.supplier_id, input.variant_id, input.unit_cost);
    return "Agregado.";
  });
}

export async function updateCompraItemAction(id: string, compraId: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const compra = await compraAbierta(compraId);
    const input = await buildCompraItem(fd, compra);
    await (await getAdminRepo()).updateCompraItem(id, input);
    if (compra.supplier_id && input.variant_id) await upsertOffer(compra.supplier_id, input.variant_id, input.unit_cost);
  });
}

/** "No se pidió" (con motivo) o volver a pedirlo. */
export async function skipCompraItemAction(id: string, compraId: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    await compraAbierta(compraId);
    const skipped = str(fd, "skipped") === "1";
    const reason = str(fd, "skip_reason").trim().slice(0, 300);
    if (skipped && !reason) invalid("Poné por qué no se pidió (ej.: el proveedor no tenía stock).");
    await (await getAdminRepo()).setCompraItemSkipped(id, skipped, reason);
  });
}

export async function deleteCompraItemAction(id: string): Promise<ActionState> {
  return run(async () => {
    await (await getAdminRepo()).deleteCompraItem(id);
    return "Quitado.";
  });
}

export async function addCompraExtraAction(compraId: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    await compraAbierta(compraId);
    const label = str(fd, "label").trim().slice(0, 80);
    if (!label) invalid("Poné qué es el gasto (ej.: Envío).");
    const amount = parsePriceToCents(str(fd, "amount"));
    if (amount === null) invalid("Monto inválido.");
    const mode = str(fd, "mode") === "unico" ? "unico" : "prorratear";
    await (await getAdminRepo()).addCompraExtra(compraId, { label, amount, mode });
    return "Gasto agregado.";
  });
}

export async function deleteCompraExtraAction(id: string, compraId: string): Promise<ActionState> {
  return run(async () => {
    await compraAbierta(compraId);
    await (await getAdminRepo()).deleteCompraExtra(id);
  });
}

export async function addCompraPagoAction(compraId: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const amount = parsePriceToCents(str(fd, "amount"));
    if (amount === null || amount <= 0) invalid("Monto inválido.");
    const d = str(fd, "paid_at").trim() || new Date().toISOString().slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) invalid("Fecha inválida.");
    await (await getAdminRepo()).addCompraPago(compraId, { amount, paid_at: d, note: str(fd, "note").trim().slice(0, 200) });
    return "Pago registrado.";
  });
}

export async function deleteCompraPagoAction(id: string): Promise<ActionState> {
  return run(async () => {
    await (await getAdminRepo()).deleteCompraPago(id);
  });
}

// ---------- proveedores de un producto (versión simple) ----------

/** Busca el proveedor por nombre (sin importar mayúsculas) o lo crea con lo mínimo. */
async function supplierByName(name: string, whatsapp: string) {
  const repo = await getAdminRepo();
  const clean = name.trim().slice(0, 120);
  if (clean.length < 2) invalid("Poné el nombre del proveedor.");
  const found = (await repo.listSuppliers()).find((s) => s.name.trim().toLowerCase() === clean.toLowerCase());
  if (found) {
    if (whatsapp && !found.whatsapp) {
      const upd = supplierSchema.safeParse({ ...found, whatsapp });
      if (upd.success) await repo.updateSupplier(found.id, upd.data);
    }
    return found.id;
  }
  const parsed = supplierSchema.safeParse({
    name: clean, kind: "proveedor", shipping_cost: null, commercial_terms: "", warranty: "", contact_name: "",
    whatsapp, email: "", city: "", province: "", cuit: "", payment_terms: "", lead_time_days: null,
    min_order: "", rating: null, notes: "", active: true,
  });
  if (!parsed.success) invalid(zodMessage(parsed.error));
  return (await repo.createSupplier(parsed.data)).id;
}

function parseSimpleOffer(fd: FormData, supplierId: string) {
  const cost = parsePriceToCents(str(fd, "cost"));
  if (cost === null) invalid("Costo inválido. Ejemplo: 8500 o 8.500,50");
  const parsed = offerSchema.safeParse({
    supplier_id: supplierId,
    variant_id: str(fd, "variant_id"),
    supplier_sku: "",
    description: str(fd, "their_name").trim().slice(0, 300),
    cost,
    min_qty: null,
    quality: optInt(fd, "quality"),
    lead_time_days: null,
    notes: str(fd, "notes"),
    finish: "",
    material: "",
    active: bool(fd, "active"),
  });
  if (!parsed.success) invalid(zodMessage(parsed.error));
  if (!parsed.data.variant_id) invalid("Falta el producto.");
  return parsed.data;
}

export async function addProductSupplierAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const phone = str(fd, "supplier_phone").trim().slice(0, 40);
    if (phone && !/^[\d\s()+-]*$/.test(phone)) invalid("Teléfono: solo números, espacios y + ( ) -.");
    const supplierId = await supplierByName(str(fd, "supplier_name"), phone);
    await (await getAdminRepo()).createOffer(parseSimpleOffer(fd, supplierId));
    return "Proveedor agregado.";
  });
}

export async function updateProductSupplierAction(offerId: string, supplierId: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    await (await getAdminRepo()).updateOffer(offerId, parseSimpleOffer(fd, supplierId));
  });
}

/** Toma el costo de ese proveedor como costo del producto (mantiene el % cargado). */
export async function useOfferCostAction(offerId: string): Promise<ActionState> {
  return run(async () => {
    const offer = await findOffer(offerId);
    if (!offer.variant_id) invalid("Esta opción no está vinculada a un producto.");
    const repo = await getAdminRepo();
    // El precio de venta NO cambia: se recalcula el % de ganancia con el costo nuevo.
    const price = offer.variant_price;
    const margin = price !== null && offer.cost > 0 ? Math.round(((price - offer.cost) / offer.cost) * 10000) / 100 : null;
    await repo.setVariantCost(offer.variant_id, { cost: offer.cost, margin_pct: margin });
    return `Ahora el costo es el de ${offer.supplier_name}. El precio de venta no cambió.`;
  });
}

/** Suma esa opción (producto + proveedor + costo) a un pedido de compra. */
export async function addOfferToCompraAction(offerId: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const compraId = str(fd, "compra_id");
    if (!compraId) invalid("Elegí a qué pedido de compra sumarlo (o creá uno en Compras).");
    const qty = Number(str(fd, "qty"));
    if (!Number.isInteger(qty) || qty < 1 || qty > 100000) invalid("Cantidad inválida.");
    const repo = await getAdminRepo();
    const offer = await findOffer(offerId);
    const supplier = (await repo.listSuppliers()).find((s) => s.id === offer.supplier_id);
    const name = offer.product_name ? `${offer.product_name}${offer.variant_name && offer.variant_name !== "Único" ? ` (${offer.variant_name})` : ""}` : offer.description;
    const compra = await repo.getCompra(compraId);
    if (!compra || compra.status === "recibido") invalid("Ese pedido de compra ya llegó; elegí otro.");
    if (compra.supplier_id && compra.supplier_id !== offer.supplier_id) invalid(`Ese pedido es de ${compra.supplier_name}: cada pedido es de un solo proveedor.`);
    await repo.addCompraItem(compraId, {
      extras: [],
      variant_id: offer.variant_id,
      product_name: name.slice(0, 160),
      supplier_name: offer.supplier_name,
      supplier_phone: supplier?.whatsapp ?? "",
      qty,
      unit_cost: offer.cost,
      sale_price: offer.variant_price,
    });
    return "Sumado al pedido de compra.";
  });
}


/**
 * Crea un producto nuestro desde Compras o Proveedores (nombre, categoría o
 * categoría nueva, precio de venta). Queda oculto hasta que le suban foto.
 */
async function createQuickProduct(fd: FormData, cost: number | null) {
  const repo = await getAdminRepo();
  const name = str(fd, "our_name").trim();
  if (name.length < 2) invalid("Poné el nombre con el que lo vendemos (ej.: Mate criollo).");
  const price = parsePriceToCents(str(fd, "our_price"));
  if (price === null) invalid("Poné el precio de venta. Ejemplo: 25000");

  let categoryId = str(fd, "category_id");
  if (categoryId === "__nueva") {
    const newCat = str(fd, "new_category").trim();
    if (newCat.length < 2) invalid("Escribí el nombre de la categoría nueva.");
    const existing = (await repo.listCategories()).find((c) => c.name.trim().toLowerCase() === newCat.toLowerCase());
    if (existing) categoryId = existing.id;
    else {
      const cat = categorySchema.safeParse({ name: newCat, slug: "", description: "", sort_order: 0, active: true });
      if (!cat.success) invalid(zodMessage(cat.error));
      categoryId = (await repo.createCategory(cat.data)).id;
    }
  }

  const product = productSchema.safeParse({ name, slug: "", description: "", category_id: categoryId, active: false, featured: false });
  if (!product.success) invalid(zodMessage(product.error));
  const variant = variantSchema.safeParse({
    name: "Único", sku: "", price, compare_at_price: null, stock: 0, active: true,
    weight_g: null, length_cm: null, width_cm: null, height_cm: null,
  });
  if (!variant.success) invalid(zodMessage(variant.error));
  const p = await repo.createProduct(product.data);
  const variantId = await repo.createVariant(p.id, variant.data);
  if (cost !== null) {
    await repo.setVariantCost(variantId, { cost, margin_pct: cost > 0 ? Math.round(((price - cost) / cost) * 10000) / 100 : null });
  }
  return { productId: p.id, variantId, name: p.name, price };
}

/** Guarda/actualiza "este proveedor nos vende este producto a $X" (para Comparar precios). */
async function upsertOffer(supplierId: string, variantId: string, cost: number, theirName = "") {
  const repo = await getAdminRepo();
  const existing = (await repo.listOffers()).find((o) => o.supplier_id === supplierId && o.variant_id === variantId);
  const base = existing
    ? { ...existing, cost, active: true }
    : { supplier_id: supplierId, variant_id: variantId, supplier_sku: "", description: theirName, cost, min_qty: null, quality: null, lead_time_days: null, notes: "", finish: "", material: "", active: true };
  const parsed = offerSchema.safeParse(base);
  if (!parsed.success) return;
  if (existing) await repo.updateOffer(existing.id, parsed.data);
  else await repo.createOffer(parsed.data);
}

/**
 * Desde el proveedor: "él lo llama Mate coco, para nosotros es el Mate criollo".
 * Se vincula a un producto nuestro o se crea uno nuevo (y su categoría) en el momento.
 */
export async function addSupplierProductAction(supplierId: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const repo = await getAdminRepo();
    const theirName = str(fd, "their_name").trim().slice(0, 300);
    if (!theirName) invalid("Poné cómo lo llama el proveedor (ej.: Mate coco).");
    const cost = parsePriceToCents(str(fd, "cost"));
    if (cost === null) invalid("Costo inválido. Ejemplo: 8500 o 8.500,50");

    let variantId = str(fd, "variant_id");
    let created: { id: string; name: string } | null = null;

    if (str(fd, "link_mode") === "nuevo") {
      const p = await createQuickProduct(fd, cost);
      variantId = p.variantId;
      created = { id: p.productId, name: p.name };
    } else if (!variantId) {
      invalid("Elegí qué producto nuestro es, o creá uno nuevo.");
    }

    const offer = offerSchema.safeParse({
      supplier_id: supplierId, variant_id: variantId, supplier_sku: "", description: theirName, cost,
      min_qty: null, quality: optInt(fd, "quality"), lead_time_days: null, notes: str(fd, "notes"),
      finish: "", material: "", active: bool(fd, "active"),
    });
    if (!offer.success) invalid(zodMessage(offer.error));
    await repo.createOffer(offer.data);
    return created
      ? `Listo. Creamos "${created.name}" (oculto en la tienda hasta que le subas foto y lo publiques).`
      : "Producto agregado al proveedor.";
  });
}

/** Publicar / ocultar desde la lista, sin entrar al producto. */
export async function togglePublishAction(productId: string): Promise<void> {
  await run(async () => {
    const repo = await getAdminRepo();
    const p = await repo.getProduct(productId);
    if (!p) invalid("Producto inexistente.");
    const parsed = productSchema.safeParse({
      name: p.name, slug: p.slug, description: p.description, category_id: p.category_id ?? "", active: !p.active, featured: p.featured,
    });
    if (!parsed.success) invalid(zodMessage(parsed.error));
    await repo.updateProduct(productId, parsed.data);
  });
}

// ---------- ventas en local, gastos y caja ----------

function fecha(fd: FormData, k: string) {
  const d = str(fd, k).trim() || diaAR(new Date());
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || Number.isNaN(Date.parse(d))) invalid("Fecha inválida.");
  return d;
}

function medio(fd: FormData): CajaMethod {
  const m = str(fd, "payment_method");
  if (!(CAJA_METHODS as readonly string[]).includes(m)) invalid("Elegí cómo se cobró o se pagó.");
  return m as CajaMethod;
}

/** Lee las líneas de la venta (vienen en JSON desde el formulario). */
function lineasVenta(raw: string): VentaLocalInput["items"] {
  let rows: unknown;
  try {
    rows = JSON.parse(raw || "[]");
  } catch {
    invalid("No se pudieron leer los productos. Recargá la página.");
  }
  if (!Array.isArray(rows) || !rows.length) invalid("Agregá al menos un producto.");
  if (rows.length > 50) invalid("Máximo 50 productos por venta.");
  return rows.map((r, n) => {
    const row = (r ?? {}) as { variant_id?: unknown; qty?: unknown; price?: unknown; gift?: unknown };
    const variant_id = typeof row.variant_id === "string" ? row.variant_id.trim() : "";
    if (!variant_id || variant_id.length > 64) invalid(`Elegí el producto de la línea ${n + 1}.`);
    const qty = Number(row.qty);
    if (!Number.isInteger(qty) || qty < 1 || qty > 1000) invalid(`Cantidad inválida en la línea ${n + 1}.`);
    const gift = row.gift === true;
    const price = gift ? 0 : parsePriceToCents(String(row.price ?? ""));
    if (price === null || price > 1_000_000_000) invalid(`Precio inválido en la línea ${n + 1}. Ejemplo: 17500 o 17.500`);
    return { variant_id, qty, unit_price: price, gift };
  });
}

export async function createVentaLocalAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const channel = str(fd, "channel") || "local";
    if (!(VENTA_CHANNELS as readonly string[]).includes(channel)) invalid("Canal inválido.");
    const rawDiscount = str(fd, "discount").trim();
    const discount = rawDiscount ? parsePriceToCents(rawDiscount) : 0;
    if (discount === null) invalid("Descuento inválido. Ejemplo: 1500 o 1.500");
    const res = await (await getAdminRepo()).createVentaLocal({
      client_key: str(fd, "client_key"),
      sold_on: fecha(fd, "sold_on"),
      channel: channel as VentaChannel,
      payment_method: medio(fd),
      customer: str(fd, "customer").trim().slice(0, 120),
      customer_phone: str(fd, "customer_phone").replace(/[^0-9+() -]/g, "").slice(0, 40),
      note: str(fd, "note").trim().slice(0, 300),
      discount,
      items: lineasVenta(str(fd, "items")),
    });
    return res.repeated
      ? `Esta venta ya estaba registrada (#${res.number}).`
      : `Venta #${res.number} registrada por ${formatPrice(res.total)}. Ya se descontó del stock.`;
  });
}

export async function anularVentaLocalAction(id: string): Promise<ActionState> {
  return run(async () => {
    await (await getAdminRepo()).anularVentaLocal(id, "Anulada desde el panel");
    return "Venta anulada. Los productos volvieron al stock.";
  });
}

export async function createGastoAction(_prev: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const detail = str(fd, "detail").trim().slice(0, 160);
    if (!detail) invalid("Poné qué se pagó (ej.: bolsas).");
    const amount = parsePriceToCents(str(fd, "amount"));
    if (amount === null || amount <= 0) invalid("Monto inválido. Ejemplo: 20900 o 20.900");
    await (await getAdminRepo()).createGasto({ spent_on: fecha(fd, "spent_on"), detail, amount, payment_method: medio(fd) });
    return "Gasto registrado.";
  });
}

export async function deleteGastoAction(id: string): Promise<ActionState> {
  return run(async () => {
    await (await getAdminRepo()).deleteGasto(id);
    return "Gasto borrado.";
  });
}
