import "server-only";
import { randomUUID } from "node:crypto";
import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  type PagoProveedorMedio,
  EMPTY_SETTINGS,
  type AdminUser,
  type Category,
  type Order,
  type OrderDetail,
  type Product,
  type ProductDetail,
  type ProductImage,
  type PublicOrder,
  type StoreSettings,
  type Variant,
  type OfferWithContext,
  type PriceHistoryEntry,
  type Supplier,
  type SupplierDetail,
  type SupplierOffer,
  type PurchaseOrderSummary,
  type QualityClaim,
  type StockMovement,
  type SupplierImage,
  type PurchaseOrderDetail,
  type PurchaseOrderStatus,
  type PackingOrder,
  type MarkPaidResult,
  type ServerOrder,
  type ComboItem,
  Compra,
  CompraDetail,
  CompraItem,
  CompraSummary,
  type Gasto,
  type VentaLocal,
  type OrderWithItems,
  type ClientesData,
} from "@/lib/types";
import { FALTA_MIGRACION, diaSiguiente, medioPagoProveedor } from "@/lib/caja";
import { resumenCompra } from "@/lib/compras";
import { serverKey } from "@/lib/server-key";
import { site } from "@/config/site";
import {
  StoreError,
  type AdminRepository,
  type AuthProvider,
  type StoreRepository,
} from "@/lib/data/types";
import { buildCard, sortCards } from "@/lib/data/shared";
import { storeErrorFromDb } from "@/lib/orders";
import { searchTerms, slugify } from "@/lib/format";
import { ALLOWED_IMAGE_TYPES } from "@/lib/data/demo/repo";
import { variantBarcode } from "@/lib/packing";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const BUCKET = "product-images";

const PRODUCT_FIELDS = "id,slug,name,description,category_id,active,featured,is_demo,created_at,updated_at";
const CATEGORY_FIELDS = "id,slug,name,description,sort_order,active";
const VARIANT_FIELDS = "id,product_id,name,sku,price,compare_at_price,stock,active,sort_order,weight_g,length_cm,width_cm,height_cm";
const IMAGE_FIELDS = "id,product_id,path,alt,sort_order";
const FULL_PRODUCT = `${PRODUCT_FIELDS}, category:categories(${CATEGORY_FIELDS}), variants:product_variants(${VARIANT_FIELDS}), images:product_images(${IMAGE_FIELDS})`;

type RawImage = Omit<ProductImage, "url">;

const COMPRA_FIELDS =
  "id,name,status,note,created_at,updated_at,received_at,supplier_id,supplier_name,supplier_phone,delivery_method,expected_at,shipped_at,tracking";
const SUPPLIER_BUCKET = "supplier-images";
const PO_FIELDS = "*, supplier:suppliers(name, whatsapp, min_order), items:purchase_order_items(qty_ordered, unit_cost)";
type RawPO = Omit<PurchaseOrderSummary, "supplier_name" | "items_count" | "units" | "total"> & {
  supplier: { name: string; whatsapp: string; min_order: string } | null;
  items: { qty_ordered: number; unit_cost: number }[];
};
function toPOSummary(po: RawPO): PurchaseOrderSummary {
  const { supplier, items, ...rest } = po;
  return {
    ...rest,
    supplier_name: supplier?.name ?? "",
    items_count: items.length,
    units: items.reduce((n, i) => n + i.qty_ordered, 0),
    total: items.reduce((n, i) => n + i.qty_ordered * i.unit_cost, 0) + (po.shipping_cost ?? 0),
  };
}

const SUPPLIER_FIELDS =
  "id,name,kind,shipping_cost,commercial_terms,warranty,contact_name,whatsapp,email,city,province,cuit,payment_terms,lead_time_days,min_order,rating,notes,active,created_at,updated_at";
const OFFER_WITH_CONTEXT =
  "*, supplier:suppliers(name, active, lead_time_days, shipping_cost), claims:quality_claims(count), variant:product_variants(name, price, product:products(id, name, category_id))";

type RawOffer = SupplierOffer & {
  supplier: { name: string; active: boolean; lead_time_days: number | null; shipping_cost: number | null } | null;
  claims?: { count: number }[];
  variant: { name: string; price: number; product: { id: string; name: string; category_id: string | null } | null } | null;
};

function toOfferContext(rows: RawOffer[]): OfferWithContext[] {
  return rows.map(({ supplier, variant, claims, ...o }) => ({
    ...o,
    supplier_name: supplier?.name ?? "",
    supplier_active: supplier?.active ?? false,
    supplier_lead_time_days: supplier?.lead_time_days ?? null,
    supplier_shipping_cost: supplier?.shipping_cost ?? null,
    claims_count: claims?.[0]?.count ?? 0,
    product_id: variant?.product?.id ?? null,
    product_name: variant?.product?.name ?? null,
    category_id: variant?.product?.category_id ?? null,
    variant_name: variant?.name ?? null,
    variant_price: variant?.price ?? null,
  }));
}
type RawProduct = Product & { category: Category | null; variants: Variant[]; images: RawImage[] };

function fail(error: PostgrestError | { message: string; code?: string }): never {
  const mapped = storeErrorFromDb(error.message);
  if (mapped) throw mapped;
  if (error.code === "23505") throw new StoreError("CONFLICT", "Ya existe un registro con ese valor (slug o SKU repetido).");
  if (error.code === "42501") throw new StoreError("FORBIDDEN", "No tenés permiso para realizar esta acción.");
  console.error("[supabase]", error);
  throw new Error("Error de base de datos. Intentá nuevamente.");
}

/** La tabla no existe todavía (falta correr la migración). */
const missingTable = (e: PostgrestError | null) => e?.code === "42P01" || e?.code === "PGRST205" || e?.code === "PGRST202";

function checkCaja<T>(res: { data: T; error: PostgrestError | null }): T {
  if (missingTable(res.error)) throw new StoreError("NOT_FOUND", FALTA_MIGRACION);
  return check(res);
}

const VENTA_FIELDS =
  "id,number,sold_on,channel,payment_method,customer,customer_phone,note,subtotal,discount,total,cost_total,status,actor_email,created_at,anulada_at,anulada_motivo, items:venta_local_items(id,venta_id,variant_id,product_name,qty,unit_price,is_gift,unit_cost,sort_order)";
const GASTO_FIELDS = "id,spent_on,detail,amount,payment_method,actor_email,created_at";
const VENTA_FIELDS_SIN_TEL = VENTA_FIELDS.replace("customer_phone,", "");
const sortVenta = (v: VentaLocal): VentaLocal => ({ ...v, customer_phone: v.customer_phone ?? "", items: [...v.items].sort((a, b) => a.sort_order - b.sort_order) });
/** Columna que todavía no existe (falta correr la migración de clientes). */
const missingColumn = (e: PostgrestError | null) => e?.code === "42703" || e?.code === "PGRST204";

function check<T>(res: { data: T; error: PostgrestError | null }): T {
  if (res.error) fail(res.error);
  return res.data;
}

/** Quita caracteres con significado en filtros de PostgREST. */
const sanitize = (s: string) => s.replace(/[%_,()*\\:."']/g, " ").trim().slice(0, 60);

export async function createSupabaseRepos(): Promise<{ store: StoreRepository; admin: AdminRepository }> {
  const sb: SupabaseClient = await createSupabaseServerClient();

  const imageUrl = (p: string) => sb.storage.from(BUCKET).getPublicUrl(p).data.publicUrl;
  const withUrls = (images: RawImage[]): ProductImage[] =>
    [...images].sort((a, b) => a.sort_order - b.sort_order).map((i) => ({ ...i, url: imageUrl(i.path) }));
  const toDetail = (p: RawProduct): ProductDetail => ({
    ...p,
    variants: [...p.variants].sort((a, b) => a.sort_order - b.sort_order),
    images: withUrls(p.images),
  });
  /** Un producto cuya categoría está oculta llega con category = null pero con category_id. */
  const visible = (p: RawProduct) => p.active && (!p.category_id || (p.category !== null && p.category.active));

  const store: StoreRepository = {
    // Solo las categorías con al menos un producto publicado, para no mostrar secciones vacías.
    async listCategories() {
      const [categories, products] = await Promise.all([
        sb.from("categories").select(CATEGORY_FIELDS).eq("active", true).order("sort_order"),
        sb.from("products").select("category_id").eq("active", true).not("category_id", "is", null),
      ]);
      const withProducts = new Set((check(products) as { category_id: string }[]).map((p) => p.category_id));
      return (check(categories) as Category[]).filter((c) => withProducts.has(c.id));
    },

    async getCategoryBySlug(slug) {
      return check(
        await sb.from("categories").select(CATEGORY_FIELDS).eq("slug", slug).eq("active", true).maybeSingle(),
      ) as Category | null;
    },

    async listProducts(query) {
      let req = sb.from("products").select(FULL_PRODUCT).eq("active", true);
      if (query.categorySlug) {
        const cat = await store.getCategoryBySlug(query.categorySlug);
        if (!cat) return [];
        req = req.eq("category_id", cat.id);
      }
      if (query.featured) req = req.eq("featured", true);
      for (const term of searchTerms(query.q ?? "")) req = req.ilike("search_text", `%${term}%`);
      const rows = (check(await req.limit(500)) as unknown as RawProduct[]).filter(visible);
      const cards = rows.map((p) =>
        buildCard(p, p.category, p.variants.filter((v) => v.active), withUrls(p.images)),
      );
      const sorted = sortCards(cards, query.sort, new Map(rows.map((p) => [p.id, p.created_at])));
      return query.limit ? sorted.slice(0, query.limit) : sorted;
    },

    async getProductBySlug(slug) {
      const row = check(
        await sb.from("products").select(FULL_PRODUCT).eq("slug", slug).eq("active", true).maybeSingle(),
      ) as unknown as RawProduct | null;
      if (!row || !visible(row)) return null;
      const detail = toDetail(row);
      return { ...detail, variants: detail.variants.filter((v) => v.active) };
    },

    async getCartVariants(ids) {
      const valid = ids.filter((id) => /^[0-9a-f-]{36}$/i.test(id));
      if (!valid.length) return [];
      const rows = check(
        await sb
          .from("product_variants")
          .select(`${VARIANT_FIELDS}, product:products(${PRODUCT_FIELDS}, category:categories(${CATEGORY_FIELDS}), images:product_images(${IMAGE_FIELDS}))`)
          .in("id", valid),
      ) as unknown as (Variant & { product: RawProduct | null })[];
      return rows
        .filter((v) => v.product)
        .map((v) => {
          const p = v.product!;
          const img = withUrls(p.images ?? [])[0];
          return {
            variant_id: v.id,
            product_id: p.id,
            product_slug: p.slug,
            product_name: p.name,
            variant_name: v.name,
            price: v.price,
            stock: v.stock,
            available: v.active && visible({ ...p, variants: [], images: [] }),
            image_url: img?.url ?? null,
            weight_g: v.weight_g,
            length_cm: v.length_cm,
            width_cm: v.width_cm,
            height_cm: v.height_cm,
          };
        });
    },

    async createOrder(input) {
      const { accept_terms: _accepted, ...rest } = input;
      void _accepted;
      const payload = { ...rest, server_key: serverKey() };
      const data = check(await sb.rpc("create_order", { payload })) as { number: number; public_token: string };
      return data;
    },

    async serverGetOrder(token) {
      if (!/^[0-9a-f-]{36}$/i.test(token)) return null;
      return check(await sb.rpc("server_get_order", { p_key: serverKey(), p_token: token })) as ServerOrder | null;
    },

    async serverMarkPaidMP(token, paymentId, amount) {
      if (!/^[0-9a-f-]{36}$/i.test(token)) return "no_encontrado";
      return check(
        await sb.rpc("server_mark_paid_mp", { p_key: serverKey(), p_token: token, p_payment_id: paymentId, p_amount: amount }),
      ) as MarkPaidResult;
    },

    async serverNoteOrder(token, note, imported = false) {
      check(await sb.rpc("server_note_order", { p_key: serverKey(), p_token: token, p_note: note, p_imported: imported }));
    },

    async getPublicOrder(token) {
      if (!/^[0-9a-f-]{36}$/i.test(token)) return null;
      return check(await sb.rpc("get_public_order", { p_token: token })) as PublicOrder | null;
    },

    async getSettings() {
      const row = check(await sb.from("store_settings").select("*").eq("id", 1).maybeSingle()) as
        | (StoreSettings & { id: number })
        | null;
      if (!row) return { ...EMPTY_SETTINGS };
      const settings = { ...EMPTY_SETTINGS };
      for (const k of Object.keys(EMPTY_SETTINGS) as (keyof StoreSettings)[]) settings[k] = row[k] ?? "";
      return settings;
    },
  };

  async function removeFiles(paths: string[]) {
    if (!paths.length) return;
    const { error } = await sb.storage.from(BUCKET).remove(paths);
    if (error) console.error("[supabase storage] no se pudieron borrar archivos", error.message);
  }

  const admin: AdminRepository = {
    async dashboard() {
      const count = async (p: PromiseLike<{ count: number | null; error: PostgrestError | null }>) => {
        const r = await p;
        if (r.error) fail(r.error);
        return r.count ?? 0;
      };
      const [orders_new, orders_payment_pending, variants_out_of_stock, products_active, recent] = await Promise.all([
        count(sb.from("orders").select("id", { count: "exact", head: true }).eq("status", "nuevo")),
        count(
          sb.from("orders").select("id", { count: "exact", head: true }).eq("payment_status", "pendiente").neq("status", "cancelado"),
        ),
        count(
          sb
            .from("product_variants")
            .select("id, products!inner(active)", { count: "exact", head: true })
            .eq("active", true)
            .lte("stock", 0)
            .eq("products.active", true),
        ),
        count(sb.from("products").select("id", { count: "exact", head: true }).eq("active", true)),
        sb.from("orders").select("*").order("created_at", { ascending: false }).limit(8),
      ]);
      return { orders_new, orders_payment_pending, variants_out_of_stock, products_active, recent_orders: check(recent) as Order[] };
    },

    async listCategories() {
      return check(await sb.from("categories").select(CATEGORY_FIELDS).order("sort_order")) as Category[];
    },
    async createCategory(input) {
      return check(
        await sb.from("categories").insert({ ...input, slug: input.slug || slugify(input.name) }).select(CATEGORY_FIELDS).single(),
      ) as Category;
    },
    async updateCategory(id, input) {
      check(await sb.from("categories").update({ ...input, slug: input.slug || slugify(input.name) }).eq("id", id));
    },

    async listProducts(q) {
      let req = sb
        .from("products")
        .select(`${PRODUCT_FIELDS}, category:categories(name), variants:product_variants(${VARIANT_FIELDS}), images:product_images(${IMAGE_FIELDS})`)
        .order("name");
      if (q && sanitize(q)) req = req.ilike("name", `%${sanitize(q)}%`);
      const rows = check(await req.limit(1000)) as unknown as (Product & { category: { name: string } | null; variants: Variant[]; images: RawImage[] })[];
      return rows.map(({ category, images, ...p }) => ({
        ...p,
        images: withUrls(images),
        category_name: category?.name ?? null,
        variants: [...p.variants].sort((a, b) => a.sort_order - b.sort_order),
      }));
    },

    async getProduct(id) {
      const row = check(await sb.from("products").select(FULL_PRODUCT).eq("id", id).maybeSingle()) as unknown as RawProduct | null;
      return row ? toDetail(row) : null;
    },

    async createProduct(input) {
      const base = input.slug || slugify(input.name);
      for (let i = 1; i <= 20; i++) {
        const slug = i === 1 ? base : `${base}-${i}`;
        const res = await sb.from("products").insert({ ...input, slug }).select(PRODUCT_FIELDS).single();
        if (!res.error) return res.data as Product;
        if (res.error.code !== "23505" || input.slug) fail(res.error);
      }
      throw new StoreError("CONFLICT", "No se pudo generar un slug único.");
    },
    async updateProduct(id, input) {
      check(await sb.from("products").update({ ...input, slug: input.slug || slugify(input.name) }).eq("id", id));
    },
    async deleteProduct(id) {
      const imgs = check(await sb.from("product_images").select("path").eq("product_id", id)) as { path: string }[];
      check(await sb.from("products").delete().eq("id", id));
      await removeFiles(imgs.map((i) => i.path));
    },
    async deleteDemoProducts() {
      const rows = check(await sb.from("products").select("id").eq("is_demo", true)) as { id: string }[];
      for (const r of rows) await admin.deleteProduct(r.id);
      return rows.length;
    },

    async createVariant(productId, input) {
      const last = check(
        await sb.from("product_variants").select("sort_order").eq("product_id", productId).order("sort_order", { ascending: false }).limit(1),
      ) as { sort_order: number }[];
      const row = check(
        await sb.from("product_variants").insert({ ...input, product_id: productId, sort_order: (last[0]?.sort_order ?? -1) + 1 }).select("id").single(),
      ) as { id: string };
      return row.id;
    },
    async getVariantCosts(variantIds) {
      if (!variantIds.length) return {};
      const res = await sb.from("variant_costs").select("variant_id, cost, margin_pct").in("variant_id", variantIds);
      // Si todavía no se corrió la migración de costos, el panel sigue andando sin costos.
      if (res.error?.code === "42P01" || res.error?.code === "PGRST205") return {};
      const rows = check(res) as { variant_id: string; cost: number; margin_pct: number | string | null }[];
      return Object.fromEntries(rows.map((r) => [r.variant_id, { cost: r.cost, margin_pct: r.margin_pct === null ? null : Number(r.margin_pct) }]));
    },
    // ---------- Compras (un pedido = un proveedor) ----------
    async listCompras() {
      const rows = check(
        await sb.from("compras").select(`${COMPRA_FIELDS}, items:compra_items(qty,unit_cost,sale_price,skipped,extras), extras:compra_extras(amount), pagos:compra_pagos(amount)`)
          .order("created_at", { ascending: false }).limit(200),
      ) as unknown as (Compra & {
        items: Pick<CompraItem, "qty" | "unit_cost" | "sale_price" | "skipped" | "extras">[];
        extras: { amount: number }[];
        pagos: { amount: number }[];
      })[];
      return rows.map(({ items, extras, pagos, ...c }): CompraSummary => ({ ...c, ...resumenCompra(items, extras, pagos) }));
    },
    async getCompra(id) {
      const row = check(
        await sb.from("compras").select(`${COMPRA_FIELDS}, items:compra_items(*), extras:compra_extras(*), pagos:compra_pagos(*)`).eq("id", id).maybeSingle(),
      ) as unknown as CompraDetail | null;
      if (!row) return null;
      return {
        ...row,
        items: [...row.items].sort((a, b) => a.sort_order - b.sort_order || a.created_at.localeCompare(b.created_at)),
        extras: [...row.extras].sort((a, b) => a.created_at.localeCompare(b.created_at)),
        pagos: [...row.pagos]
          .map((p) => ({ ...p, payment_method: medioPagoProveedor(p) }))
          .sort((a, b) => a.paid_at.localeCompare(b.paid_at) || a.created_at.localeCompare(b.created_at)),
      };
    },
    async createCompra(input) {
      return (check(await sb.from("compras").insert(input).select("id").single()) as { id: string }).id;
    },
    async receiveCompra(id) {
      const { data, error } = await sb.rpc("admin_receive_compra", { p_compra: id });
      if (error) fail(error);
      return data as number;
    },
    async updateCompra(id, input) {
      check(await sb.from("compras").update({ ...input, updated_at: new Date().toISOString() }).eq("id", id));
    },
    async setCompraSupplier(id, input) {
      check(await sb.from("compras").update({ ...input, updated_at: new Date().toISOString() }).eq("id", id).neq("status", "recibido"));
    },
    async deleteCompra(id) {
      check(await sb.from("compras").delete().eq("id", id));
    },
    async duplicateCompra(id, name) {
      const src = await admin.getCompra(id);
      if (!src) throw new StoreError("NOT_FOUND", "Pedido de compra inexistente.");
      const newId = await admin.createCompra({ name, supplier_id: src.supplier_id, supplier_name: src.supplier_name, supplier_phone: src.supplier_phone });
      if (src.items.length) {
        check(
          await sb.from("compra_items").insert(
            src.items.map((i, n) => ({
              compra_id: newId, variant_id: i.variant_id, product_name: i.product_name, supplier_name: i.supplier_name, supplier_phone: i.supplier_phone,
              qty: i.qty, unit_cost: i.unit_cost, sale_price: i.sale_price, extras: i.extras, sort_order: n,
            })),
          ),
        );
      }
      if (src.extras.length) {
        check(await sb.from("compra_extras").insert(src.extras.map((e) => ({ compra_id: newId, label: e.label, amount: e.amount, mode: e.mode }))));
      }
      return newId;
    },
    async addCompraItem(compraId, input) {
      const last = check(
        await sb.from("compra_items").select("sort_order").eq("compra_id", compraId).order("sort_order", { ascending: false }).limit(1),
      ) as { sort_order: number }[];
      check(await sb.from("compra_items").insert({ ...input, compra_id: compraId, sort_order: (last[0]?.sort_order ?? -1) + 1 }));
    },
    async updateCompraItem(id, input) {
      check(await sb.from("compra_items").update(input).eq("id", id));
    },
    async setCompraItemSkipped(id, skipped, reason) {
      check(await sb.from("compra_items").update({ skipped, skip_reason: skipped ? reason : "" }).eq("id", id));
    },
    async deleteCompraItem(id) {
      check(await sb.from("compra_items").delete().eq("id", id));
    },
    async addCompraExtra(compraId, input) {
      check(await sb.from("compra_extras").insert({ ...input, compra_id: compraId }));
    },
    async deleteCompraExtra(id) {
      check(await sb.from("compra_extras").delete().eq("id", id));
    },
    async addCompraPago(compraId, input) {
      const res = await sb.from("compra_pagos").insert({ ...input, compra_id: compraId });
      if (missingColumn(res.error)) {
        // Sin la migración del medio de pago solo se puede guardar como transferencia (el valor por defecto).
        if (input.payment_method !== "transferencia") {
          throw new StoreError("INVALID_ORDER", "Para elegir otro medio que no sea transferencia, primero hay que correr la migración 20261225000000_pagos_proveedor_medio.sql en Supabase.");
        }
        const { payment_method: _omit, ...rest } = input;
        void _omit;
        check(await sb.from("compra_pagos").insert({ ...rest, compra_id: compraId }));
        return;
      }
      check(res);
    },
    async deleteCompraPago(id) {
      check(await sb.from("compra_pagos").delete().eq("id", id));
    },
    async setVariantCost(variantId, cost) {
      if (!cost) {
        const res = await sb.from("variant_costs").delete().eq("variant_id", variantId);
        if (res.error?.code === "42P01" || res.error?.code === "PGRST205") return;
        check(res);
        return;
      }
      check(await sb.from("variant_costs").upsert({ variant_id: variantId, cost: cost.cost, margin_pct: cost.margin_pct, updated_at: new Date().toISOString() }));
    },
    async updateVariant(id, input) {
      check(await sb.from("product_variants").update(input).eq("id", id));
    },
    async deleteVariant(id) {
      check(await sb.from("product_variants").delete().eq("id", id));
    },
    async bulkUpdateStock(updates) {
      for (let i = 0; i < updates.length; i += 10) {
        await Promise.all(
          updates.slice(i, i + 10).map(async (u) =>
            check(await sb.from("product_variants").update({ price: u.price, stock: u.stock }).eq("id", u.variant_id)),
          ),
        );
      }
    },
    async listComboItems(comboVariantId) {
      const res = await sb
        .from("combo_items")
        .select("id, combo_variant_id, item_variant_id, quantity, item:product_variants!combo_items_item_variant_id_fkey(name, stock, price, product:products(name))")
        .eq("combo_variant_id", comboVariantId)
        .order("created_at");
      // Si todavía no se corrió la migración de combos, el panel sigue andando sin combos.
      if (res.error?.code === "42P01" || res.error?.code === "PGRST205") return [];
      const rows = check(res) as unknown as (Omit<ComboItem, "product_name" | "variant_name" | "stock"> & {
        item: { name: string; stock: number; price: number; product: { name: string } | null } | null;
      })[];
      return rows.map(({ item, ...r }) => ({
        ...r,
        product_name: item?.product?.name ?? "",
        variant_name: item?.name ?? "",
        stock: item?.stock ?? 0,
        price: item?.price ?? 0,
      }));
    },
    async syncComboCompareAt(variantIds) {
      const ids = [...new Set(variantIds)].filter((id) => UUID_RE.test(id));
      if (!ids.length) return;
      const list = ids.join(",");
      const found = await sb.from("combo_items").select("combo_variant_id").or(`combo_variant_id.in.(${list}),item_variant_id.in.(${list})`);
      // Sin la migración de combos no hay nada que sincronizar.
      if (found.error?.code === "42P01" || found.error?.code === "PGRST205") return;
      const combos = [...new Set((check(found) as { combo_variant_id: string }[]).map((r) => r.combo_variant_id))];
      if (!combos.length) return;
      const [pieces, own] = await Promise.all([
        sb.from("combo_items").select("combo_variant_id, quantity, item:product_variants!combo_items_item_variant_id_fkey(price)").in("combo_variant_id", combos),
        sb.from("product_variants").select("id, price, compare_at_price").in("id", combos),
      ]);
      const sum = new Map<string, number>();
      for (const r of check(pieces) as unknown as { combo_variant_id: string; quantity: number; item: { price: number } | null }[]) {
        sum.set(r.combo_variant_id, (sum.get(r.combo_variant_id) ?? 0) + r.quantity * (r.item?.price ?? 0));
      }
      for (const v of check(own) as { id: string; price: number; compare_at_price: number | null }[]) {
        const total = sum.get(v.id) ?? 0;
        const next = total > v.price ? total : null;
        if (next !== v.compare_at_price) check(await sb.from("product_variants").update({ compare_at_price: next }).eq("id", v.id));
      }
    },
    async setComboItem(comboVariantId, itemVariantId, quantity) {
      check(
        await sb
          .from("combo_items")
          .upsert({ combo_variant_id: comboVariantId, item_variant_id: itemVariantId, quantity }, { onConflict: "combo_variant_id,item_variant_id" }),
      );
    },
    async removeComboItem(id) {
      check(await sb.from("combo_items").delete().eq("id", id));
    },

    async addImage(productId, file, alt) {
      const ext = ALLOWED_IMAGE_TYPES[file.type];
      if (!ext) throw new StoreError("INVALID_ORDER", "Formato de imagen no permitido (usá JPG, PNG o WebP).");
      const filePath = `products/${productId}/${randomUUID()}.${ext}`;
      const up = await sb.storage.from(BUCKET).upload(filePath, file, { contentType: file.type, upsert: false });
      if (up.error) fail({ message: up.error.message });
      const last = check(
        await sb.from("product_images").select("sort_order").eq("product_id", productId).order("sort_order", { ascending: false }).limit(1),
      ) as { sort_order: number }[];
      const res = await sb
        .from("product_images")
        .insert({ product_id: productId, path: filePath, alt, sort_order: (last[0]?.sort_order ?? -1) + 1 })
        .select(IMAGE_FIELDS)
        .single();
      if (res.error) {
        await removeFiles([filePath]);
        fail(res.error);
      }
      return withUrls([res.data as RawImage])[0];
    },
    async deleteImage(id) {
      const img = check(await sb.from("product_images").select("path").eq("id", id).maybeSingle()) as { path: string } | null;
      if (!img) return;
      check(await sb.from("product_images").delete().eq("id", id));
      await removeFiles([img.path]);
    },

    async listOrders(filter) {
      let req = sb.from("orders").select("*").order("created_at", { ascending: false }).limit(300);
      if (filter.status) req = req.eq("status", filter.status);
      if (filter.payment_status) req = req.eq("payment_status", filter.payment_status);
      const q = filter.q ? sanitize(filter.q) : "";
      if (q) {
        const digits = q.replace(/\D/g, "");
        req = /^\D*\d+$/.test(q) && digits.length <= 9
          ? req.eq("number", Number(digits))
          : req.or(`customer_name.ilike.%${q}%,customer_email.ilike.%${q}%,customer_phone.ilike.%${q}%`);
      }
      return check(await req) as Order[];
    },

    async getOrder(id) {
      const row = check(
        await sb.from("orders").select("*, items:order_items(*), events:order_events(*)").eq("id", id).maybeSingle(),
      ) as OrderDetail | null;
      if (!row) return null;
      row.events.sort((a, b) => a.created_at.localeCompare(b.created_at));
      return row;
    },
    async updateOrderStatus(id, status, note) {
      check(await sb.rpc("admin_update_order_status", { p_order_id: id, p_status: status, p_note: note }));
    },
    async setPaymentStatus(id, status, note) {
      check(await sb.rpc("admin_set_payment_status", { p_order_id: id, p_status: status, p_note: note }));
    },
    async addOrderNote(id, note) {
      check(await sb.rpc("admin_add_order_note", { p_order_id: id, p_note: note }));
    },

    getSettings: () => store.getSettings(),
    async saveSettings(settings) {
      check(await sb.from("store_settings").update(settings).eq("id", 1));
    },

    async listSuppliers(q) {
      let req = sb.from("suppliers").select(`${SUPPLIER_FIELDS}, supplier_offers(count)`).order("active", { ascending: false }).order("name");
      if (q && sanitize(q)) req = req.ilike("name", `%${sanitize(q)}%`);
      const rows = check(await req) as unknown as (Supplier & { supplier_offers: { count: number }[] })[];
      return rows.map(({ supplier_offers, ...s }) => ({ ...s, offers_count: supplier_offers?.[0]?.count ?? 0 }));
    },

    async getSupplier(id) {
      const sup = check(await sb.from("suppliers").select(SUPPLIER_FIELDS).eq("id", id).maybeSingle()) as Supplier | null;
      if (!sup) return null;
      const offers = toOfferContext(
        check(await sb.from("supplier_offers").select(OFFER_WITH_CONTEXT).eq("supplier_id", id)) as unknown as RawOffer[],
      );
      const ids = offers.map((o) => o.id);
      const history = ids.length
        ? (check(
            await sb
              .from("supplier_price_history")
              .select("id, offer_id, cost, recorded_at, actor_email")
              .in("offer_id", ids)
              .order("recorded_at", { ascending: false })
              .limit(50),
          ) as PriceHistoryEntry[])
        : [];
      const [imgRows, claims, pos] = await Promise.all([
        sb.from("supplier_images").select("id, supplier_id, offer_id, path, caption, created_at").eq("supplier_id", id).order("created_at"),
        sb.from("quality_claims").select("*").eq("supplier_id", id).order("created_at", { ascending: false }),
        sb.from("purchase_orders").select(PO_FIELDS).eq("supplier_id", id).order("created_at", { ascending: false }),
      ]);
      const rawImages = check(imgRows) as (Omit<SupplierImage, "url"> & { path: string })[];
      const signed = rawImages.length
        ? (await sb.storage.from(SUPPLIER_BUCKET).createSignedUrls(rawImages.map((i) => i.path), 3600)).data ?? []
        : [];
      const detail: SupplierDetail = {
        ...sup,
        offers: offers.sort((a, b) => (a.product_name ?? "~").localeCompare(b.product_name ?? "~", "es")),
        history,
        images: rawImages.map(({ path: p, ...img }) => ({ ...img, url: signed.find((x) => x.path === p)?.signedUrl ?? "" })),
        claims: check(claims) as QualityClaim[],
        purchase_orders: (check(pos) as unknown as RawPO[]).map(toPOSummary),
      };
      return detail;
    },

    async createSupplier(input) {
      return check(await sb.from("suppliers").insert(input).select(SUPPLIER_FIELDS).single()) as Supplier;
    },
    async updateSupplier(id, input) {
      check(await sb.from("suppliers").update(input).eq("id", id));
    },
    async deleteSupplier(id) {
      check(await sb.from("suppliers").delete().eq("id", id));
    },

    async listOffers(filter = {}) {
      const rows = check(await sb.from("supplier_offers").select(OFFER_WITH_CONTEXT).limit(2000)) as unknown as RawOffer[];
      return toOfferContext(rows)
        .filter((o) => !filter.productId || o.product_id === filter.productId)
        .filter((o) => !filter.categoryId || o.category_id === filter.categoryId);
    },
    async createOffer(input) {
      check(await sb.from("supplier_offers").insert(input));
    },
    async updateOffer(id, input) {
      check(await sb.from("supplier_offers").update(input).eq("id", id));
    },
    async deleteOffer(id) {
      check(await sb.from("supplier_offers").delete().eq("id", id));
    },

    async addSupplierImage(supplierId, offerId, file, caption) {
      const ext = ALLOWED_IMAGE_TYPES[file.type];
      if (!ext) throw new StoreError("INVALID_ORDER", "Formato de imagen no permitido (usá JPG, PNG o WebP).");
      const filePath = `${supplierId}/${randomUUID()}.${ext}`;
      const up = await sb.storage.from(SUPPLIER_BUCKET).upload(filePath, file, { contentType: file.type, upsert: false });
      if (up.error) fail({ message: up.error.message });
      const res = await sb
        .from("supplier_images")
        .insert({ supplier_id: supplierId, offer_id: offerId, path: filePath, caption })
        .select("id, supplier_id, offer_id, caption, created_at")
        .single();
      if (res.error) {
        await sb.storage.from(SUPPLIER_BUCKET).remove([filePath]);
        fail(res.error);
      }
      const url = (await sb.storage.from(SUPPLIER_BUCKET).createSignedUrl(filePath, 3600)).data?.signedUrl ?? "";
      return { ...(res.data as Omit<SupplierImage, "url">), url };
    },
    async deleteSupplierImage(id) {
      const img = check(await sb.from("supplier_images").select("path").eq("id", id).maybeSingle()) as { path: string } | null;
      if (!img) return;
      check(await sb.from("supplier_images").delete().eq("id", id));
      await sb.storage.from(SUPPLIER_BUCKET).remove([img.path]);
    },

    async listStockMovements(filter = {}) {
      let req = sb
        .from("stock_movements")
        .select("id, variant_id, qty, kind, ref_type, ref_id, note, stock_after, actor_email, created_at, variant:product_variants(name, product:products(name))")
        .order("created_at", { ascending: false })
        .limit(filter.limit ?? 200);
      if (filter.variantId) req = req.eq("variant_id", filter.variantId);
      const rows = check(await req) as unknown as (StockMovement & { variant: { name: string; product: { name: string } | null } | null })[];
      return rows.map(({ variant, ...m }) => ({ ...m, variant_name: variant?.name ?? null, product_name: variant?.product?.name ?? null }));
    },
    async adjustStock(variantId, qty, note) {
      return check(await sb.rpc("admin_adjust_stock", { p_variant: variantId, p_qty: qty, p_note: note })) as number;
    },

    async listPurchaseOrders(filter = {}) {
      let req = sb.from("purchase_orders").select(PO_FIELDS).order("created_at", { ascending: false }).limit(300);
      if (filter.supplierId) req = req.eq("supplier_id", filter.supplierId);
      if (filter.status) req = req.eq("status", filter.status);
      return (check(await req) as unknown as RawPO[]).map(toPOSummary);
    },
    async getPurchaseOrder(id) {
      const po = check(await sb.from("purchase_orders").select(PO_FIELDS).eq("id", id).maybeSingle()) as unknown as RawPO | null;
      if (!po) return null;
      const [items, receipts] = await Promise.all([
        sb
          .from("purchase_order_items")
          .select("*, offer:supplier_offers(supplier_sku), variant:product_variants(name, product:products(name))")
          .eq("purchase_order_id", id),
        sb.from("purchase_receipts").select("id, note, actor_email, created_at").eq("purchase_order_id", id).order("created_at"),
      ]);
      type RawItem = PurchaseOrderDetail["items"][number] & {
        offer: { supplier_sku: string | null } | null;
        variant: { name: string; product: { name: string } | null } | null;
      };
      const detail: PurchaseOrderDetail = {
        ...toPOSummary(po),
        supplier_whatsapp: po.supplier?.whatsapp ?? "",
        supplier_min_order: po.supplier?.min_order ?? "",
        items: (check(items) as unknown as RawItem[]).map(({ offer, variant, ...i }) => ({
          ...i,
          supplier_sku: offer?.supplier_sku ?? null,
          variant_name: variant?.name ?? null,
          product_name: variant?.product?.name ?? null,
        })),
        receipts: check(receipts) as PurchaseOrderDetail["receipts"],
      };
      return detail;
    },
    async createPurchaseOrder(supplierId) {
      const sup = check(await sb.from("suppliers").select("shipping_cost").eq("id", supplierId).maybeSingle()) as { shipping_cost: number | null } | null;
      if (!sup) throw new StoreError("NOT_FOUND", "Proveedor inexistente.");
      const { data: claims } = await sb.auth.getClaims();
      const row = check(
        await sb
          .from("purchase_orders")
          .insert({ supplier_id: supplierId, shipping_cost: sup.shipping_cost, created_by_email: (claims?.claims?.email as string | undefined) ?? null })
          .select("id")
          .single(),
      ) as { id: string };
      return row.id;
    },
    async draftPurchaseOrderFor(supplierId) {
      const existing = check(
        await sb.from("purchase_orders").select("id").eq("supplier_id", supplierId).eq("status", "borrador").limit(1),
      ) as { id: string }[];
      return existing[0]?.id ?? admin.createPurchaseOrder(supplierId);
    },
    async updatePurchaseOrder(id, input) {
      const po = check(await sb.from("purchase_orders").select("status").eq("id", id).maybeSingle()) as { status: PurchaseOrderStatus } | null;
      if (!po) throw new StoreError("NOT_FOUND", "Orden inexistente.");
      if (po.status === "cancelada" || po.status === "recibida") throw new StoreError("INVALID_TRANSITION", "La orden ya está cerrada.");
      check(await sb.from("purchase_orders").update(input).eq("id", id));
    },
    async addPurchaseItem(poId, input) {
      const po = check(await sb.from("purchase_orders").select("status").eq("id", poId).maybeSingle()) as { status: PurchaseOrderStatus } | null;
      if (!po) throw new StoreError("NOT_FOUND", "Orden inexistente.");
      if (po.status !== "borrador") throw new StoreError("INVALID_TRANSITION", "Solo se pueden agregar productos a un borrador.");
      if (input.offer_id) {
        const same = check(
          await sb.from("purchase_order_items").select("id, qty_ordered").eq("purchase_order_id", poId).eq("offer_id", input.offer_id).limit(1),
        ) as { id: string; qty_ordered: number }[];
        if (same[0]) {
          check(await sb.from("purchase_order_items").update({ qty_ordered: same[0].qty_ordered + input.qty_ordered, unit_cost: input.unit_cost }).eq("id", same[0].id));
          return;
        }
      }
      check(await sb.from("purchase_order_items").insert({ ...input, purchase_order_id: poId }));
    },
    async updatePurchaseItem(itemId, qty, unitCost) {
      const it = check(await sb.from("purchase_order_items").select("purchase_order:purchase_orders(status)").eq("id", itemId).maybeSingle()) as unknown as
        | { purchase_order: { status: PurchaseOrderStatus } | null }
        | null;
      if (!it) throw new StoreError("NOT_FOUND", "Ítem inexistente.");
      if (it.purchase_order?.status !== "borrador") throw new StoreError("INVALID_TRANSITION", "Solo se editan órdenes en borrador.");
      if (qty < 1) throw new StoreError("INVALID_ORDER", "La cantidad debe ser al menos 1.");
      check(await sb.from("purchase_order_items").update({ qty_ordered: qty, unit_cost: unitCost }).eq("id", itemId));
    },
    async removePurchaseItem(itemId) {
      const it = check(await sb.from("purchase_order_items").select("purchase_order:purchase_orders(status)").eq("id", itemId).maybeSingle()) as unknown as
        | { purchase_order: { status: PurchaseOrderStatus } | null }
        | null;
      if (!it) return;
      if (it.purchase_order?.status !== "borrador") throw new StoreError("INVALID_TRANSITION", "Solo se editan órdenes en borrador.");
      check(await sb.from("purchase_order_items").delete().eq("id", itemId));
    },
    async setPurchaseOrderStatus(id, status) {
      const po = check(await sb.from("purchase_orders").select("status, items:purchase_order_items(qty_received, qty_defective)").eq("id", id).maybeSingle()) as unknown as
        | { status: PurchaseOrderStatus; items: { qty_received: number; qty_defective: number }[] }
        | null;
      if (!po) throw new StoreError("NOT_FOUND", "Orden inexistente.");
      if (status === "enviada") {
        if (po.status !== "borrador") throw new StoreError("INVALID_TRANSITION", "Solo se envían borradores.");
        if (!po.items.length) throw new StoreError("INVALID_ORDER", "La orden no tiene productos.");
        check(await sb.from("purchase_orders").update({ status, sent_at: new Date().toISOString() }).eq("id", id));
      } else {
        if (po.items.some((i) => i.qty_received + i.qty_defective > 0)) throw new StoreError("INVALID_TRANSITION", "No se puede cancelar: ya se recibió mercadería.");
        if (po.status === "cancelada" || po.status === "recibida") throw new StoreError("INVALID_TRANSITION", "La orden ya está cerrada.");
        check(await sb.from("purchase_orders").update({ status: "cancelada" }).eq("id", id));
      }
    },
    async receivePurchaseOrder(id, receiptKey, lines, note) {
      return check(
        await sb.rpc("receive_purchase_order", { p_po: id, p_receipt_key: receiptKey, p_lines: lines, p_note: note }),
      ) as PurchaseOrderStatus;
    },

    async listFulfillmentQueue() {
      return check(
        await sb
          .from("orders")
          .select("*")
          .eq("payment_status", "pagado")
          .not("status", "in", "(enviado,entregado,cancelado)")
          .order("created_at"),
      ) as Order[];
    },
    async markLabelsPrinted(ids) {
      const valid = ids.filter((id) => /^[0-9a-f-]{36}$/i.test(id));
      if (!valid.length) return 0;
      return check(await sb.rpc("admin_mark_labels_printed", { p_ids: valid })) as number;
    },
    async getPackingOrder(number) {
      const o = check(
        await sb
          .from("orders")
          .select("id, number, status, payment_status, shipping_method, customer_name, packed_at, items:order_items(variant_id, product_name, variant_name, quantity, sku, variant:product_variants(id, sku))")
          .eq("number", number)
          .maybeSingle(),
      ) as unknown as
        | (Omit<PackingOrder, "items"> & {
            items: { variant_id: string | null; product_name: string; variant_name: string; quantity: number; sku: string | null; variant: { id: string; sku: string | null } | null }[];
          })
        | null;
      if (!o) return null;
      return {
        ...o,
        items: o.items.map(({ variant, sku, ...i }) => ({
          ...i,
          codes: variant ? [variantBarcode(variant)] : sku ? [sku.toUpperCase()] : [],
        })),
      };
    },
    async markPacked(id) {
      check(await sb.rpc("admin_mark_packed", { p_order_id: id }));
    },
    async dispatchOrder(id, carrier, tracking) {
      check(await sb.rpc("admin_dispatch_order", { p_order_id: id, p_carrier: carrier, p_tracking: tracking }));
    },

    // ---------- Ventas en local, gastos y caja ----------
    async listVentasLocales(from, to) {
      const query = (fields: string) =>
        sb.from("ventas_locales").select(fields).gte("sold_on", from).lte("sold_on", to)
          .order("sold_on", { ascending: false }).order("number", { ascending: false }).limit(2000);
      let res = await query(VENTA_FIELDS);
      if (missingColumn(res.error)) res = await query(VENTA_FIELDS_SIN_TEL);
      return (checkCaja(res) as unknown as VentaLocal[]).map(sortVenta);
    },
    async listOrdersBetween(from, to) {
      return check(
        await sb.from("orders").select("*, items:order_items(product_name, variant_name, quantity)")
          .gte("created_at", `${from}T00:00:00-03:00`).lt("created_at", `${diaSiguiente(to)}T00:00:00-03:00`)
          .order("created_at", { ascending: false }).limit(2000),
      ) as unknown as OrderWithItems[];
    },
    async clientesData() {
      const orders = check(
        await sb.from("orders").select("id,number,customer_name,customer_phone,customer_email,total,created_at,status,payment_status")
          .order("created_at", { ascending: false }).limit(5000),
      ) as ClientesData["orders"];
      const q = (fields: string) => sb.from("ventas_locales").select(fields).order("created_at", { ascending: false }).limit(5000);
      let res = await q("id,number,customer,customer_phone,total,sold_on,created_at,status,channel");
      if (missingColumn(res.error)) res = await q("id,number,customer,total,sold_on,created_at,status,channel");
      // Sin la migración de ventas en local, los clientes salen solo de la web.
      const ventas = missingTable(res.error) ? [] : (check(res) as unknown as ClientesData["ventas"]).map((v) => ({ ...v, customer_phone: v.customer_phone ?? "" }));
      return { orders, ventas };
    },
    async createVentaLocal(input) {
      const res = await sb.rpc("admin_create_venta_local", { payload: input });
      if (missingTable(res.error)) throw new StoreError("NOT_FOUND", FALTA_MIGRACION);
      return check(res) as { id: string; number: number; total: number; repeated: boolean };
    },
    async anularVentaLocal(id, motivo) {
      const res = await sb.rpc("admin_anular_venta_local", { p_id: id, p_motivo: motivo });
      if (missingTable(res.error)) throw new StoreError("NOT_FOUND", FALTA_MIGRACION);
      check(res);
    },
    async listGastos(from, to) {
      return checkCaja(
        await sb.from("gastos").select(GASTO_FIELDS).gte("spent_on", from).lte("spent_on", to)
          .order("spent_on", { ascending: false }).order("created_at", { ascending: false }).limit(2000),
      ) as Gasto[];
    },
    async createGasto(input) {
      checkCaja(await sb.from("gastos").insert(input));
    },
    async deleteGasto(id) {
      checkCaja(await sb.from("gastos").delete().eq("id", id));
    },
    async caja(from, to) {
      // Pedidos web: por fecha del pedido en hora de Argentina (UTC-3).
      const desde = `${from}T00:00:00-03:00`;
      const hasta = `${diaSiguiente(to)}T00:00:00-03:00`;
      const [ventas, gastos, web, pagos] = await Promise.all([
        admin.listVentasLocales(from, to),
        admin.listGastos(from, to),
        sb.from("orders").select("total,payment_method,created_at").eq("payment_status", "pagado").neq("status", "cancelado")
          .gte("created_at", desde).lt("created_at", hasta).limit(5000),
        sb.from("compra_pagos").select("amount,paid_at,created_at,payment_method").gte("paid_at", from).lte("paid_at", to).limit(5000),
      ]);
      // Sin la migración del medio de pago, se deduce por la fecha de carga (ver medioPagoProveedor).
      const pagosRes = missingColumn(pagos.error)
        ? await sb.from("compra_pagos").select("amount,paid_at,created_at").gte("paid_at", from).lte("paid_at", to).limit(5000)
        : pagos;
      return {
        ventas,
        gastos,
        web: check(web) as { total: number; payment_method: "transferencia" | "mercadopago"; created_at: string }[],
        // Si no se corrió la migración de pagos a proveedores, la caja anda igual.
        pagos_proveedores: missingTable(pagosRes.error)
          ? []
          : (check(pagosRes) as { amount: number; paid_at: string; created_at: string; payment_method?: PagoProveedorMedio }[]).map((p) => ({
              amount: p.amount,
              paid_at: p.paid_at,
              payment_method: medioPagoProveedor(p),
            })),
      };
    },

    async listClaims(filter = {}) {
      let req = sb.from("quality_claims").select("*").order("created_at", { ascending: false }).limit(500);
      if (filter.supplierId) req = req.eq("supplier_id", filter.supplierId);
      if (filter.status) req = req.eq("status", filter.status);
      return check(await req) as QualityClaim[];
    },
    async createClaim(input) {
      const { data: claims } = await sb.auth.getClaims();
      check(await sb.from("quality_claims").insert({ ...input, actor_email: (claims?.claims?.email as string | undefined) ?? null }));
    },
    async resolveClaim(id, resolution) {
      check(await sb.from("quality_claims").update({ status: "resuelto", resolution: resolution.trim().slice(0, 500) }).eq("id", id));
    },
  };

  return { store, admin };
}

export const supabaseAuth: AuthProvider = {
  async getCurrentAdmin(): Promise<AdminUser | null> {
    const sb = await createSupabaseServerClient();
    const { data, error } = await sb.auth.getClaims();
    const userId = data?.claims?.sub;
    if (error || !userId) return null;
    const { data: profile } = await sb
      .from("admin_profiles")
      .select("user_id, email, display_name")
      .eq("user_id", userId)
      .maybeSingle();
    return profile ? { id: profile.user_id, email: profile.email, display_name: profile.display_name } : null;
  },

  async signIn(email, password) {
    const sb = await createSupabaseServerClient();
    const { data, error } = await sb.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
    if (error || !data.user) return { ok: false, error: "Email o contraseña incorrectos." };
    const { data: partner } = await sb.rpc("tc_is_partner");
    if (partner !== true) {
      await sb.auth.signOut();
      return { ok: false, error: "Tu usuario no tiene acceso al panel." };
    }
    return { ok: true };
  },

  async mfaState() {
    const sb = await createSupabaseServerClient();
    const { data: claims } = await sb.auth.getClaims();
    if (!claims?.claims?.sub) return "sin_sesion";
    const { data: partner } = await sb.rpc("tc_is_partner");
    if (partner !== true) return "sin_sesion";
    const { data: aal } = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
    if (aal?.currentLevel === "aal2") return "ok";
    if (aal?.nextLevel === "aal2") return "verificar";
    return "activar";
  },

  async mfaEnroll() {
    const sb = await createSupabaseServerClient();
    // Borra intentos anteriores sin terminar (si no, Supabase no deja crear otro).
    const { data: factors } = await sb.auth.mfa.listFactors();
    for (const f of factors?.all ?? []) {
      if (f.factor_type === "totp" && f.status === "unverified") await sb.auth.mfa.unenroll({ factorId: f.id });
    }
    const { data, error } = await sb.auth.mfa.enroll({ factorType: "totp", issuer: site.name, friendlyName: `Celular ${new Date().toISOString().slice(0, 16)}` });
    if (error || !data) throw new Error(error?.message ?? "No se pudo iniciar la vinculación");
    return { factorId: data.id, qr: data.totp.qr_code, secret: data.totp.secret };
  },

  async mfaVerify(code, factorId) {
    const sb = await createSupabaseServerClient();
    let id = factorId;
    if (!id) {
      const { data } = await sb.auth.mfa.listFactors();
      id = data?.totp?.[0]?.id;
    }
    if (!id) return { ok: false, error: "No hay ninguna app vinculada." };
    const { error } = await sb.auth.mfa.challengeAndVerify({ factorId: id, code });
    if (error) return { ok: false, error: "Código incorrecto o vencido. Probá con el que aparece ahora en la app." };
    return { ok: true };
  },

  async signOut() {
    const sb = await createSupabaseServerClient();
    await sb.auth.signOut();
  },
};
