/**
 * Backend local para el modo DEMO: guarda todo en un archivo JSON.
 *
 * Replica las mismas reglas que las funciones SQL de Supabase
 * (precios recalculados en el servidor, reserva de stock, devolución de
 * stock al cancelar, historial de eventos). No está pensado para producción.
 */
import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, writeFile, unlink } from "node:fs/promises";
import path from "node:path";
import {
  EMPTY_SETTINGS,
  type Category,
  type Order,
  type OrderEvent,
  type OrderItem,
  type Product,
  type ProductImage,
  type StoreSettings,
  type Variant,
  type ComboItem,
  type OfferWithContext,
  type PriceHistoryEntry,
  type Supplier,
  type SupplierOffer,
  type MovementKind,
  type PurchaseOrderStatus,
  type PurchaseOrderSummary,
  type QualityClaim,
  type StockMovement,
  type SupplierImage,
  type ServerOrder,
  Compra,
  CompraDetail,
  CompraExtra,
  CompraItem,
  CompraPago,
  CompraSummary,
  CAJA_METHODS,
  VENTA_CHANNELS,
  type Gasto,
  type VentaLocal,
  type VentaLocalItem,
} from "@/lib/types";
import { diaAR, diaSiguiente, medioPagoProveedor } from "@/lib/caja";
import { calcCompra, resumenCompra } from "@/lib/compras";
import { qualifiesForFreeShipping } from "@/lib/shipping";
import { StoreError, type AdminRepository, type StoreRepository, type VariantCost } from "@/lib/data/types";
import { buildCard, matchesSearch, productSearchText, sortCards } from "@/lib/data/shared";
import { mergeCartItems } from "@/lib/validation";
import { assertPaymentChange, assertStatusChange } from "@/lib/orders";
import { normalizeSearch, slugify } from "@/lib/format";
import { variantBarcode } from "@/lib/packing";
import { seedCategories, seedOffers, seedProducts, seedSuppliers, seedVariants } from "./seed";
import { HORAS_PARA_PAGAR } from "@/config/pagos";

type DemoData = {
  version: 1;
  categories: Category[];
  products: Product[];
  variants: Variant[];
  images: ProductImage[];
  orders: Order[];
  order_items: OrderItem[];
  order_events: OrderEvent[];
  settings: StoreSettings;
  next_order_number: number;
  suppliers: Supplier[];
  supplier_offers: SupplierOffer[];
  supplier_price_history: PriceHistoryEntry[];
  stock_movements: (StockMovement & { idempotency_key: string })[];
  supplier_images: (SupplierImage & { path: string })[];
  purchase_orders: DemoPO[];
  purchase_order_items: DemoPOItem[];
  purchase_receipts: { id: string; purchase_order_id: string; receipt_key: string; note: string | null; actor_email: string | null; created_at: string }[];
  quality_claims: QualityClaim[];
  next_po_number: number;
  variant_costs?: Record<string, VariantCost>;
  compras?: Compra[];
  compra_items?: CompraItem[];
  compra_extras?: CompraExtra[];
  compra_pagos?: CompraPago[];
  ventas_locales?: (Omit<VentaLocal, "items"> & { client_key: string })[];
  venta_local_items?: VentaLocalItem[];
  gastos?: Gasto[];
  next_venta_local_number?: number;
  combo_items?: { id: string; combo_variant_id: string; item_variant_id: string; quantity: number; created_at: string }[];
};

type DemoPO = {
  id: string;
  number: number;
  supplier_id: string;
  status: PurchaseOrderStatus;
  shipping_cost: number | null;
  expected_date: string | null;
  notes: string;
  sent_at: string | null;
  received_at: string | null;
  created_by_email: string | null;
  created_at: string;
};

type DemoPOItem = {
  id: string;
  purchase_order_id: string;
  offer_id: string | null;
  variant_id: string | null;
  description: string;
  qty_ordered: number;
  unit_cost: number;
  qty_received: number;
  qty_defective: number;
  invoiced_unit_cost: number | null;
};

function initialData(): DemoData {
  return {
    version: 1,
    categories: structuredClone(seedCategories),
    products: structuredClone(seedProducts),
    variants: structuredClone(seedVariants),
    images: [],
    orders: [],
    order_items: [],
    order_events: [],
    settings: { ...EMPTY_SETTINGS },
    next_order_number: 1001,
    suppliers: structuredClone(seedSuppliers),
    supplier_offers: structuredClone(seedOffers),
    supplier_price_history: seedOffers.map((o) => ({
      id: `hist-${o.id}`,
      offer_id: o.id,
      cost: o.cost,
      recorded_at: o.created_at,
      actor_email: null,
    })),
    stock_movements: seedVariants
      .filter((v) => v.stock > 0)
      .map((v) => ({
        id: `mov-inicial-${v.id}`,
        variant_id: v.id,
        qty: v.stock,
        kind: "inicial" as const,
        ref_type: null,
        ref_id: null,
        note: "Stock inicial (DEMO)",
        stock_after: v.stock,
        actor_email: null,
        created_at: "2026-11-18T12:00:00.000Z",
        idempotency_key: `inicial:${v.id}`,
      })),
    supplier_images: [],
    purchase_orders: [],
    purchase_order_items: [],
    purchase_receipts: [],
    quality_claims: [],
    next_po_number: 1,
  };
}

export const ALLOWED_IMAGE_TYPES: Record<string, string> = {
  "image/webp": "webp",
  "image/jpeg": "jpg",
  "image/png": "png",
};

/** Pedidos de compra guardados antes de los campos nuevos. */
function normCompra(c: Compra): Compra {
  return {
    ...c,
    received_at: c.received_at ?? null,
    supplier_id: c.supplier_id ?? null,
    supplier_name: c.supplier_name ?? "",
    supplier_phone: c.supplier_phone ?? "",
    delivery_method: c.delivery_method ?? null,
    expected_at: c.expected_at ?? null,
    shipped_at: c.shipped_at ?? null,
    tracking: c.tracking ?? "",
  };
}
function normItem(i: CompraItem): CompraItem {
  return { ...i, variant_id: i.variant_id ?? null, skipped: i.skipped ?? false, skip_reason: i.skip_reason ?? "", extras: i.extras ?? [] };
}

export function createDemoRepos(opts: { dir: string; getActorEmail: () => Promise<string | null> }) {
  const file = path.join(opts.dir, "demo-db.json");
  const uploads = path.join(opts.dir, "uploads");
  let queue: Promise<unknown> = Promise.resolve();

  async function load(): Promise<DemoData> {
    try {
      const data = JSON.parse(await readFile(file, "utf8")) as DemoData;
      // Archivos creados antes de existir proveedores.
      data.suppliers ??= structuredClone(seedSuppliers);
      data.supplier_offers ??= structuredClone(seedOffers);
      data.supplier_price_history ??= [];
      data.stock_movements ??= [];
      data.supplier_images ??= [];
      data.purchase_orders ??= [];
      data.purchase_order_items ??= [];
      data.purchase_receipts ??= [];
      data.quality_claims ??= [];
      data.next_po_number ??= 1;
      for (const sup of data.suppliers) {
        sup.kind ??= "proveedor";
        sup.shipping_cost ??= null;
        sup.commercial_terms ??= "";
        sup.warranty ??= "";
      }
      for (const o of data.supplier_offers) {
        o.finish ??= "";
        o.material ??= "";
      }
      for (const v of data.variants) {
        v.weight_g ??= null;
        v.length_cm ??= null;
        v.width_cm ??= null;
        v.height_cm ??= null;
      }
      for (const o of data.orders) {
        o.shipping_service ??= null;
        o.mp_payment_id ??= null;
        o.shipping_imported_at ??= null;
      }
      return data;
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== "ENOENT") throw err;
      const data = initialData();
      await save(data);
      return data;
    }
  }

  async function save(data: DemoData) {
    await mkdir(opts.dir, { recursive: true });
    const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
    await writeFile(tmp, JSON.stringify(data, null, 2));
    await rename(tmp, file);
  }

  /** Lectura (serializada con las escrituras para evitar leer un estado intermedio). */
  function read<T>(fn: (d: DemoData) => T | Promise<T>): Promise<T> {
    const run = queue.then(async () => fn(await load()));
    queue = run.catch(() => undefined);
    return run;
  }

  /** Escritura transaccional: si fn lanza, no se guarda nada. */
  function write<T>(fn: (d: DemoData) => T | Promise<T>): Promise<T> {
    const run = queue.then(async () => {
      const data = await load();
      const result = await fn(data);
      await save(data);
      return result;
    });
    queue = run.catch(() => undefined);
    return run;
  }

  const nowIso = () => new Date().toISOString();
  const catOf = (d: DemoData, p: Product) => d.categories.find((c) => c.id === p.category_id) ?? null;
  const isVisible = (d: DemoData, p: Product) => {
    const c = catOf(d, p);
    return p.active && (!c || c.active);
  };

  function uniqueSlug(d: DemoData, list: { slug: string; id: string }[], base: string, selfId?: string) {
    const root = base || "item";
    let slug = root;
    for (let i = 2; list.some((x) => x.slug === slug && x.id !== selfId); i++) slug = `${root}-${i}`;
    return slug;
  }

  function offerContext(d: DemoData, o: SupplierOffer): OfferWithContext {
    const sup = d.suppliers.find((x) => x.id === o.supplier_id);
    const v = o.variant_id ? d.variants.find((x) => x.id === o.variant_id) : undefined;
    const p = v ? d.products.find((x) => x.id === v.product_id) : undefined;
    return {
      ...o,
      supplier_name: sup?.name ?? "",
      supplier_active: sup?.active ?? false,
      supplier_lead_time_days: sup?.lead_time_days ?? null,
      supplier_shipping_cost: sup?.shipping_cost ?? null,
      claims_count: d.quality_claims.filter((c) => c.offer_id === o.id).length,
      product_id: p?.id ?? null,
      product_name: p?.name ?? null,
      category_id: p?.category_id ?? null,
      variant_name: v?.name ?? null,
      variant_price: v?.price ?? null,
    };
  }

  function recordCost(d: DemoData, offerId: string, cost: number, actor: string | null) {
    d.supplier_price_history.push({ id: randomUUID(), offer_id: offerId, cost, recorded_at: nowIso(), actor_email: actor });
  }

  /** Única vía para cambiar stock. Idempotente por clave (nunca descuenta dos veces). */
  function applyMovement(
    d: DemoData,
    m: { variantId: string; qty: number; kind: MovementKind; refType?: string | null; refId?: string | null; key: string; note?: string | null; actor: string | null },
  ): number {
    const v = d.variants.find((x) => x.id === m.variantId);
    if (!v) throw new StoreError("NOT_FOUND", "Variante inexistente.");
    // Un combo no tiene stock propio: el movimiento va a cada pieza (misma regla que en SQL).
    const pieces = comboPieces(d, v.id);
    if (pieces.length) {
      const comboName = d.products.find((x) => x.id === v.product_id)?.name ?? "";
      const note = ["Combo: " + comboName, m.note?.trim() || null].filter(Boolean).join(" · ").slice(0, 300);
      for (const piece of [...pieces].sort((a, b) => a.item_variant_id.localeCompare(b.item_variant_id))) {
        applyMovement(d, { ...m, variantId: piece.item_variant_id, qty: m.qty * piece.quantity, key: `${m.key}:pieza:${piece.item_variant_id}`, note });
      }
      return v.stock;
    }
    if (d.stock_movements.some((x) => x.idempotency_key === m.key)) return v.stock;
    if (m.qty === 0) return v.stock;
    if (v.stock + m.qty < 0) {
      const p = d.products.find((x) => x.id === v.product_id);
      throw new StoreError("INSUFFICIENT_STOCK", `No hay stock suficiente de: ${p?.name ?? ""} (${v.name}).`);
    }
    v.stock += m.qty;
    d.stock_movements.push({
      id: randomUUID(),
      variant_id: v.id,
      qty: m.qty,
      kind: m.kind,
      ref_type: m.refType ?? null,
      ref_id: m.refId ?? null,
      note: m.note ?? null,
      stock_after: v.stock,
      actor_email: m.actor,
      created_at: nowIso(),
      idempotency_key: m.key,
    });
    refreshCombos(d);
    return v.stock;
  }

  /** Piezas de un combo (solo las que siguen existiendo). */
  function comboPieces(d: DemoData, comboVariantId: string) {
    return (d.combo_items ?? []).filter(
      (c) => c.combo_variant_id === comboVariantId && d.variants.some((x) => x.id === c.item_variant_id),
    );
  }

  /** Stock de cada combo = cuántos se pueden armar con lo que hay de cada pieza. */
  function refreshCombos(d: DemoData) {
    const before = new Set((d.combo_items ?? []).map((c) => c.combo_variant_id));
    d.combo_items = (d.combo_items ?? []).filter(
      (c) => d.variants.some((x) => x.id === c.combo_variant_id) && d.variants.some((x) => x.id === c.item_variant_id),
    );
    for (const comboId of new Set(d.combo_items.map((c) => c.combo_variant_id))) {
      const combo = d.variants.find((x) => x.id === comboId)!;
      combo.stock = Math.min(
        ...comboPieces(d, comboId).map((c) => Math.floor((d.variants.find((x) => x.id === c.item_variant_id)?.stock ?? 0) / c.quantity)),
      );
    }
    // Un combo que se quedó sin piezas (se borraron) queda sin stock, igual que en SQL.
    for (const comboId of before) {
      const combo = d.variants.find((x) => x.id === comboId);
      if (combo && !d.combo_items.some((c) => c.combo_variant_id === comboId)) combo.stock = 0;
    }
  }

  const isCombo = (d: DemoData, variantId: string) => (d.combo_items ?? []).some((c) => c.combo_variant_id === variantId);

  const UNPAID_LIMIT = 3;
  const EXPIRE_HOURS = HORAS_PARA_PAGAR;
  const digits = (x: string) => x.replace(/\D/g, "");

  /** Cancela pedidos impagos vencidos (misma regla que cancel_expired_orders en SQL). */
  function expireOrders(d: DemoData): number {
    const limit = Date.now() - EXPIRE_HOURS * 3600_000;
    let n = 0;
    for (const o of d.orders) {
      if (o.payment_status !== "pendiente" || o.status !== "nuevo" || Date.parse(o.created_at) >= limit) continue;
      for (const it of d.order_items.filter((i) => i.order_id === o.id)) {
        if (it.variant_id && d.variants.some((v) => v.id === it.variant_id)) {
          applyMovement(d, { variantId: it.variant_id, qty: it.quantity, kind: "cancelacion", refType: "order", refId: o.id, key: `cancelacion:${o.id}:${it.variant_id}`, note: "Vencido sin pago", actor: "sistema" });
        }
      }
      addEvent(d, { order_id: o.id, type: "estado", from_value: o.status, to_value: "cancelado", note: `Cancelado automáticamente: sin pago en ${EXPIRE_HOURS} h`, actor_email: "sistema" });
      o.status = "cancelado";
      o.updated_at = nowIso();
      n++;
    }
    return n;
  }

  /** Antes de leer pedidos o stock, aplica los vencimientos pendientes. */
  async function withExpiry() {
    await write((d) => {
      expireOrders(d);
    });
  }

  function poSummary(d: DemoData, po: DemoPO): PurchaseOrderSummary {
    const items = d.purchase_order_items.filter((i) => i.purchase_order_id === po.id);
    return {
      ...po,
      supplier_name: d.suppliers.find((s) => s.id === po.supplier_id)?.name ?? "",
      items_count: items.length,
      units: items.reduce((n, i) => n + i.qty_ordered, 0),
      total: items.reduce((n, i) => n + i.qty_ordered * i.unit_cost, 0) + (po.shipping_cost ?? 0),
    };
  }

  function addEvent(d: DemoData, e: Omit<OrderEvent, "id" | "created_at">) {
    d.order_events.push({ ...e, id: randomUUID(), created_at: nowIso() });
  }

  const store: StoreRepository = {
    // Solo las categorías con al menos un producto visible, para no mostrar secciones vacías.
    listCategories: () =>
      read((d) =>
        d.categories
          .filter((c) => c.active && d.products.some((p) => p.category_id === c.id && isVisible(d, p)))
          .sort((a, b) => a.sort_order - b.sort_order),
      ),

    getCategoryBySlug: (slug) => read((d) => d.categories.find((c) => c.slug === slug && c.active) ?? null),

    listProducts: (query) =>
      read((d) => {
        let products = d.products.filter((p) => isVisible(d, p));
        if (query.categorySlug) {
          const cat = d.categories.find((c) => c.slug === query.categorySlug);
          products = products.filter((p) => cat && p.category_id === cat.id);
        }
        if (query.featured) products = products.filter((p) => p.featured);
        if (query.q) {
          products = products.filter((p) => matchesSearch(productSearchText(p, catOf(d, p)?.name), query.q!));
        }
        const cards = products.map((p) =>
          buildCard(
            p,
            catOf(d, p),
            d.variants.filter((v) => v.product_id === p.id),
            d.images.filter((i) => i.product_id === p.id),
          ),
        );
        const created = new Map(products.map((p) => [p.id, p.created_at]));
        const sorted = sortCards(cards, query.sort, created);
        return query.limit ? sorted.slice(0, query.limit) : sorted;
      }),

    getProductBySlug: (slug) =>
      read((d) => {
        const p = d.products.find((x) => x.slug === slug);
        if (!p || !isVisible(d, p)) return null;
        return {
          ...p,
          category: catOf(d, p),
          variants: d.variants
            .filter((v) => v.product_id === p.id && v.active)
            .sort((a, b) => a.sort_order - b.sort_order),
          images: d.images.filter((i) => i.product_id === p.id).sort((a, b) => a.sort_order - b.sort_order),
        };
      }),

    getCartVariants: (ids) =>
      read((d) =>
        d.variants
          .filter((v) => ids.includes(v.id))
          .map((v) => {
            const p = d.products.find((x) => x.id === v.product_id)!;
            const img = d.images.filter((i) => i.product_id === p.id).sort((a, b) => a.sort_order - b.sort_order)[0];
            return {
              variant_id: v.id,
              product_id: p.id,
              product_slug: p.slug,
              product_name: p.name,
              variant_name: v.name,
              price: v.price,
              stock: v.stock,
              available: v.active && isVisible(d, p),
              image_url: img?.url ?? null,
              weight_g: v.weight_g,
              length_cm: v.length_cm,
              width_cm: v.width_cm,
              height_cm: v.height_cm,
            };
          }),
      ),

    createOrder: (input) =>
      write((d) => {
        expireOrders(d);
        const open = d.orders.filter(
          (o) =>
            o.payment_status === "pendiente" &&
            o.status !== "cancelado" &&
            o.status !== "entregado" &&
            (o.customer_email.toLowerCase() === input.customer_email.trim().toLowerCase() || digits(o.customer_phone) === digits(input.customer_phone)),
        ).length;
        if (open >= UNPAID_LIMIT) {
          throw new StoreError(
            "INVALID_ORDER",
            "Ya tenés 3 pedidos pendientes de pago. Completá o cancelá alguno antes de hacer otro (escribinos si necesitás ayuda).",
          );
        }
        const lines = mergeCartItems(input.items).sort((a, b) => a.variant_id.localeCompare(b.variant_id));
        const items: Omit<OrderItem, "id" | "order_id">[] = [];
        for (const line of lines) {
          const v = d.variants.find((x) => x.id === line.variant_id);
          const p = v && d.products.find((x) => x.id === v.product_id);
          if (!v || !p || !v.active || !isVisible(d, p)) {
            throw new StoreError("VARIANT_UNAVAILABLE", "Uno de los productos del carrito ya no está disponible.");
          }
          if (v.stock < line.quantity) {
            throw new StoreError("INSUFFICIENT_STOCK", `No hay stock suficiente de: ${p.name} (${v.name}).`);
          }
          items.push({
            product_id: p.id,
            variant_id: v.id,
            product_name: p.name,
            variant_name: v.name,
            sku: v.sku,
            unit_price: v.price,
            quantity: line.quantity,
            line_total: v.price * line.quantity,
          });
        }

        const subtotal = items.reduce((s, i) => s + i.line_total, 0);
        const isPickup = input.shipping_method === "retiro";
        const settings = { ...EMPTY_SETTINGS, ...d.settings };
        const shipping = isPickup || qualifiesForFreeShipping(subtotal, settings) ? 0 : Math.max(0, Math.round(input.shipping_cost));
        const order: Order = {
          id: randomUUID(),
          number: d.next_order_number++,
          public_token: randomUUID(),
          status: "nuevo",
          payment_status: "pendiente",
          payment_method: input.payment_method,
          shipping_method: input.shipping_method,
          customer_name: input.customer_name,
          customer_email: input.customer_email.toLowerCase(),
          customer_phone: input.customer_phone,
          customer_dni: input.customer_dni,
          address_street: isPickup ? null : input.address_street,
          address_number: isPickup ? null : input.address_number,
          address_apartment: isPickup ? null : input.address_apartment,
          address_city: isPickup ? null : input.address_city,
          address_province: isPickup ? null : input.address_province,
          address_postal_code: isPickup ? null : input.address_postal_code,
          notes: input.notes,
          subtotal,
          shipping_cost: shipping,
          total: subtotal + shipping,
          created_at: nowIso(),
          updated_at: nowIso(),
          label_printed_at: null,
          packed_at: null,
          packed_by_email: null,
          carrier: null,
          tracking_number: null,
          dispatched_at: null,
          shipping_service: isPickup ? null : input.shipping_service,
          mp_payment_id: null,
          shipping_imported_at: null,
        };
        d.orders.push(order);
        // Todo validado: reservamos stock en el libro de movimientos.
        for (const line of lines) {
          applyMovement(d, { variantId: line.variant_id, qty: -line.quantity, kind: "venta", refType: "order", refId: order.id, key: `venta:${order.id}:${line.variant_id}`, actor: null });
        }
        for (const it of items) d.order_items.push({ ...it, id: randomUUID(), order_id: order.id });
        addEvent(d, { order_id: order.id, type: "creado", from_value: null, to_value: "nuevo", note: null, actor_email: null });
        return { number: order.number, public_token: order.public_token };
      }),

    getPublicOrder: async (token) => {
      await withExpiry();
      return read((d) => {
        const o = d.orders.find((x) => x.public_token === token);
        if (!o) return null;
        return {
          number: o.number,
          status: o.status,
          payment_status: o.payment_status,
          payment_method: o.payment_method,
          shipping_method: o.shipping_method,
          customer_name: o.customer_name,
          address_city: o.address_city,
          address_province: o.address_province,
          subtotal: o.subtotal,
          shipping_cost: o.shipping_cost,
          total: o.total,
          created_at: o.created_at,
          carrier: o.carrier ?? null,
          tracking_number: o.tracking_number ?? null,
          items: d.order_items
            .filter((i) => i.order_id === o.id)
            .map(({ product_name, variant_name, unit_price, quantity, line_total }) => ({
              product_name,
              variant_name,
              unit_price,
              quantity,
              line_total,
            })),
        };
      });
    },

    getSettings: () => read((d) => ({ ...EMPTY_SETTINGS, ...d.settings })),

    serverGetOrder: (token) =>
      read((d): ServerOrder | null => {
        const o = d.orders.find((x) => x.public_token === token);
        if (!o) return null;
        return {
          ...o,
          items: d.order_items
            .filter((i) => i.order_id === o.id)
            .map((i) => {
              const v = d.variants.find((x) => x.id === i.variant_id);
              return {
                product_name: i.product_name, variant_name: i.variant_name, sku: i.sku, unit_price: i.unit_price,
                quantity: i.quantity, line_total: i.line_total,
                weight_g: v?.weight_g ?? null, length_cm: v?.length_cm ?? null, width_cm: v?.width_cm ?? null, height_cm: v?.height_cm ?? null,
              };
            }),
        };
      }),

    serverMarkPaidMP: (token, paymentId, amount) =>
      write((d) => {
        const o = d.orders.find((x) => x.public_token === token);
        if (!o) return "no_encontrado" as const;
        if (o.payment_status === "pagado") return "ya_pagado" as const;
        if (o.status === "cancelado") {
          addEvent(d, { order_id: o.id, type: "nota", from_value: null, to_value: null, note: `Mercado Pago informó un pago aprobado (${paymentId}) de un pedido cancelado. Revisar y reembolsar si corresponde.`, actor_email: "Mercado Pago" });
          return "cancelado" as const;
        }
        if (amount < o.total) {
          addEvent(d, { order_id: o.id, type: "nota", from_value: null, to_value: null, note: `Pago de Mercado Pago (${paymentId}) por un monto menor al total. No se marcó como pagado.`, actor_email: "Mercado Pago" });
          return "monto" as const;
        }
        addEvent(d, { order_id: o.id, type: "pago", from_value: o.payment_status, to_value: "pagado", note: `Pago aprobado en Mercado Pago (operación ${paymentId})`, actor_email: "Mercado Pago" });
        o.payment_status = "pagado";
        o.payment_method = "mercadopago";
        o.mp_payment_id = paymentId;
        o.updated_at = nowIso();
        return "ok" as const;
      }),

    serverNoteOrder: (token, note, imported = false) =>
      write((d) => {
        const o = d.orders.find((x) => x.public_token === token);
        if (!o) throw new StoreError("NOT_FOUND", "Pedido inexistente.");
        if (imported) o.shipping_imported_at ??= nowIso();
        addEvent(d, { order_id: o.id, type: "nota", from_value: null, to_value: null, note: note.slice(0, 1000), actor_email: "sistema" });
      }),
  };

  const admin: AdminRepository = {
    dashboard: async () => {
      await withExpiry();
      return read((d) => ({
        orders_new: d.orders.filter((o) => o.status === "nuevo").length,
        orders_payment_pending: d.orders.filter((o) => o.payment_status === "pendiente" && o.status !== "cancelado").length,
        variants_out_of_stock: d.variants.filter((v) => {
          const p = d.products.find((x) => x.id === v.product_id);
          return v.active && p?.active && v.stock <= 0;
        }).length,
        products_active: d.products.filter((p) => p.active).length,
        recent_orders: [...d.orders].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 8),
      }));
    },

    listCategories: () => read((d) => [...d.categories].sort((a, b) => a.sort_order - b.sort_order)),

    createCategory: (input) =>
      write((d) => {
        const cat: Category = {
          id: randomUUID(),
          name: input.name,
          slug: uniqueSlug(d, d.categories, input.slug || slugify(input.name)),
          description: input.description,
          sort_order: input.sort_order,
          active: input.active,
        };
        d.categories.push(cat);
        return cat;
      }),

    updateCategory: (id, input) =>
      write((d) => {
        const cat = d.categories.find((c) => c.id === id);
        if (!cat) throw new StoreError("NOT_FOUND", "Categoría inexistente.");
        const slug = input.slug || slugify(input.name);
        if (d.categories.some((c) => c.slug === slug && c.id !== id)) {
          throw new StoreError("CONFLICT", "Ya existe una categoría con ese slug.");
        }
        Object.assign(cat, { ...input, slug });
      }),

    listProducts: (q) =>
      read((d) =>
        d.products
          .filter((p) => !q || normalizeSearch(`${p.name} ${d.variants.filter((v) => v.product_id === p.id).map((v) => v.sku).join(" ")}`).includes(normalizeSearch(q)))
          .sort((a, b) => a.name.localeCompare(b.name, "es"))
          .map((p) => ({
            ...p,
            category_name: catOf(d, p)?.name ?? null,
            variants: d.variants.filter((v) => v.product_id === p.id).sort((a, b) => a.sort_order - b.sort_order),
            images: d.images.filter((i) => i.product_id === p.id).sort((a, b) => a.sort_order - b.sort_order),
          })),
      ),

    getProduct: (id) =>
      read((d) => {
        const p = d.products.find((x) => x.id === id);
        if (!p) return null;
        return {
          ...p,
          category: catOf(d, p),
          variants: d.variants.filter((v) => v.product_id === id).sort((a, b) => a.sort_order - b.sort_order),
          images: d.images.filter((i) => i.product_id === id).sort((a, b) => a.sort_order - b.sort_order),
        };
      }),

    createProduct: (input) =>
      write((d) => {
        const p: Product = {
          id: randomUUID(),
          slug: uniqueSlug(d, d.products, input.slug || slugify(input.name)),
          name: input.name,
          description: input.description,
          category_id: input.category_id,
          active: input.active,
          featured: input.featured,
          is_demo: false,
          created_at: nowIso(),
          updated_at: nowIso(),
        };
        d.products.push(p);
        return p;
      }),

    updateProduct: (id, input) =>
      write((d) => {
        const p = d.products.find((x) => x.id === id);
        if (!p) throw new StoreError("NOT_FOUND", "Producto inexistente.");
        const slug = input.slug || slugify(input.name);
        if (d.products.some((x) => x.slug === slug && x.id !== id)) {
          throw new StoreError("CONFLICT", "Ya existe otro producto con ese slug.");
        }
        Object.assign(p, { ...input, slug, updated_at: nowIso() });
      }),

    deleteProduct: (id) =>
      write(async (d) => {
        if (!d.products.some((p) => p.id === id)) throw new StoreError("NOT_FOUND", "Producto inexistente.");
        const imgs = d.images.filter((i) => i.product_id === id);
        d.products = d.products.filter((p) => p.id !== id);
        const variantIds = new Set(d.variants.filter((v) => v.product_id === id).map((v) => v.id));
        for (const o of d.supplier_offers) if (o.variant_id && variantIds.has(o.variant_id)) o.variant_id = null;
        d.variants = d.variants.filter((v) => v.product_id !== id);
        refreshCombos(d);
        d.images = d.images.filter((i) => i.product_id !== id);
        // Los pedidos conservan nombre y precio copiados; se pierde solo la referencia.
        for (const it of d.order_items) {
          if (it.product_id === id) Object.assign(it, { product_id: null, variant_id: null });
        }
        await Promise.all(imgs.map((i) => unlink(path.join(uploads, path.basename(i.path))).catch(() => undefined)));
      }),

    deleteDemoProducts: async () => {
      const ids = await read((d) => d.products.filter((p) => p.is_demo).map((p) => p.id));
      for (const id of ids) await admin.deleteProduct(id);
      return ids.length;
    },

    createVariant: async (productId, input) => {
      const actor = await opts.getActorEmail();
      return write((d) => {
        if (!d.products.some((p) => p.id === productId)) throw new StoreError("NOT_FOUND", "Producto inexistente.");
        const sort = Math.max(-1, ...d.variants.filter((v) => v.product_id === productId).map((v) => v.sort_order)) + 1;
        const id = randomUUID();
        d.variants.push({ id, product_id: productId, sort_order: sort, ...input, stock: 0 });
        if (input.stock > 0) applyMovement(d, { variantId: id, qty: input.stock, kind: "inicial", key: `inicial:${id}`, note: "Stock inicial", actor });
        return id;
      });
    },

    getVariantCosts: async (variantIds) => {
      const d = await load();
      const all = d.variant_costs ?? {};
      return Object.fromEntries(variantIds.filter((id) => all[id]).map((id) => [id, all[id]]));
    },

    // ---------- Compras (un pedido = un proveedor) ----------
    listCompras: () =>
      read((d) =>
        [...(d.compras ?? [])]
          .sort((a, b) => b.created_at.localeCompare(a.created_at))
          .map((c): CompraSummary => ({
            ...normCompra(c),
            ...resumenCompra(
              (d.compra_items ?? []).filter((i) => i.compra_id === c.id).map(normItem),
              (d.compra_extras ?? []).filter((e) => e.compra_id === c.id),
              (d.compra_pagos ?? []).filter((x) => x.compra_id === c.id),
            ),
          })),
      ),

    getCompra: (id) =>
      read((d): CompraDetail | null => {
        const c = (d.compras ?? []).find((x) => x.id === id);
        if (!c) return null;
        return {
          ...normCompra(c),
          items: (d.compra_items ?? []).filter((i) => i.compra_id === id).sort((a, b) => a.sort_order - b.sort_order).map(normItem),
          extras: (d.compra_extras ?? []).filter((e) => e.compra_id === id),
          pagos: (d.compra_pagos ?? []).filter((x) => x.compra_id === id).sort((a, b) => a.paid_at.localeCompare(b.paid_at)),
        };
      }),

    createCompra: (input) =>
      write((d) => {
        const now = new Date().toISOString();
        const id = randomUUID();
        (d.compras ??= []).push(normCompra({ id, status: "armando", note: "", created_at: now, updated_at: now, received_at: null, ...input } as Compra));
        return id;
      }),

    receiveCompra: async (id) => {
      const actor = await opts.getActorEmail();
      return write((d) => {
        const c = (d.compras ?? []).find((x) => x.id === id);
        if (!c) throw new StoreError("NOT_FOUND", "Pedido de compra inexistente.");
        if (c.status === "recibido") throw new StoreError("INVALID_ORDER", "Este pedido ya se recibió y se sumó al stock.");
        const detail = {
          items: (d.compra_items ?? []).filter((i) => i.compra_id === id).map(normItem),
          extras: (d.compra_extras ?? []).filter((e) => e.compra_id === id),
          pagos: [],
        };
        const calc = calcCompra(detail);
        let units = 0;
        for (const l of calc.lineas.filter((x) => x.item.variant_id)) {
          const i = l.item;
          applyMovement(d, { variantId: i.variant_id!, qty: i.qty, kind: "compra", refType: "compra", refId: id, key: `compra:${i.id}`, note: `Compra: ${c.name}`.slice(0, 300), actor });
          units += i.qty;
          const v = d.variants.find((x) => x.id === i.variant_id);
          (d.variant_costs ??= {})[i.variant_id!] = {
            cost: l.finalUnit,
            margin_pct: v && l.finalUnit > 0 ? Math.min(10000, Math.max(-100, Math.round(((v.price - l.finalUnit) / l.finalUnit) * 10000) / 100)) : null,
          };
          // Igual que en la base: el precio de ese proveedor queda en su opción del producto.
          if (c.supplier_id) {
            const today = diaAR(new Date());
            const offer = d.supplier_offers
              .filter((o) => o.supplier_id === c.supplier_id && o.variant_id === i.variant_id)
              .sort((a, b) => Number(b.active) - Number(a.active) || b.created_at.localeCompare(a.created_at))[0];
            if (offer) {
              if (offer.cost !== i.unit_cost) {
                offer.cost = i.unit_cost;
                offer.price_updated_at = today;
                recordCost(d, offer.id, offer.cost, actor);
              }
              Object.assign(offer, { active: true, last_bought_at: today });
            } else {
              const o: SupplierOffer = {
                id: randomUUID(), supplier_id: c.supplier_id, variant_id: i.variant_id, supplier_sku: null,
                description: i.product_name.slice(0, 300), cost: i.unit_cost, min_qty: null, quality: null,
                lead_time_days: null, price_updated_at: today, notes: "", finish: "", material: "", active: true,
                last_bought_at: today, created_at: nowIso(),
              };
              d.supplier_offers.push(o);
              recordCost(d, o.id, o.cost, actor);
            }
          }
        }
        const now = new Date().toISOString();
        Object.assign(c, { status: "recibido", received_at: now, updated_at: now });
        return units;
      });
    },

    updateCompra: (id, input) =>
      write((d) => {
        const c = (d.compras ?? []).find((x) => x.id === id);
        if (!c) throw new StoreError("NOT_FOUND", "Pedido de compra inexistente.");
        Object.assign(c, input, { updated_at: new Date().toISOString() });
      }),

    setCompraSupplier: (id, input) =>
      write((d) => {
        const c = (d.compras ?? []).find((x) => x.id === id);
        if (!c) throw new StoreError("NOT_FOUND", "Pedido de compra inexistente.");
        if (c.status === "recibido") throw new StoreError("INVALID_ORDER", "Este pedido ya llegó.");
        Object.assign(c, input, { updated_at: new Date().toISOString() });
      }),

    deleteCompra: (id) =>
      write((d) => {
        d.compras = (d.compras ?? []).filter((x) => x.id !== id);
        d.compra_items = (d.compra_items ?? []).filter((x) => x.compra_id !== id);
        d.compra_extras = (d.compra_extras ?? []).filter((x) => x.compra_id !== id);
        d.compra_pagos = (d.compra_pagos ?? []).filter((x) => x.compra_id !== id);
      }),

    duplicateCompra: (id, name) =>
      write((d) => {
        const src = (d.compras ?? []).find((x) => x.id === id);
        if (!src) throw new StoreError("NOT_FOUND", "Pedido de compra inexistente.");
        const now = new Date().toISOString();
        const newId = randomUUID();
        (d.compras ??= []).push(normCompra({
          ...normCompra(src), id: newId, name, status: "armando", note: "", created_at: now, updated_at: now, received_at: null,
          delivery_method: null, expected_at: null, shipped_at: null, tracking: "",
        }));
        for (const i of (d.compra_items ??= []).filter((x) => x.compra_id === id)) {
          d.compra_items.push({ ...normItem(i), id: randomUUID(), compra_id: newId, skipped: false, skip_reason: "", created_at: now });
        }
        for (const e of (d.compra_extras ??= []).filter((x) => x.compra_id === id)) {
          d.compra_extras.push({ ...e, id: randomUUID(), compra_id: newId, created_at: now });
        }
        return newId;
      }),

    addCompraItem: (compraId, input) =>
      write((d) => {
        if (!(d.compras ?? []).some((c) => c.id === compraId)) throw new StoreError("NOT_FOUND", "Pedido de compra inexistente.");
        const list = (d.compra_items ??= []);
        const sort = Math.max(-1, ...list.filter((i) => i.compra_id === compraId).map((i) => i.sort_order)) + 1;
        list.push({ ...input, skipped: false, skip_reason: "", id: randomUUID(), compra_id: compraId, sort_order: sort, created_at: new Date().toISOString() });
      }),

    updateCompraItem: (id, input) =>
      write((d) => {
        const i = (d.compra_items ?? []).find((x) => x.id === id);
        if (!i) throw new StoreError("NOT_FOUND", "Ítem inexistente.");
        Object.assign(i, input);
      }),

    setCompraItemSkipped: (id, skipped, reason) =>
      write((d) => {
        const i = (d.compra_items ?? []).find((x) => x.id === id);
        if (!i) throw new StoreError("NOT_FOUND", "Ítem inexistente.");
        Object.assign(i, { skipped, skip_reason: skipped ? reason : "" });
      }),

    deleteCompraItem: (id) =>
      write((d) => {
        d.compra_items = (d.compra_items ?? []).filter((x) => x.id !== id);
      }),

    addCompraExtra: (compraId, input) =>
      write((d) => {
        (d.compra_extras ??= []).push({ ...input, id: randomUUID(), compra_id: compraId, created_at: new Date().toISOString() });
      }),

    deleteCompraExtra: (id) =>
      write((d) => {
        d.compra_extras = (d.compra_extras ?? []).filter((x) => x.id !== id);
      }),

    addCompraPago: (compraId, input) =>
      write((d) => {
        (d.compra_pagos ??= []).push({ ...input, id: randomUUID(), compra_id: compraId, created_at: new Date().toISOString() });
      }),

    deleteCompraPago: (id) =>
      write((d) => {
        d.compra_pagos = (d.compra_pagos ?? []).filter((x) => x.id !== id);
      }),

    setVariantCost: async (variantId, cost) =>
      write((d) => {
        d.variant_costs ??= {};
        if (cost) d.variant_costs[variantId] = cost;
        else delete d.variant_costs[variantId];
      }),

    updateVariant: async (id, input) => {
      const actor = await opts.getActorEmail();
      return write((d) => {
        const v = d.variants.find((x) => x.id === id);
        if (!v) throw new StoreError("NOT_FOUND", "Variante inexistente.");
        const diff = isCombo(d, id) ? 0 : input.stock - v.stock;
        Object.assign(v, { ...input, stock: v.stock });
        if (diff !== 0) applyMovement(d, { variantId: id, qty: diff, kind: "ajuste", key: `ajuste:${randomUUID()}`, note: "Edición manual de stock", actor });
      });
    },

    deleteVariant: (id) =>
      write((d) => {
        d.variants = d.variants.filter((v) => v.id !== id);
        refreshCombos(d);
        for (const it of d.order_items) if (it.variant_id === id) it.variant_id = null;
        for (const o of d.supplier_offers) if (o.variant_id === id) o.variant_id = null;
      }),

    bulkUpdateStock: async (updates) => {
      const actor = await opts.getActorEmail();
      return write((d) => {
        for (const u of updates) {
          const v = d.variants.find((x) => x.id === u.variant_id);
          if (!v) continue;
          v.price = u.price;
          const diff = isCombo(d, v.id) ? 0 : u.stock - v.stock;
          if (diff !== 0) applyMovement(d, { variantId: v.id, qty: diff, kind: "ajuste", key: `ajuste:${randomUUID()}`, note: "Edición manual de stock", actor });
        }
      });
    },

    listComboItems: (comboVariantId) =>
      read((d) =>
        comboPieces(d, comboVariantId).map((c): ComboItem => {
          const v = d.variants.find((x) => x.id === c.item_variant_id)!;
          return {
            id: c.id,
            combo_variant_id: c.combo_variant_id,
            item_variant_id: c.item_variant_id,
            quantity: c.quantity,
            product_name: d.products.find((p) => p.id === v.product_id)?.name ?? "",
            variant_name: v.name,
            stock: v.stock,
            price: v.price,
          };
        }),
      ),

    syncComboCompareAt: (variantIds) =>
      write((d) => {
        const ids = new Set(variantIds);
        const combos = new Set((d.combo_items ?? []).filter((c) => ids.has(c.combo_variant_id) || ids.has(c.item_variant_id)).map((c) => c.combo_variant_id));
        for (const id of combos) {
          const combo = d.variants.find((x) => x.id === id);
          if (!combo) continue;
          const total = comboPieces(d, id).reduce((s, c) => s + c.quantity * (d.variants.find((x) => x.id === c.item_variant_id)?.price ?? 0), 0);
          combo.compare_at_price = total > combo.price ? total : null;
        }
      }),

    setComboItem: (comboVariantId, itemVariantId, quantity) =>
      write((d) => {
        if (!d.variants.some((x) => x.id === comboVariantId) || !d.variants.some((x) => x.id === itemVariantId)) {
          throw new StoreError("NOT_FOUND", "Producto inexistente.");
        }
        if (comboVariantId === itemVariantId) throw new StoreError("INVALID_ORDER", "Un combo no puede llevarse a sí mismo.");
        if (!Number.isInteger(quantity) || quantity < 1 || quantity > 20) throw new StoreError("INVALID_ORDER", "La cantidad va de 1 a 20.");
        d.combo_items ??= [];
        if (isCombo(d, itemVariantId)) throw new StoreError("INVALID_ORDER", "Un combo no puede llevar otro combo adentro.");
        if (d.combo_items.some((c) => c.item_variant_id === comboVariantId)) {
          throw new StoreError("INVALID_ORDER", "Este producto ya es pieza de otro combo, así que no puede ser un combo.");
        }
        const existing = d.combo_items.find((c) => c.combo_variant_id === comboVariantId && c.item_variant_id === itemVariantId);
        if (existing) existing.quantity = quantity;
        else d.combo_items.push({ id: randomUUID(), combo_variant_id: comboVariantId, item_variant_id: itemVariantId, quantity, created_at: nowIso() });
        refreshCombos(d);
      }),

    removeComboItem: (id) =>
      write((d) => {
        const item = (d.combo_items ?? []).find((c) => c.id === id);
        if (!item) return;
        d.combo_items = (d.combo_items ?? []).filter((c) => c.id !== id);
        const combo = d.variants.find((x) => x.id === item.combo_variant_id);
        // Ya no es combo: queda sin stock hasta que lo carguen a mano (igual que en SQL).
        if (combo && !isCombo(d, combo.id)) combo.stock = 0;
        refreshCombos(d);
      }),

    addImage: async (productId, file, alt) => {
      const ext = ALLOWED_IMAGE_TYPES[file.type];
      if (!ext) throw new StoreError("INVALID_ORDER", "Formato de imagen no permitido (usá JPG, PNG o WebP).");
      const name = `${randomUUID()}.${ext}`;
      await mkdir(uploads, { recursive: true });
      await writeFile(path.join(uploads, name), Buffer.from(await file.arrayBuffer()));
      return write((d) => {
        const sort = Math.max(-1, ...d.images.filter((i) => i.product_id === productId).map((i) => i.sort_order)) + 1;
        const img: ProductImage = {
          id: randomUUID(),
          product_id: productId,
          path: name,
          url: `/api/demo-uploads/${name}`,
          alt,
          sort_order: sort,
        };
        d.images.push(img);
        return img;
      });
    },

    deleteImage: (id) =>
      write(async (d) => {
        const img = d.images.find((i) => i.id === id);
        if (!img) return;
        d.images = d.images.filter((i) => i.id !== id);
        await unlink(path.join(uploads, path.basename(img.path))).catch(() => undefined);
      }),

    listOrders: async (filter) => {
      await withExpiry();
      return read((d) => {
        const q = filter.q ? normalizeSearch(filter.q) : "";
        return d.orders
          .filter((o) => !filter.status || o.status === filter.status)
          .filter((o) => !filter.payment_status || o.payment_status === filter.payment_status)
          .filter(
            (o) =>
              !q ||
              String(o.number).includes(q) ||
              normalizeSearch(`${o.customer_name} ${o.customer_email} ${o.customer_phone}`).includes(q),
          )
          .sort((a, b) => b.created_at.localeCompare(a.created_at));
      });
    },

    getOrder: async (id) => {
      await withExpiry();
      return read((d) => {
        const o = d.orders.find((x) => x.id === id);
        if (!o) return null;
        return {
          ...o,
          items: d.order_items.filter((i) => i.order_id === id),
          events: d.order_events.filter((e) => e.order_id === id).sort((a, b) => a.created_at.localeCompare(b.created_at)),
        };
      });
    },

    updateOrderStatus: async (id, status, note) => {
      const actor = await opts.getActorEmail();
      return write((d) => {
        const o = d.orders.find((x) => x.id === id);
        if (!o) throw new StoreError("NOT_FOUND", "Pedido inexistente.");
        assertStatusChange(o.status, status);
        if (status === "cancelado") {
          for (const it of d.order_items.filter((i) => i.order_id === id)) {
            if (it.variant_id && d.variants.some((x) => x.id === it.variant_id)) {
              applyMovement(d, { variantId: it.variant_id, qty: it.quantity, kind: "cancelacion", refType: "order", refId: id, key: `cancelacion:${id}:${it.variant_id}`, actor });
            }
          }
        }
        addEvent(d, { order_id: id, type: "estado", from_value: o.status, to_value: status, note, actor_email: actor });
        o.status = status;
        o.updated_at = nowIso();
      });
    },

    setPaymentStatus: async (id, status, note) => {
      const actor = await opts.getActorEmail();
      return write((d) => {
        const o = d.orders.find((x) => x.id === id);
        if (!o) throw new StoreError("NOT_FOUND", "Pedido inexistente.");
        assertPaymentChange(o.status, o.payment_status, status);
        addEvent(d, { order_id: id, type: "pago", from_value: o.payment_status, to_value: status, note, actor_email: actor });
        o.payment_status = status;
        o.updated_at = nowIso();
      });
    },

    addOrderNote: async (id, note) => {
      const actor = await opts.getActorEmail();
      return write((d) => {
        if (!d.orders.some((o) => o.id === id)) throw new StoreError("NOT_FOUND", "Pedido inexistente.");
        addEvent(d, { order_id: id, type: "nota", from_value: null, to_value: null, note, actor_email: actor });
      });
    },

    getSettings: () => store.getSettings(),
    saveSettings: (settings) =>
      write((d) => {
        d.settings = { ...settings };
      }),

    listSuppliers: (q) =>
      read((d) => {
        const term = q ? normalizeSearch(q) : "";
        return d.suppliers
          .filter((s) => !term || normalizeSearch(`${s.name} ${s.contact_name} ${s.city} ${s.province}`).includes(term))
          .sort((a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name, "es"))
          .map((s) => ({ ...s, offers_count: d.supplier_offers.filter((o) => o.supplier_id === s.id).length }));
      }),

    getSupplier: (id) =>
      read((d) => {
        const sup = d.suppliers.find((s) => s.id === id);
        if (!sup) return null;
        const offers = d.supplier_offers.filter((o) => o.supplier_id === id).map((o) => offerContext(d, o));
        const ids = new Set(offers.map((o) => o.id));
        return {
          ...sup,
          offers: offers.sort((a, b) => (a.product_name ?? "~").localeCompare(b.product_name ?? "~", "es")),
          history: d.supplier_price_history
            .filter((h) => ids.has(h.offer_id))
            .sort((a, b) => b.recorded_at.localeCompare(a.recorded_at))
            .slice(0, 50),
          images: d.supplier_images
            .filter((i) => i.supplier_id === id)
            .map(({ path: _p, ...img }) => (void _p, img)),
          claims: d.quality_claims.filter((c) => c.supplier_id === id).sort((a, b) => b.created_at.localeCompare(a.created_at)),
          purchase_orders: d.purchase_orders
            .filter((po) => po.supplier_id === id)
            .sort((a, b) => b.created_at.localeCompare(a.created_at))
            .map((po) => poSummary(d, po)),
        };
      }),

    createSupplier: (input) =>
      write((d) => {
        const sup: Supplier = { ...input, id: randomUUID(), created_at: nowIso(), updated_at: nowIso() };
        d.suppliers.push(sup);
        return sup;
      }),

    updateSupplier: (id, input) =>
      write((d) => {
        const sup = d.suppliers.find((s) => s.id === id);
        if (!sup) throw new StoreError("NOT_FOUND", "Proveedor inexistente.");
        Object.assign(sup, input, { updated_at: nowIso() });
      }),

    deleteSupplier: (id) =>
      write((d) => {
        if (d.purchase_orders.some((po) => po.supplier_id === id)) {
          throw new StoreError("CONFLICT", "Este proveedor tiene órdenes de compra: desactivalo en lugar de eliminarlo.");
        }
        const offerIds = new Set(d.supplier_offers.filter((o) => o.supplier_id === id).map((o) => o.id));
        d.suppliers = d.suppliers.filter((s) => s.id !== id);
        d.supplier_offers = d.supplier_offers.filter((o) => o.supplier_id !== id);
        d.supplier_price_history = d.supplier_price_history.filter((h) => !offerIds.has(h.offer_id));
      }),

    listOffers: (filter = {}) =>
      read((d) =>
        d.supplier_offers
          .map((o) => offerContext(d, o))
          .filter((o) => !filter.productId || o.product_id === filter.productId)
          .filter((o) => !filter.categoryId || o.category_id === filter.categoryId),
      ),

    createOffer: async (input) => {
      const actor = await opts.getActorEmail();
      return write((d) => {
        if (!d.suppliers.some((s) => s.id === input.supplier_id)) throw new StoreError("NOT_FOUND", "Proveedor inexistente.");
        if (input.variant_id && !d.variants.some((v) => v.id === input.variant_id)) throw new StoreError("NOT_FOUND", "Variante inexistente.");
        const o: SupplierOffer = { ...input, id: randomUUID(), price_updated_at: nowIso().slice(0, 10), created_at: nowIso() };
        d.supplier_offers.push(o);
        recordCost(d, o.id, o.cost, actor);
      });
    },

    updateOffer: async (id, input) => {
      const actor = await opts.getActorEmail();
      return write((d) => {
        const o = d.supplier_offers.find((x) => x.id === id);
        if (!o) throw new StoreError("NOT_FOUND", "Oferta inexistente.");
        if (input.variant_id && !d.variants.some((v) => v.id === input.variant_id)) throw new StoreError("NOT_FOUND", "Variante inexistente.");
        const costChanged = o.cost !== input.cost;
        Object.assign(o, input);
        if (costChanged) {
          o.price_updated_at = nowIso().slice(0, 10);
          recordCost(d, o.id, o.cost, actor);
        }
      });
    },

    deleteOffer: (id) =>
      write((d) => {
        d.supplier_offers = d.supplier_offers.filter((o) => o.id !== id);
        d.supplier_price_history = d.supplier_price_history.filter((h) => h.offer_id !== id);
        for (const i of d.purchase_order_items) if (i.offer_id === id) i.offer_id = null;
        for (const c of d.quality_claims) if (c.offer_id === id) c.offer_id = null;
      }),

    addSupplierImage: async (supplierId, offerId, file, caption) => {
      const ext = ALLOWED_IMAGE_TYPES[file.type];
      if (!ext) throw new StoreError("INVALID_ORDER", "Formato de imagen no permitido (usá JPG, PNG o WebP).");
      const name = `${randomUUID()}.${ext}`;
      await mkdir(uploads, { recursive: true });
      await writeFile(path.join(uploads, name), Buffer.from(await file.arrayBuffer()));
      return write((d) => {
        if (!d.suppliers.some((s) => s.id === supplierId)) throw new StoreError("NOT_FOUND", "Proveedor inexistente.");
        const img = { id: randomUUID(), supplier_id: supplierId, offer_id: offerId, path: name, url: `/api/demo-uploads/${name}`, caption, created_at: nowIso() };
        d.supplier_images.push(img);
        const { path: _p, ...pub } = img;
        void _p;
        return pub;
      });
    },

    deleteSupplierImage: (id) =>
      write(async (d) => {
        const img = d.supplier_images.find((i) => i.id === id);
        if (!img) return;
        d.supplier_images = d.supplier_images.filter((i) => i.id !== id);
        await unlink(path.join(uploads, path.basename(img.path))).catch(() => undefined);
      }),

    listStockMovements: (filter = {}) =>
      read((d) =>
        d.stock_movements
          .filter((m) => !filter.variantId || m.variant_id === filter.variantId)
          .sort((a, b) => b.created_at.localeCompare(a.created_at))
          .slice(0, filter.limit ?? 200)
          .map(({ idempotency_key: _k, ...m }) => {
            void _k;
            const v = d.variants.find((x) => x.id === m.variant_id);
            const p = v ? d.products.find((x) => x.id === v.product_id) : undefined;
            return { ...m, product_name: p?.name ?? null, variant_name: v?.name ?? null };
          }),
      ),

    adjustStock: async (variantId, qty, note) => {
      const actor = await opts.getActorEmail();
      return write((d) => {
        if (isCombo(d, variantId)) throw new StoreError("INVALID_ORDER", "Un combo no tiene stock propio: ajustá el stock de cada pieza.");
        if (!qty) throw new StoreError("INVALID_ORDER", "La cantidad no puede ser cero.");
        if (!note.trim()) throw new StoreError("INVALID_ORDER", "Indicá el motivo del ajuste.");
        return applyMovement(d, { variantId, qty, kind: "ajuste", key: `ajuste:${randomUUID()}`, note: note.trim().slice(0, 300), actor });
      });
    },

    listPurchaseOrders: (filter = {}) =>
      read((d) =>
        d.purchase_orders
          .filter((po) => !filter.supplierId || po.supplier_id === filter.supplierId)
          .filter((po) => !filter.status || po.status === filter.status)
          .sort((a, b) => b.created_at.localeCompare(a.created_at))
          .map((po) => poSummary(d, po)),
      ),

    getPurchaseOrder: (id) =>
      read((d) => {
        const po = d.purchase_orders.find((x) => x.id === id);
        if (!po) return null;
        const sup = d.suppliers.find((s) => s.id === po.supplier_id);
        return {
          ...poSummary(d, po),
          supplier_whatsapp: sup?.whatsapp ?? "",
          supplier_min_order: sup?.min_order ?? "",
          items: d.purchase_order_items
            .filter((i) => i.purchase_order_id === id)
            .map((i) => {
              const v = i.variant_id ? d.variants.find((x) => x.id === i.variant_id) : undefined;
              const p = v ? d.products.find((x) => x.id === v.product_id) : undefined;
              const o = i.offer_id ? d.supplier_offers.find((x) => x.id === i.offer_id) : undefined;
              return { ...i, product_name: p?.name ?? null, variant_name: v?.name ?? null, supplier_sku: o?.supplier_sku ?? null };
            }),
          receipts: d.purchase_receipts
            .filter((r) => r.purchase_order_id === id)
            .sort((a, b) => a.created_at.localeCompare(b.created_at))
            .map(({ id: rid, note, actor_email, created_at }) => ({ id: rid, note, actor_email, created_at })),
        };
      }),

    createPurchaseOrder: async (supplierId) => {
      const actor = await opts.getActorEmail();
      return write((d) => {
        if (!d.suppliers.some((s) => s.id === supplierId)) throw new StoreError("NOT_FOUND", "Proveedor inexistente.");
        const po: DemoPO = {
          id: randomUUID(), number: d.next_po_number++, supplier_id: supplierId, status: "borrador",
          shipping_cost: d.suppliers.find((s) => s.id === supplierId)?.shipping_cost ?? null,
          expected_date: null, notes: "", sent_at: null, received_at: null, created_by_email: actor, created_at: nowIso(),
        };
        d.purchase_orders.push(po);
        return po.id;
      });
    },

    draftPurchaseOrderFor: async (supplierId) => {
      const existing = await read((d) => d.purchase_orders.find((po) => po.supplier_id === supplierId && po.status === "borrador")?.id);
      return existing ?? admin.createPurchaseOrder(supplierId);
    },

    updatePurchaseOrder: (id, input) =>
      write((d) => {
        const po = d.purchase_orders.find((x) => x.id === id);
        if (!po) throw new StoreError("NOT_FOUND", "Orden inexistente.");
        if (po.status === "cancelada" || po.status === "recibida") throw new StoreError("INVALID_TRANSITION", "La orden ya está cerrada.");
        Object.assign(po, input);
      }),

    addPurchaseItem: (poId, input) =>
      write((d) => {
        const po = d.purchase_orders.find((x) => x.id === poId);
        if (!po) throw new StoreError("NOT_FOUND", "Orden inexistente.");
        if (po.status !== "borrador") throw new StoreError("INVALID_TRANSITION", "Solo se pueden agregar productos a un borrador.");
        const same = d.purchase_order_items.find((i) => i.purchase_order_id === poId && i.offer_id && i.offer_id === input.offer_id);
        if (same) {
          same.qty_ordered += input.qty_ordered;
          same.unit_cost = input.unit_cost;
          return;
        }
        d.purchase_order_items.push({ ...input, id: randomUUID(), purchase_order_id: poId, qty_received: 0, qty_defective: 0, invoiced_unit_cost: null });
      }),

    updatePurchaseItem: (itemId, qty, unitCost) =>
      write((d) => {
        const it = d.purchase_order_items.find((i) => i.id === itemId);
        if (!it) throw new StoreError("NOT_FOUND", "Ítem inexistente.");
        const po = d.purchase_orders.find((x) => x.id === it.purchase_order_id)!;
        if (po.status !== "borrador") throw new StoreError("INVALID_TRANSITION", "Solo se editan órdenes en borrador.");
        if (qty < 1) throw new StoreError("INVALID_ORDER", "La cantidad debe ser al menos 1.");
        Object.assign(it, { qty_ordered: qty, unit_cost: unitCost });
      }),

    removePurchaseItem: (itemId) =>
      write((d) => {
        const it = d.purchase_order_items.find((i) => i.id === itemId);
        if (!it) return;
        const po = d.purchase_orders.find((x) => x.id === it.purchase_order_id)!;
        if (po.status !== "borrador") throw new StoreError("INVALID_TRANSITION", "Solo se editan órdenes en borrador.");
        d.purchase_order_items = d.purchase_order_items.filter((i) => i.id !== itemId);
      }),

    setPurchaseOrderStatus: (id, status) =>
      write((d) => {
        const po = d.purchase_orders.find((x) => x.id === id);
        if (!po) throw new StoreError("NOT_FOUND", "Orden inexistente.");
        const items = d.purchase_order_items.filter((i) => i.purchase_order_id === id);
        if (status === "enviada") {
          if (po.status !== "borrador") throw new StoreError("INVALID_TRANSITION", "Solo se envían borradores.");
          if (!items.length) throw new StoreError("INVALID_ORDER", "La orden no tiene productos.");
          Object.assign(po, { status, sent_at: nowIso() });
        } else {
          if (items.some((i) => i.qty_received + i.qty_defective > 0)) {
            throw new StoreError("INVALID_TRANSITION", "No se puede cancelar: ya se recibió mercadería.");
          }
          if (po.status === "cancelada" || po.status === "recibida") throw new StoreError("INVALID_TRANSITION", "La orden ya está cerrada.");
          po.status = "cancelada";
        }
      }),

    receivePurchaseOrder: async (id, receiptKey, lines, note) => {
      const actor = await opts.getActorEmail();
      return write((d) => {
        const po = d.purchase_orders.find((x) => x.id === id);
        if (!po) throw new StoreError("NOT_FOUND", "Orden inexistente.");
        if (d.purchase_receipts.some((r) => r.receipt_key === receiptKey)) return po.status; // doble envío
        if (po.status !== "enviada" && po.status !== "recibida_parcial") {
          throw new StoreError("INVALID_TRANSITION", "Solo se reciben órdenes enviadas.");
        }
        const receiptId = randomUUID();
        for (const line of lines) {
          if (line.qty_good < 0 || line.qty_defective < 0) throw new StoreError("INVALID_ORDER", "Cantidades inválidas.");
          if (!line.qty_good && !line.qty_defective && line.invoiced_unit_cost === null) continue;
          const it = d.purchase_order_items.find((i) => i.id === line.item_id && i.purchase_order_id === id);
          if (!it) throw new StoreError("NOT_FOUND", "Ítem inexistente.");
          if (it.qty_received + it.qty_defective + line.qty_good + line.qty_defective > it.qty_ordered) {
            throw new StoreError("INVALID_ORDER", `Se recibe más de lo pedido en "${it.description || "un ítem"}".`);
          }
          it.qty_received += line.qty_good;
          it.qty_defective += line.qty_defective;
          if (line.invoiced_unit_cost !== null) it.invoiced_unit_cost = line.invoiced_unit_cost;
          if (line.qty_good > 0) {
            if (!it.variant_id) throw new StoreError("INVALID_ORDER", `Vinculá "${it.description}" a un producto del catálogo antes de recibirlo.`);
            applyMovement(d, { variantId: it.variant_id, qty: line.qty_good, kind: "compra", refType: "purchase_order", refId: id, key: `compra:${receiptId}:${it.id}`, note: `OC #${po.number}`, actor });
          }
          if (line.qty_defective > 0) {
            d.quality_claims.push({
              id: randomUUID(), supplier_id: po.supplier_id, offer_id: it.offer_id, purchase_order_id: id, variant_id: it.variant_id,
              reason: `Recibido con fallas en OC #${po.number}`, qty: line.qty_defective, status: "abierto", resolution: "", actor_email: actor, created_at: nowIso(),
            });
          }
        }
        d.purchase_receipts.push({ id: receiptId, purchase_order_id: id, receipt_key: receiptKey, note, actor_email: actor, created_at: nowIso() });
        const pending = d.purchase_order_items
          .filter((i) => i.purchase_order_id === id)
          .reduce((n, i) => n + i.qty_ordered - i.qty_received - i.qty_defective, 0);
        po.status = pending === 0 ? "recibida" : "recibida_parcial";
        if (pending === 0) po.received_at = nowIso();
        return po.status;
      });
    },

    listFulfillmentQueue: async () => {
      await withExpiry();
      return read((d) =>
        d.orders
          .filter((o) => o.payment_status === "pagado" && !["enviado", "entregado", "cancelado"].includes(o.status))
          .sort((a, b) => a.created_at.localeCompare(b.created_at)),
      );
    },

    markLabelsPrinted: (ids) =>
      write((d) => {
        let n = 0;
        for (const o of d.orders) {
          if (ids.includes(o.id)) {
            o.label_printed_at ??= nowIso();
            n++;
          }
        }
        return n;
      }),

    getPackingOrder: (number) =>
      read((d) => {
        const o = d.orders.find((x) => x.number === number);
        if (!o) return null;
        return {
          id: o.id,
          number: o.number,
          status: o.status,
          payment_status: o.payment_status,
          shipping_method: o.shipping_method,
          customer_name: o.customer_name,
          packed_at: o.packed_at ?? null,
          items: d.order_items
            .filter((i) => i.order_id === o.id)
            .map((i) => {
              const v = i.variant_id ? d.variants.find((x) => x.id === i.variant_id) : undefined;
              const codes = v ? [variantBarcode(v)] : i.sku ? [i.sku.toUpperCase()] : [];
              return { variant_id: i.variant_id, product_name: i.product_name, variant_name: i.variant_name, quantity: i.quantity, codes };
            }),
        };
      }),

    markPacked: async (id) => {
      const actor = await opts.getActorEmail();
      return write((d) => {
        const o = d.orders.find((x) => x.id === id);
        if (!o) throw new StoreError("NOT_FOUND", "Pedido inexistente.");
        if (o.payment_status !== "pagado") throw new StoreError("INVALID_TRANSITION", "El pedido no está pagado: no se arma.");
        if (["cancelado", "enviado", "entregado"].includes(o.status)) throw new StoreError("INVALID_TRANSITION", `El pedido ya está ${o.status}.`);
        addEvent(d, { order_id: id, type: "estado", from_value: o.status, to_value: "preparando", note: "Armado y verificado con escáner", actor_email: actor });
        Object.assign(o, { packed_at: nowIso(), packed_by_email: actor, status: "preparando", updated_at: nowIso() });
      });
    },

    dispatchOrder: async (id, carrier, tracking) => {
      const actor = await opts.getActorEmail();
      return write((d) => {
        const o = d.orders.find((x) => x.id === id);
        if (!o) throw new StoreError("NOT_FOUND", "Pedido inexistente.");
        if (!o.packed_at) throw new StoreError("INVALID_TRANSITION", "Primero hay que armar y verificar el pedido.");
        if (["cancelado", "enviado", "entregado"].includes(o.status)) throw new StoreError("INVALID_TRANSITION", `El pedido ya está ${o.status}.`);
        if (o.shipping_method !== "retiro" && !tracking.trim()) throw new StoreError("INVALID_ORDER", "Cargá el número de seguimiento del envío.");
        const note = o.shipping_method === "retiro" ? "Listo para retirar" : `Despachado${carrier.trim() ? ` por ${carrier.trim()}` : ""} · seguimiento ${tracking.trim()}`;
        addEvent(d, { order_id: id, type: "estado", from_value: o.status, to_value: "enviado", note, actor_email: actor });
        Object.assign(o, {
          status: "enviado", dispatched_at: nowIso(), carrier: carrier.trim().slice(0, 60) || null,
          tracking_number: tracking.trim().slice(0, 80) || null, updated_at: nowIso(),
        });
      });
    },

    // ---------- Ventas en local, gastos y caja (mismas reglas que las funciones SQL) ----------
    listVentasLocales: (from, to) =>
      read((d) =>
        (d.ventas_locales ?? [])
          .filter((v) => v.sold_on >= from && v.sold_on <= to)
          .sort((a, b) => b.sold_on.localeCompare(a.sold_on) || b.number - a.number)
          .map(({ client_key: _k, ...v }): VentaLocal => {
            void _k;
            return { ...v, customer_phone: v.customer_phone ?? "", items: (d.venta_local_items ?? []).filter((i) => i.venta_id === v.id).sort((a, b) => a.sort_order - b.sort_order) };
          }),
      ),

    createVentaLocal: async (input) => {
      const actor = await opts.getActorEmail();
      return write((d) => {
        const key = input.client_key.trim().slice(0, 80);
        if (key.length < 8) throw new StoreError("INVALID_ORDER", "Falta la clave de la venta. Recargá la página.");
        const prev = (d.ventas_locales ?? []).find((v) => v.client_key === key);
        if (prev) return { id: prev.id, number: prev.number, total: prev.total, repeated: true };
        const today = diaAR(new Date());
        const date = input.sold_on || today;
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date > diaSiguiente(today)) throw new StoreError("INVALID_ORDER", "Fecha inválida.");
        if (!VENTA_CHANNELS.includes(input.channel)) throw new StoreError("INVALID_ORDER", "Canal inválido.");
        if (!CAJA_METHODS.includes(input.payment_method)) throw new StoreError("INVALID_ORDER", "Elegí cómo se cobró.");
        if (!input.items.length) throw new StoreError("INVALID_ORDER", "Agregá al menos un producto.");
        if (input.items.length > 50) throw new StoreError("INVALID_ORDER", "Máximo 50 productos por venta.");

        const id = randomUUID();
        const number = d.next_venta_local_number ?? 1;
        const items: VentaLocalItem[] = [];
        let subtotal = 0;
        let cost = 0;
        input.items.forEach((line, n) => {
          if (!Number.isInteger(line.qty) || line.qty < 1 || line.qty > 1000) throw new StoreError("INVALID_ORDER", `Cantidad inválida en el producto ${n + 1}.`);
          const v = d.variants.find((x) => x.id === line.variant_id);
          const p = v ? d.products.find((x) => x.id === v.product_id) : undefined;
          if (!v || !p) throw new StoreError("INVALID_ORDER", `El producto ${n + 1} ya no existe.`);
          const price = line.gift ? 0 : line.unit_price;
          if (!Number.isInteger(price) || price < 0 || price > 1_000_000_000) throw new StoreError("INVALID_ORDER", `Precio inválido en el producto ${n + 1}.`);
          const unitCost = d.variant_costs?.[v.id]?.cost ?? null;
          const item: VentaLocalItem = {
            id: randomUUID(), venta_id: id, variant_id: v.id,
            product_name: (d.variants.filter((x) => x.product_id === p.id).length > 1 ? `${p.name} · ${v.name}` : p.name).slice(0, 200),
            qty: line.qty, unit_price: price, is_gift: line.gift, unit_cost: unitCost, sort_order: n + 1,
          };
          applyMovement(d, {
            variantId: v.id, qty: -line.qty, kind: "venta", refType: "venta_local", refId: id, key: `venta_local:${item.id}`,
            note: `Venta en local #${number}${line.gift ? " (regalo)" : ""}`, actor,
          });
          items.push(item);
          subtotal += line.qty * price;
          cost += line.qty * (unitCost ?? 0);
        });
        if (!Number.isInteger(input.discount) || input.discount < 0 || input.discount > subtotal) {
          throw new StoreError("INVALID_ORDER", "El descuento no puede ser mayor que la venta.");
        }
        (d.ventas_locales ??= []).push({
          id, number, sold_on: date, channel: input.channel, payment_method: input.payment_method,
          customer: input.customer.trim().slice(0, 120), customer_phone: (input.customer_phone ?? "").replace(/[^0-9+() -]/g, "").slice(0, 40),
          note: input.note.trim().slice(0, 300),
          subtotal, discount: input.discount, total: subtotal - input.discount, cost_total: cost,
          status: "registrada", actor_email: actor, created_at: nowIso(), anulada_at: null, anulada_motivo: "", client_key: key,
        });
        (d.venta_local_items ??= []).push(...items);
        d.next_venta_local_number = number + 1;
        return { id, number, total: subtotal - input.discount, repeated: false };
      });
    },

    anularVentaLocal: async (id, motivo) => {
      const actor = await opts.getActorEmail();
      return write((d) => {
        const v = (d.ventas_locales ?? []).find((x) => x.id === id);
        if (!v) throw new StoreError("NOT_FOUND", "No se encontró el registro.");
        if (v.status === "anulada") throw new StoreError("INVALID_TRANSITION", "Esta venta ya está anulada.");
        for (const i of (d.venta_local_items ?? []).filter((x) => x.venta_id === id && x.variant_id)) {
          if (!d.variants.some((x) => x.id === i.variant_id)) continue;
          applyMovement(d, { variantId: i.variant_id!, qty: i.qty, kind: "cancelacion", refType: "venta_local", refId: id, key: `venta_local_anulada:${i.id}`, note: `Venta en local #${v.number} anulada`, actor });
        }
        Object.assign(v, { status: "anulada", anulada_at: nowIso(), anulada_motivo: motivo.trim().slice(0, 300) });
      });
    },

    listGastos: (from, to) =>
      read((d) =>
        (d.gastos ?? [])
          .filter((g) => g.spent_on >= from && g.spent_on <= to)
          .sort((a, b) => b.spent_on.localeCompare(a.spent_on) || b.created_at.localeCompare(a.created_at)),
      ),

    createGasto: async (input) => {
      const actor = await opts.getActorEmail();
      return write((d) => {
        (d.gastos ??= []).push({ ...input, id: randomUUID(), actor_email: actor, created_at: nowIso() });
      });
    },

    deleteGasto: (id) =>
      write((d) => {
        d.gastos = (d.gastos ?? []).filter((g) => g.id !== id);
      }),

    listOrdersBetween: (from, to) =>
      read((d) =>
        d.orders
          .filter((o) => { const dia = diaAR(o.created_at); return dia >= from && dia <= to; })
          .sort((a, b) => b.created_at.localeCompare(a.created_at))
          .map((o) => ({
            ...o,
            items: d.order_items.filter((i) => i.order_id === o.id).map((i) => ({ product_name: i.product_name, variant_name: i.variant_name, quantity: i.quantity })),
          })),
      ),

    clientesData: () =>
      read((d) => ({
        orders: d.orders.map((o) => ({
          id: o.id, number: o.number, customer_name: o.customer_name, customer_phone: o.customer_phone, customer_email: o.customer_email,
          total: o.total, created_at: o.created_at, status: o.status, payment_status: o.payment_status,
        })),
        ventas: (d.ventas_locales ?? []).map((v) => ({
          id: v.id, number: v.number, customer: v.customer, customer_phone: v.customer_phone ?? "", total: v.total,
          sold_on: v.sold_on, created_at: v.created_at, status: v.status, channel: v.channel,
        })),
      })),

    caja: async (from, to) => {
      const [ventas, gastos] = await Promise.all([admin.listVentasLocales(from, to), admin.listGastos(from, to)]);
      return read((d) => ({
        ventas,
        gastos,
        web: d.orders
          .filter((o) => o.payment_status === "pagado" && o.status !== "cancelado")
          .filter((o) => { const dia = diaAR(o.created_at); return dia >= from && dia <= to; })
          .map((o) => ({ total: o.total, payment_method: o.payment_method, created_at: o.created_at })),
        pagos_proveedores: (d.compra_pagos ?? []).filter((p) => p.paid_at >= from && p.paid_at <= to).map((p) => ({ amount: p.amount, paid_at: p.paid_at, payment_method: medioPagoProveedor(p) })),
      }));
    },

    listClaims: (filter = {}) =>
      read((d) =>
        d.quality_claims
          .filter((c) => !filter.supplierId || c.supplier_id === filter.supplierId)
          .filter((c) => !filter.status || c.status === filter.status)
          .sort((a, b) => b.created_at.localeCompare(a.created_at)),
      ),

    createClaim: async (input) => {
      const actor = await opts.getActorEmail();
      return write((d) => {
        if (!d.suppliers.some((s) => s.id === input.supplier_id)) throw new StoreError("NOT_FOUND", "Proveedor inexistente.");
        d.quality_claims.push({ ...input, id: randomUUID(), purchase_order_id: null, status: "abierto", resolution: "", actor_email: actor, created_at: nowIso() });
      });
    },

    resolveClaim: (id, resolution) =>
      write((d) => {
        const c = d.quality_claims.find((x) => x.id === id);
        if (!c) throw new StoreError("NOT_FOUND", "Reclamo inexistente.");
        Object.assign(c, { status: "resuelto", resolution: resolution.trim().slice(0, 500) });
      }),
  };

  return { store, admin };
}
