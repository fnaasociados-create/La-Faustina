/**
 * Datos iniciales del modo DEMO.
 *
 * Las categorías son las reales del negocio. Los productos son FICTICIOS,
 * llevan el prefijo "DEMO" y la marca is_demo para poder borrarlos todos
 * juntos desde el panel. Los precios son valores redondos de prueba, no
 * precios reales. No hay imágenes: la tienda muestra un placeholder.
 *
 * Las categorías van a supabase/seed.sql (producción). Los productos DEMO solo existen
 * en este modo local y en los tests (tests/fixtures/demo-products.sql).
 * Regenerar ambos con: npm run seed:sql
 */
import type { Category, Product, Supplier, SupplierOffer, Variant } from "@/lib/types";

const now = "2026-11-18T12:00:00.000Z";

export const seedCategories: Category[] = [
  { id: "cat-mates", slug: "mates", name: "Mates", description: "Mates de calabaza, madera y otros materiales.", sort_order: 1, active: true },
  { id: "cat-materas", slug: "materas", name: "Materas", description: "Materas y bolsos para llevar el equipo de mate.", sort_order: 2, active: true },
  { id: "cat-yerberas", slug: "yerberas", name: "Yerberas", description: "Yerberas y azucareras.", sort_order: 3, active: true },
  { id: "cat-cuchillos", slug: "cuchillos", name: "Cuchillos", description: "Cuchillos criollos y de campo.", sort_order: 4, active: true },
  { id: "cat-cuero", slug: "articulos-de-cuero", name: "Artículos de cuero", description: "Cinturones, billeteras y piezas de talabartería.", sort_order: 5, active: true },
];

type SeedProduct = {
  slug: string;
  name: string;
  category: string;
  featured?: boolean;
  /** Peso (g) y medidas (cm) aproximados, de prueba. */
  parcel: [number, number, number, number];
  variants: { name: string; price: number; stock: number; compare?: number }[];
};

const DEMO_NOTE =
  "Producto ficticio de DEMOSTRACIÓN para probar el sistema. No está a la venta: el nombre, la descripción y el precio no son reales.";

const products: SeedProduct[] = [
  { slug: "demo-mate-calabaza", parcel: [400, 12, 12, 12], name: "DEMO Mate de calabaza", category: "cat-mates", featured: true,
    variants: [{ name: "Chico", price: 10000, stock: 8 }, { name: "Grande", price: 15000, stock: 3 }] },
  { slug: "demo-mate-madera", parcel: [350, 12, 12, 12], name: "DEMO Mate de madera", category: "cat-mates",
    variants: [{ name: "Único", price: 8000, stock: 0 }] },
  { slug: "demo-matera-cuero", parcel: [1200, 35, 25, 15], name: "DEMO Matera de cuero", category: "cat-materas", featured: true,
    variants: [{ name: "Marrón", price: 40000, stock: 4, compare: 45000 }, { name: "Negra", price: 40000, stock: 2 }] },
  { slug: "demo-matera-lona", parcel: [900, 35, 25, 15], name: "DEMO Matera de lona y cuero", category: "cat-materas",
    variants: [{ name: "Única", price: 25000, stock: 6 }] },
  { slug: "demo-yerbera-cuero", parcel: [500, 15, 10, 10], name: "DEMO Yerbera forrada en cuero", category: "cat-yerberas", featured: true,
    variants: [{ name: "Yerbera", price: 12000, stock: 10 }, { name: "Set yerbera y azucarera", price: 20000, stock: 5 }] },
  { slug: "demo-yerbera-madera", parcel: [450, 15, 10, 10], name: "DEMO Yerbera de madera", category: "cat-yerberas",
    variants: [{ name: "Única", price: 9000, stock: 7 }] },
  { slug: "demo-cuchillo-criollo", parcel: [400, 35, 8, 4], name: "DEMO Cuchillo criollo", category: "cat-cuchillos", featured: true,
    variants: [{ name: "Hoja 14 cm", price: 30000, stock: 3 }, { name: "Hoja 18 cm", price: 38000, stock: 1 }] },
  { slug: "demo-cuchillo-campo", parcel: [350, 30, 8, 4], name: "DEMO Cuchillo de campo con vaina", category: "cat-cuchillos",
    variants: [{ name: "Único", price: 22000, stock: 5 }] },
  { slug: "demo-cinturon-cuero", parcel: [300, 25, 15, 5], name: "DEMO Cinturón de cuero", category: "cat-cuero", featured: true,
    variants: [{ name: "Talle 90", price: 18000, stock: 4 }, { name: "Talle 100", price: 18000, stock: 6 }, { name: "Talle 110", price: 18000, stock: 0 }] },
  { slug: "demo-billetera-cuero", parcel: [150, 15, 10, 3], name: "DEMO Billetera de cuero", category: "cat-cuero",
    variants: [{ name: "Marrón", price: 14000, stock: 9 }] },
];

export const seedProducts: Product[] = products.map((p, i) => ({
  id: `prod-${String(i + 1).padStart(2, "0")}`,
  slug: p.slug,
  name: p.name,
  description: DEMO_NOTE,
  category_id: p.category,
  active: true,
  featured: Boolean(p.featured),
  is_demo: true,
  created_at: now,
  updated_at: now,
}));

export const seedVariants: Variant[] = products.flatMap((p, i) =>
  p.variants.map((v, j) => ({
    id: `var-${String(i + 1).padStart(2, "0")}-${j + 1}`,
    product_id: `prod-${String(i + 1).padStart(2, "0")}`,
    name: v.name,
    sku: `DEMO-${String(i + 1).padStart(2, "0")}-${j + 1}`,
    price: v.price * 100,
    compare_at_price: v.compare ? v.compare * 100 : null,
    stock: v.stock,
    active: true,
    sort_order: j,
    weight_g: p.parcel[0],
    length_cm: p.parcel[1],
    width_cm: p.parcel[2],
    height_cm: p.parcel[3],
  })),
);

// Proveedores FICTICIOS (rotulados DEMO) para probar la comparación de costos.

const supplierBase = {
  kind: "proveedor" as const,
  shipping_cost: null,
  commercial_terms: "",
  warranty: "",
  contact_name: "",
  whatsapp: "",
  email: "",
  cuit: "",
  min_order: "",
  notes: "Proveedor ficticio de demostración. Borralo cuando cargues los reales.",
  active: true,
  created_at: now,
  updated_at: now,
};

export const seedSuppliers: Supplier[] = [
  { ...supplierBase, id: "sup-demo-1", name: "DEMO Proveedor Norte", kind: "artesano", city: "Ficticia", province: "Salta", payment_terms: "Transferencia anticipada", lead_time_days: 10, rating: 4, shipping_cost: 1500000 },
  { ...supplierBase, id: "sup-demo-2", name: "DEMO Proveedor Llanura", kind: "fabricante", city: "Ficticia", province: "Buenos Aires", payment_terms: "50% anticipo, 50% contra entrega", lead_time_days: 4, rating: 3, shipping_cost: 600000 },
];

const offer = (id: string, supplier_id: string, variant_id: string, cost: number, quality: number, lead: number | null = null): SupplierOffer => ({
  id, supplier_id, variant_id, supplier_sku: null, description: "", cost: cost * 100, min_qty: null,
  quality, lead_time_days: lead, price_updated_at: "2026-11-18", notes: "", finish: "", material: "", active: true, created_at: now,
});

export const seedOffers: SupplierOffer[] = [
  offer("off-demo-1", "sup-demo-1", "var-01-1", 5200, 5),
  offer("off-demo-2", "sup-demo-2", "var-01-1", 4300, 3),
  offer("off-demo-3", "sup-demo-1", "var-03-1", 21000, 4),
  offer("off-demo-4", "sup-demo-2", "var-03-1", 23500, 4, 7),
  offer("off-demo-5", "sup-demo-2", "var-07-1", 16000, 2),
];
