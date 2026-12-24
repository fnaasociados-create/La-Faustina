import type {
  AdminUser,
  CartVariantInfo,
  Category,
  DashboardStats,
  Order,
  OrderDetail,
  OrderStatus,
  PaymentStatus,
  Product,
  ProductCard,
  ProductDetail,
  ProductImage,
  ProductQuery,
  PublicOrder,
  StoreSettings,
  Variant,
  OfferWithContext,
  Supplier,
  SupplierDetail,
  SupplierWithStats,
  PurchaseOrderDetail,
  PurchaseOrderStatus,
  PurchaseOrderSummary,
  QualityClaim,
  ReceiptLine,
  StockMovement,
  SupplierImage,
  PackingOrder,
  MarkPaidResult,
  ServerOrder,
  CompraCreate,
  CompraDetail,
  CompraExtra,
  CompraPago,
  CompraUpdate,
  CompraSupplierUpdate,
  CompraItemInput,
  CompraSummary,
  CajaData,
  Gasto,
  GastoInput,
  VentaLocal,
  VentaLocalInput,
  OrderWithItems,
  ClientesData,
  ComboItem,
} from "@/lib/types";
import type {
  CategoryInput,
  CheckoutInput,
  OfferInput,
  ClaimInput,
  PurchaseItemInput,
  PurchaseOrderInput,
  ProductInput,
  SupplierInput,
  VariantInput,
} from "@/lib/validation";

/** Error de negocio con un código estable y un mensaje apto para mostrar. */
export class StoreError extends Error {
  constructor(
    public code:
      | "VARIANT_UNAVAILABLE"
      | "INSUFFICIENT_STOCK"
      | "INVALID_ORDER"
      | "INVALID_TRANSITION"
      | "NOT_FOUND"
      | "FORBIDDEN"
      | "CONFLICT",
    message: string,
  ) {
    super(message);
  }
}

export type OrderFilter = {
  status?: OrderStatus;
  payment_status?: PaymentStatus;
  q?: string;
};

export type StockUpdate = { variant_id: string; price: number; stock: number };

/** Datos para crear un pedido: lo del checkout más el envío que cotizó el servidor. */
export type CreateOrderInput = CheckoutInput & { shipping_cost: number; shipping_service: string | null };

/** Lectura pública (tienda). */
export interface StoreRepository {
  listCategories(): Promise<Category[]>;
  getCategoryBySlug(slug: string): Promise<Category | null>;
  listProducts(query: ProductQuery): Promise<ProductCard[]>;
  getProductBySlug(slug: string): Promise<ProductDetail | null>;
  getCartVariants(variantIds: string[]): Promise<CartVariantInfo[]>;
  createOrder(input: CreateOrderInput): Promise<{ number: number; public_token: string }>;
  getPublicOrder(token: string): Promise<PublicOrder | null>;
  getSettings(): Promise<StoreSettings>;

  // Solo servidor (protegidas en la base con SERVER_DB_KEY).
  serverGetOrder(token: string): Promise<ServerOrder | null>;
  serverMarkPaidMP(token: string, paymentId: string, amount: number): Promise<MarkPaidResult>;
  serverNoteOrder(token: string, note: string, imported?: boolean): Promise<void>;
}

/** Operaciones del panel. Siempre se invocan después de verificar al administrador. */
/** Costo privado de una variante (centavos) y % de ganancia usado para el precio. */
export type VariantCost = { cost: number; margin_pct: number | null };

export interface AdminRepository {
  dashboard(): Promise<DashboardStats>;

  listCategories(): Promise<Category[]>;
  createCategory(input: CategoryInput): Promise<Category>;
  updateCategory(id: string, input: CategoryInput): Promise<void>;

  listProducts(q?: string): Promise<(Product & { category_name: string | null; variants: Variant[]; images: ProductImage[] })[]>;
  getProduct(id: string): Promise<ProductDetail | null>;
  createProduct(input: ProductInput): Promise<Product>;
  updateProduct(id: string, input: ProductInput): Promise<void>;
  deleteProduct(id: string): Promise<void>;
  deleteDemoProducts(): Promise<number>;

  createVariant(productId: string, input: VariantInput): Promise<string>;
  /** Costos privados (en centavos) y % de ganancia, por variante. */
  getVariantCosts(variantIds: string[]): Promise<Record<string, VariantCost>>;
  setVariantCost(variantId: string, cost: VariantCost | null): Promise<void>;

  // Compras (un pedido = un proveedor)
  listCompras(): Promise<CompraSummary[]>;
  getCompra(id: string): Promise<CompraDetail | null>;
  createCompra(input: CompraCreate): Promise<string>;
  updateCompra(id: string, input: CompraUpdate): Promise<void>;
  setCompraSupplier(id: string, input: CompraSupplierUpdate): Promise<void>;
  /** Llegó el pedido: suma al stock los productos pedidos (una sola vez). Devuelve unidades sumadas. */
  receiveCompra(id: string): Promise<number>;
  deleteCompra(id: string): Promise<void>;
  duplicateCompra(id: string, name: string): Promise<string>;
  addCompraItem(compraId: string, input: CompraItemInput): Promise<void>;
  updateCompraItem(id: string, input: CompraItemInput): Promise<void>;
  setCompraItemSkipped(id: string, skipped: boolean, reason: string): Promise<void>;
  deleteCompraItem(id: string): Promise<void>;
  addCompraExtra(compraId: string, input: Pick<CompraExtra, "label" | "amount" | "mode">): Promise<void>;
  deleteCompraExtra(id: string): Promise<void>;
  addCompraPago(compraId: string, input: Pick<CompraPago, "amount" | "paid_at" | "note" | "payment_method">): Promise<void>;
  deleteCompraPago(id: string): Promise<void>;
  updateVariant(id: string, input: VariantInput): Promise<void>;
  deleteVariant(id: string): Promise<void>;
  bulkUpdateStock(updates: StockUpdate[]): Promise<void>;
  /** Piezas de un combo (vacío si la variante no es un combo). */
  listComboItems(comboVariantId: string): Promise<ComboItem[]>;
  /** Suma una pieza al combo (si ya estaba, cambia la cantidad). */
  setComboItem(comboVariantId: string, itemVariantId: string, quantity: number): Promise<void>;
  removeComboItem(id: string): Promise<void>;
  /**
   * Precio tachado de los combos: la suma de los precios de sus piezas.
   * Recibe variantes que cambiaron (piezas o combos) y actualiza los combos afectados.
   */
  syncComboCompareAt(variantIds: string[]): Promise<void>;

  addImage(productId: string, file: File, alt: string): Promise<ProductImage>;
  deleteImage(id: string): Promise<void>;

  listOrders(filter: OrderFilter): Promise<Order[]>;
  getOrder(id: string): Promise<OrderDetail | null>;
  updateOrderStatus(id: string, status: OrderStatus, note: string | null): Promise<void>;
  setPaymentStatus(id: string, status: PaymentStatus, note: string | null): Promise<void>;
  addOrderNote(id: string, note: string): Promise<void>;

  getSettings(): Promise<StoreSettings>;
  saveSettings(settings: StoreSettings): Promise<void>;

  // Proveedores
  listSuppliers(q?: string): Promise<SupplierWithStats[]>;
  getSupplier(id: string): Promise<SupplierDetail | null>;
  createSupplier(input: SupplierInput): Promise<Supplier>;
  updateSupplier(id: string, input: SupplierInput): Promise<void>;
  deleteSupplier(id: string): Promise<void>;
  /** Ofertas con contexto, opcionalmente de un producto o categoría. */
  listOffers(filter?: { productId?: string; categoryId?: string }): Promise<OfferWithContext[]>;
  createOffer(input: OfferInput): Promise<void>;
  updateOffer(id: string, input: OfferInput): Promise<void>;
  deleteOffer(id: string): Promise<void>;

  // Fotos y muestras de proveedores (privadas)
  addSupplierImage(supplierId: string, offerId: string | null, file: File, caption: string): Promise<SupplierImage>;
  deleteSupplierImage(id: string): Promise<void>;

  // Libro de movimientos de stock
  listStockMovements(filter?: { variantId?: string; limit?: number }): Promise<StockMovement[]>;
  /** Ajuste manual con motivo obligatorio (queda en el libro). */
  adjustStock(variantId: string, qty: number, note: string): Promise<number>;

  // Órdenes de compra
  listPurchaseOrders(filter?: { supplierId?: string; status?: PurchaseOrderStatus }): Promise<PurchaseOrderSummary[]>;
  getPurchaseOrder(id: string): Promise<PurchaseOrderDetail | null>;
  createPurchaseOrder(supplierId: string): Promise<string>;
  /** Devuelve el borrador abierto del proveedor o crea uno nuevo. */
  draftPurchaseOrderFor(supplierId: string): Promise<string>;
  updatePurchaseOrder(id: string, input: PurchaseOrderInput): Promise<void>;
  addPurchaseItem(poId: string, input: PurchaseItemInput): Promise<void>;
  updatePurchaseItem(itemId: string, qty: number, unitCost: number): Promise<void>;
  removePurchaseItem(itemId: string): Promise<void>;
  setPurchaseOrderStatus(id: string, status: "enviada" | "cancelada"): Promise<void>;
  receivePurchaseOrder(id: string, receiptKey: string, lines: ReceiptLine[], note: string | null): Promise<PurchaseOrderStatus>;

  // Depósito
  /** Pedidos pagados que faltan preparar o despachar. */
  listFulfillmentQueue(): Promise<Order[]>;
  markLabelsPrinted(ids: string[]): Promise<number>;
  /** Busca un pedido por número (escaneo) con los códigos aceptados de cada producto. */
  getPackingOrder(number: number): Promise<PackingOrder | null>;
  markPacked(id: string): Promise<void>;
  dispatchOrder(id: string, carrier: string, tracking: string): Promise<void>;

  // Ventas en local (WhatsApp, Instagram, en persona), gastos y caja
  /** Ventas del período (fechas YYYY-MM-DD incluidas), las más nuevas primero. */
  listVentasLocales(from: string, to: string): Promise<VentaLocal[]>;
  /** Registra la venta y descuenta el stock (todo o nada). Idempotente por client_key. */
  createVentaLocal(input: VentaLocalInput): Promise<{ id: string; number: number; total: number; repeated: boolean }>;
  /** Anula la venta y devuelve el stock (una sola vez). */
  anularVentaLocal(id: string, motivo: string): Promise<void>;
  listGastos(from: string, to: string): Promise<Gasto[]>;
  createGasto(input: GastoInput): Promise<void>;
  deleteGasto(id: string): Promise<void>;
  /** Pedidos web del período (fecha del pedido en hora de Argentina), con sus productos. */
  listOrdersBetween(from: string, to: string): Promise<OrderWithItems[]>;
  /** Ventas web y en local (las últimas miles) para armar la lista de clientes. */
  clientesData(): Promise<ClientesData>;
  /** Todo lo que entra y sale en el período, para la caja. */
  caja(from: string, to: string): Promise<CajaData>;

  // Calidad
  listClaims(filter?: { supplierId?: string; status?: "abierto" | "resuelto" }): Promise<QualityClaim[]>;
  createClaim(input: ClaimInput): Promise<void>;
  resolveClaim(id: string, resolution: string): Promise<void>;
}

/**
 * Estado del segundo paso de la sesión:
 *  - "ok": socio con el código ya verificado (acceso completo).
 *  - "verificar": socio que entró con la contraseña y le falta el código.
 *  - "activar": socio que todavía no vinculó la app del celular.
 *  - "sin_sesion": nadie logueado (o no es socio).
 */
export type MfaState = "ok" | "verificar" | "activar" | "sin_sesion";

export interface AuthProvider {
  getCurrentAdmin(): Promise<AdminUser | null>;
  signIn(email: string, password: string): Promise<{ ok: true } | { ok: false; error: string }>;
  signOut(): Promise<void>;
  mfaState(): Promise<MfaState>;
  /** Crea el vínculo con la app del celular: devuelve el QR (imagen) y la clave para cargar a mano. */
  mfaEnroll(): Promise<{ factorId: string; qr: string; secret: string }>;
  mfaVerify(code: string, factorId?: string): Promise<{ ok: true } | { ok: false; error: string }>;
}
