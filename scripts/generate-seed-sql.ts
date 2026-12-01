/**
 * Genera, a partir de src/lib/data/demo/seed.ts:
 *  - supabase/seed.sql: solo las categorías reales (para producción).
 *  - tests/fixtures/demo-products.sql: productos FICTICIOS DEMO (solo para los tests).
 * Uso: npm run seed:sql
 */
import { writeFileSync } from "node:fs";
import { seedCategories, seedProducts, seedVariants } from "../src/lib/data/demo/seed.ts";

const q = (v: string | null) => (v === null ? "null" : `'${v.replace(/'/g, "''")}'`);

const seed: string[] = [
  "-- Datos iniciales. Generado por scripts/generate-seed-sql.ts — no editar a mano.",
  "-- Solo las categorías reales del negocio. Los productos se cargan desde el panel.",
  "",
  "insert into public.categories (slug, name, description, sort_order) values",
  seedCategories.map((c) => `  (${q(c.slug)}, ${q(c.name)}, ${q(c.description)}, ${c.sort_order})`).join(",\n") +
    "\non conflict (slug) do nothing;",
  "",
];

const lines: string[] = [
  "-- Productos FICTICIOS para los tests. Generado por scripts/generate-seed-sql.ts — no editar a mano.",
  "-- NO cargar en producción.",
  "",
];

for (const p of seedProducts) {
  const cat = seedCategories.find((c) => c.id === p.category_id)!;
  lines.push(
    `insert into public.products (slug, name, description, category_id, featured, is_demo)`,
    `select ${q(p.slug)}, ${q(p.name)}, ${q(p.description)}, id, ${p.featured}, true from public.categories where slug = ${q(cat.slug)}`,
    `on conflict (slug) do nothing;`,
  );
  const vs = seedVariants.filter((v) => v.product_id === p.id);
  lines.push(
    `insert into public.product_variants (product_id, name, sku, price, compare_at_price, stock, sort_order)`,
    `select p.id, v.name, v.sku, v.price, v.compare_at_price, v.stock, v.sort_order from public.products p,`,
    `  (values ${vs
      .map((v) => `(${q(v.name)}, ${q(v.sku)}, ${v.price}, ${v.compare_at_price ?? "null::integer"}, ${v.stock}, ${v.sort_order})`)
      .join(", ")}) as v(name, sku, price, compare_at_price, stock, sort_order)`,
    `where p.slug = ${q(p.slug)} on conflict (sku) do nothing;`,
    "",
  );
}

writeFileSync(new URL("../supabase/seed.sql", import.meta.url), seed.join("\n"));
writeFileSync(new URL("../tests/fixtures/demo-products.sql", import.meta.url), lines.join("\n"));
console.log("supabase/seed.sql y tests/fixtures/demo-products.sql generados");
