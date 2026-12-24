/**
 * Tipos de dominio compartidos por la tienda, el panel y los dos backends
 * de datos (Supabase y modo DEMO local).
 *
 * Todos los importes se manejan en CENTAVOS de peso argentino (enteros).
 */

export type Category = {
  id: string;
  slug: string;
  name: string;
  description: string;
  sort_order: number;
  active: boolean;
};

export type Product = {
  id: string;
  slug: string;
  name: string;
  description: string;
  category_id: string | null;
  active: boolean;
  featured: boolean;
  is_demo: boolean;
  created_at: string;
  updated_at: string;
};

export type Variant = {
  id: string;
  product_id: string;
  name: string;
  sku: string | null;
  price: number;
  compare_at_price: number | null;
  stock: number;
  active: boolean;
  sort_order: number;
  /** Peso en gramos y medidas en cm del producto embalado (para cotizar el envío). */
  weight_g: number | null;
  length_cm: number | null;
  width_cm: number | null;
  height_cm: number | null;
};

/** Pieza de un combo: otro producto de la tienda que va adentro. */
export type ComboItem = {
  id: string;
  combo_variant_id: string;
  item_variant_id: string;
  quantity: number;
  product_name: string;
  variant_name: string;
  /** Stock actual de la pieza. */
  stock: number;
  /** Precio de venta de la pieza (para la suma tachada del combo). */
  price: number;
};

/** Peso y medidas de un bulto (gramos y cm). */
export type Parcel = { weight_g: number | null; length_cm: number | null; width_cm: number | null; height_cm: number | null };

export type ProductImage = {
  id: string;
  product_id: string;
  path: string;
  url: string;
  alt: string;
  sort_order: number;
};

export type ProductDetail = Product & {
  category: Category | null;
  variants: Variant[];
  images: ProductImage[];
};

/** Versión resumida para grillas y listados. */
export type ProductCard = {
  id: string;
  slug: string;
  name: string;
  is_demo: boolean;
  featured: boolean;
  category_name: string | null;
  image: ProductImage | null;
  min_price: number | null;
  max_price: number | null;
  compare_at_price: number | null;
  in_stock: boolean;
};

export type ProductSort = "relevancia" | "precio-asc" | "precio-desc" | "nuevos";

export type ProductQuery = {
  categorySlug?: string;
  q?: string;
  featured?: boolean;
  sort?: ProductSort;
  limit?: number;
};

/** Datos frescos de una variante para mostrar el carrito y validar stock. */
export type CartVariantInfo = {
  variant_id: string;
  product_id: string;
  product_slug: string;
  product_name: string;
  variant_name: string;
  price: number;
  stock: number;
  available: boolean;
  image_url: string | null;
} & Parcel;

export const ORDER_STATUSES = [
  "nuevo",
  "confirmado",
  "preparando",
  "enviado",
  "entregado",
  "cancelado",
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const PAYMENT_STATUSES = ["pendiente", "pagado", "reembolsado"] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

/** "envio_coordinar" queda solo para pedidos viejos: el checkout ofrece retiro o Correo Argentino. */
export const SHIPPING_METHODS = ["retiro", "correo", "envio_coordinar"] as const;
export type ShippingMethod = (typeof SHIPPING_METHODS)[number];

export const PAYMENT_METHODS = ["mercadopago", "transferencia"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export type OrderItem = {
  id: string;
  order_id: string;
  product_id: string | null;
  variant_id: string | null;
  product_name: string;
  variant_name: string;
  sku: string | null;
  unit_price: number;
  quantity: number;
  line_total: number;
};

export type OrderEvent = {
  id: string;
  order_id: string;
  type: "creado" | "estado" | "pago" | "nota";
  from_value: string | null;
  to_value: string | null;
  note: string | null;
  actor_email: string | null;
  created_at: string;
};

export type Order = {
  id: string;
  number: number;
  public_token: string;
  status: OrderStatus;
  payment_status: PaymentStatus;
  payment_method: PaymentMethod;
  shipping_method: ShippingMethod;
  customer_name: string;
  customer_email: string;
  customer_phone: string;
  customer_dni: string | null;
  address_street: string | null;
  address_number: string | null;
  address_apartment: string | null;
  address_city: string | null;
  address_province: string | null;
  address_postal_code: string | null;
  notes: string | null;
  subtotal: number;
  /** null = costo de envío a coordinar con el cliente. */
  shipping_cost: number | null;
  total: number;
  created_at: string;
  updated_at: string;
  label_printed_at: string | null;
  packed_at: string | null;
  packed_by_email: string | null;
  carrier: string | null;
  tracking_number: string | null;
  dispatched_at: string | null;
  /** Servicio con el que se cotizó el envío (ej. "Correo Argentino · Clásico a domicilio"). */
  shipping_service: string | null;
  mp_payment_id: string | null;
  /** Cuándo se cargó el envío en MiCorreo. */
  shipping_imported_at: string | null;
};

export type OrderDetail = Order & { items: OrderItem[]; events: OrderEvent[] };

/** Vista pública de un pedido (página de confirmación para el cliente). */
export type PublicOrder = Pick<
  Order,
  | "number"
  | "status"
  | "payment_status"
  | "payment_method"
  | "shipping_method"
  | "customer_name"
  | "address_city"
  | "address_province"
  | "subtotal"
  | "shipping_cost"
  | "total"
  | "created_at"
  | "carrier"
  | "tracking_number"
> & {
  items: Pick<OrderItem, "product_name" | "variant_name" | "unit_price" | "quantity" | "line_total">[];
};

export type StoreSettings = {
  transfer_bank: string;
  transfer_holder: string;
  transfer_cuit: string;
  transfer_cbu: string;
  transfer_alias: string;
  transfer_instructions: string;
  contact_email: string;
  contact_whatsapp: string;
  /** Usuario o enlace de Instagram (ej.: @lafaustina). */
  contact_instagram: string;
  pickup_address: string;
  pickup_hours: string;
  business_legal_name: string;
  business_cuit: string;
  business_address: string;
  /** Monto en pesos (sin centavos) desde el que el envío es gratis. Vacío = nunca. */
  free_shipping_min: string;
  /** WhatsApp exclusivo para recibir comprobantes de transferencia. */
  receipts_whatsapp: string;
  /** Código postal de despacho. */
  shipping_origin_cp: string;
  /** Pesos de la recomendación de compra: "precio,calidad,demora,reclamos". */
  reco_weights: string;
};

export const EMPTY_SETTINGS: StoreSettings = {
  transfer_bank: "",
  transfer_holder: "",
  transfer_cuit: "",
  transfer_cbu: "",
  transfer_alias: "",
  transfer_instructions: "",
  contact_email: "",
  contact_whatsapp: "",
  contact_instagram: "",
  pickup_address: "",
  pickup_hours: "",
  business_legal_name: "",
  business_cuit: "",
  business_address: "",
  free_shipping_min: "100000",
  receipts_whatsapp: "",
  shipping_origin_cp: "1980",
  reco_weights: "40,35,15,10",
};

export type AdminUser = {
  id: string;
  email: string;
  display_name: string;
};

export type DashboardStats = {
  orders_new: number;
  orders_payment_pending: number;
  variants_out_of_stock: number;
  products_active: number;
  recent_orders: Order[];
};

// ---------- Proveedores (solo panel; los costos nunca son públicos) ----------

export const SUPPLIER_KINDS = ["proveedor", "fabricante", "artesano"] as const;
export type SupplierKind = (typeof SUPPLIER_KINDS)[number];

export type Supplier = {
  id: string;
  name: string;
  kind: SupplierKind;
  /** Costo de envío del proveedor por pedido, en centavos (null = sin dato / a cargo de ellos). */
  shipping_cost: number | null;
  commercial_terms: string;
  warranty: string;
  contact_name: string;
  whatsapp: string;
  email: string;
  city: string;
  province: string;
  cuit: string;
  payment_terms: string;
  lead_time_days: number | null;
  min_order: string;
  rating: number | null;
  notes: string;
  active: boolean;
  created_at: string;
  updated_at: string;
};

export type SupplierWithStats = Supplier & { offers_count: number };

export type SupplierOffer = {
  id: string;
  supplier_id: string;
  variant_id: string | null;
  supplier_sku: string | null;
  description: string;
  /** Costo en centavos (precio que nos cobra el proveedor). */
  cost: number;
  min_qty: number | null;
  /** Calidad 1 (mala) a 5 (excelente). */
  quality: number | null;
  lead_time_days: number | null;
  price_updated_at: string;
  notes: string;
  /** Observaciones de calidad estructuradas. */
  finish: string;
  material: string;
  active: boolean;
  /** Día de la última compra a este proveedor (se completa al recibir un pedido). */
  last_bought_at?: string | null;
  created_at: string;
};

/** Oferta con datos del proveedor y de nuestra variante para comparar. */
export type OfferWithContext = SupplierOffer & {
  supplier_name: string;
  supplier_active: boolean;
  supplier_lead_time_days: number | null;
  supplier_shipping_cost: number | null;
  /** Reclamos de calidad abiertos o resueltos vinculados a esta oferta. */
  claims_count: number;
  product_id: string | null;
  product_name: string | null;
  category_id: string | null;
  variant_name: string | null;
  /** Nuestro precio de venta de la variante vinculada. */
  variant_price: number | null;
};

export type PriceHistoryEntry = {
  id: string;
  offer_id: string;
  cost: number;
  recorded_at: string;
  actor_email: string | null;
};

export type SupplierImage = { id: string; supplier_id: string; offer_id: string | null; url: string; caption: string; created_at: string };

export type SupplierDetail = Supplier & {
  offers: OfferWithContext[];
  history: PriceHistoryEntry[];
  images: SupplierImage[];
  claims: QualityClaim[];
  purchase_orders: PurchaseOrderSummary[];
};

// ---------- Libro de movimientos de stock ----------

export const MOVEMENT_KINDS = ["venta", "cancelacion", "compra", "ajuste", "devolucion", "defectuoso", "conteo", "inicial"] as const;
export type MovementKind = (typeof MOVEMENT_KINDS)[number];

export type StockMovement = {
  id: string;
  variant_id: string;
  qty: number;
  kind: MovementKind;
  ref_type: string | null;
  ref_id: string | null;
  note: string | null;
  stock_after: number;
  actor_email: string | null;
  created_at: string;
  product_name?: string | null;
  variant_name?: string | null;
};

// ---------- Compras a proveedores ----------

export const PO_STATUSES = ["borrador", "enviada", "recibida_parcial", "recibida", "cancelada"] as const;
export type PurchaseOrderStatus = (typeof PO_STATUSES)[number];

export type PurchaseOrderItem = {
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
  product_name: string | null;
  variant_name: string | null;
  supplier_sku: string | null;
};

export type PurchaseOrderSummary = {
  id: string;
  number: number;
  supplier_id: string;
  supplier_name: string;
  status: PurchaseOrderStatus;
  shipping_cost: number | null;
  expected_date: string | null;
  notes: string;
  sent_at: string | null;
  received_at: string | null;
  created_by_email: string | null;
  created_at: string;
  items_count: number;
  units: number;
  total: number;
};

export type PurchaseReceipt = { id: string; note: string | null; actor_email: string | null; created_at: string };

export type PurchaseOrderDetail = PurchaseOrderSummary & {
  items: PurchaseOrderItem[];
  receipts: PurchaseReceipt[];
  supplier_whatsapp: string;
  supplier_min_order: string;
};

export type ReceiptLine = { item_id: string; qty_good: number; qty_defective: number; invoiced_unit_cost: number | null };

// ---------- Calidad ----------

export type QualityClaim = {
  id: string;
  supplier_id: string;
  offer_id: string | null;
  purchase_order_id: string | null;
  variant_id: string | null;
  reason: string;
  qty: number;
  status: "abierto" | "resuelto";
  resolution: string;
  actor_email: string | null;
  created_at: string;
};

/** Datos mínimos para el puesto de armado. */
export type PackingOrder = {
  id: string;
  number: number;
  status: OrderStatus;
  payment_status: PaymentStatus;
  shipping_method: ShippingMethod;
  customer_name: string;
  packed_at: string | null;
  items: { variant_id: string | null; product_name: string; variant_name: string; quantity: number; codes: string[] }[];
};

/** Pedido completo para el servidor (cobro con Mercado Pago y carga del envío). */
export type ServerOrder = Pick<
  Order,
  | "id" | "number" | "public_token" | "status" | "payment_status" | "payment_method" | "shipping_method" | "shipping_service"
  | "customer_name" | "customer_email" | "customer_phone" | "customer_dni"
  | "address_street" | "address_number" | "address_apartment" | "address_city" | "address_province" | "address_postal_code"
  | "subtotal" | "shipping_cost" | "total" | "mp_payment_id" | "shipping_imported_at"
> & {
  items: (Pick<OrderItem, "product_name" | "variant_name" | "sku" | "unit_price" | "quantity" | "line_total"> & Parcel)[];
};

export type MarkPaidResult = "ok" | "ya_pagado" | "cancelado" | "monto" | "no_encontrado";

// ---------- Compras simples (carrito de compra; solo panel) ----------

export const COMPRA_STATUSES = ["armando", "comprado", "recibido"] as const;
export type CompraStatus = (typeof COMPRA_STATUSES)[number];

export const DELIVERY_METHODS = ["retiro", "envio"] as const;
export type DeliveryMethod = (typeof DELIVERY_METHODS)[number];

export type Compra = {
  id: string;
  name: string;
  status: CompraStatus;
  note: string;
  created_at: string;
  updated_at: string;
  received_at: string | null;
  /** Un pedido = un proveedor. */
  supplier_id: string | null;
  supplier_name: string;
  supplier_phone: string;
  /** Retiramos nosotros o lo manda el proveedor. */
  delivery_method: DeliveryMethod | null;
  /** Fecha estimada de llegada / retiro (YYYY-MM-DD). */
  expected_at: string | null;
  /** Cuándo lo despachó el proveedor (YYYY-MM-DD). */
  shipped_at: string | null;
  tracking: string;
};

/** Gasto extra por unidad de un producto (ej.: grabado). Centavos. */
export type CompraItemExtra = { label: string; amount: number };

export type CompraItem = {
  id: string;
  compra_id: string;
  /** Producto nuestro (variante) al que corresponde; null = sin vincular. */
  variant_id: string | null;
  product_name: string;
  supplier_name: string;
  supplier_phone: string;
  qty: number;
  /** Centavos por unidad. */
  unit_cost: number;
  /** Precio de venta por unidad, en centavos (null = sin definir). */
  sale_price: number | null;
  /** "No se pidió" (ej.: el proveedor no tenía stock). No suma ni entra al stock. */
  skipped: boolean;
  skip_reason: string;
  extras: CompraItemExtra[];
  sort_order: number;
  created_at: string;
};

/** Gasto del pedido entero: se prorratea entre los productos o queda como gasto único. */
export type CompraExtra = { id: string; compra_id: string; label: string; amount: number; mode: "prorratear" | "unico"; created_at: string };
export type CompraPago = { id: string; compra_id: string; amount: number; paid_at: string; note: string; created_at: string; payment_method: PagoProveedorMedio };

export type CompraItemInput = Pick<CompraItem, "variant_id" | "product_name" | "supplier_name" | "supplier_phone" | "qty" | "unit_cost" | "sale_price" | "extras">;

export type CompraDetail = Compra & { items: CompraItem[]; extras: CompraExtra[]; pagos: CompraPago[] };
export type CompraSummary = Compra & { items: number; units: number; total_cost: number; total_sale: number; paid: number };

export type CompraUpdate = Pick<Compra, "name" | "status" | "note" | "delivery_method" | "expected_at" | "shipped_at" | "tracking">;
/** Elegir el proveedor de un pedido que no lo tenía (así se conecta con sus precios). */
export type CompraSupplierUpdate = Pick<Compra, "supplier_id" | "supplier_name" | "supplier_phone">;
export type CompraCreate = Pick<Compra, "name" | "supplier_id" | "supplier_name" | "supplier_phone">;

// ---------- Ventas en local, gastos y caja ----------

/** Por dónde se hizo la venta que no pasó por la tienda web. */
export const VENTA_CHANNELS = ["local", "whatsapp", "instagram", "otro"] as const;
export type VentaChannel = (typeof VENTA_CHANNELS)[number];

/** Cómo entró (o salió) la plata. */
export const CAJA_METHODS = ["efectivo", "transferencia", "mercadopago", "otro"] as const;
export type CajaMethod = (typeof CAJA_METHODS)[number];
/**
 * Con qué se pagó a un proveedor: un medio de la caja, o la inversión inicial
 * de los socios (esa plata no sale de la caja).
 */
export const PAGO_PROVEEDOR_MEDIOS = [...CAJA_METHODS, "inversion"] as const;
export type PagoProveedorMedio = (typeof PAGO_PROVEEDOR_MEDIOS)[number];

export type VentaLocalItem = {
  id: string;
  venta_id: string;
  variant_id: string | null;
  product_name: string;
  qty: number;
  /** Centavos por unidad (0 si es regalo). */
  unit_price: number;
  is_gift: boolean;
  /** Costo por unidad al momento de la venta; null = sin costo cargado. */
  unit_cost: number | null;
  sort_order: number;
};

export type VentaLocal = {
  id: string;
  number: number;
  /** Día de la venta (YYYY-MM-DD, hora de Argentina). */
  sold_on: string;
  channel: VentaChannel;
  payment_method: CajaMethod;
  customer: string;
  /** Teléfono del cliente (opcional, "" si no se cargó). */
  customer_phone: string;
  note: string;
  subtotal: number;
  discount: number;
  total: number;
  cost_total: number;
  status: "registrada" | "anulada";
  actor_email: string | null;
  created_at: string;
  anulada_at: string | null;
  anulada_motivo: string;
  items: VentaLocalItem[];
};

export type VentaLocalInput = {
  /** Clave única del formulario: apretar dos veces no registra dos ventas. */
  client_key: string;
  sold_on: string;
  channel: VentaChannel;
  payment_method: CajaMethod;
  customer: string;
  /** Teléfono del cliente (opcional). */
  customer_phone?: string;
  note: string;
  /** Centavos. */
  discount: number;
  items: { variant_id: string; qty: number; unit_price: number; gift: boolean }[];
};

export type Gasto = {
  id: string;
  spent_on: string;
  detail: string;
  amount: number;
  payment_method: CajaMethod;
  actor_email: string | null;
  created_at: string;
};
export type GastoInput = Pick<Gasto, "spent_on" | "detail" | "amount" | "payment_method">;

/** Lo que hace falta para armar la caja de un período (fechas YYYY-MM-DD, ambas incluidas). */
export type CajaData = {
  ventas: VentaLocal[];
  gastos: Gasto[];
  /** Pedidos web pagados (no cancelados), por fecha del pedido. */
  web: { total: number; payment_method: PaymentMethod; created_at: string }[];
  /** Pagos a proveedores cargados en Compras (se restan de la caja de su medio). */
  pagos_proveedores: { amount: number; paid_at: string; payment_method: PagoProveedorMedio }[];
};

/** Pedido web con sus productos, para la lista de todas las ventas. */
export type OrderWithItems = Order & { items: { product_name: string; variant_name: string; quantity: number }[] };

/** Lo mínimo de cada venta para armar la lista de clientes. */
export type ClientesData = {
  orders: Pick<Order, "id" | "number" | "customer_name" | "customer_phone" | "customer_email" | "total" | "created_at" | "status" | "payment_status">[];
  ventas: Pick<VentaLocal, "id" | "number" | "customer" | "customer_phone" | "total" | "sold_on" | "created_at" | "status" | "channel">[];
};
