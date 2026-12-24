/**
 * Ejecuta las migraciones reales de supabase/migrations en Postgres (PGlite)
 * con un stub mínimo del esquema "auth" de Supabase, y verifica RLS, la
 * creación de pedidos, la reserva/devolución de stock y los permisos.
 */
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";

const ADMIN = "11111111-1111-1111-1111-111111111111";
const INTRUSO = "22222222-2222-2222-2222-222222222222";
const KEY = "clave-de-prueba-del-servidor-1234567890";
let db: PGlite;

async function as<T>(role: "anon" | "authenticated", sub: string | null, fn: () => Promise<T>, aal: "aal1" | "aal2" = "aal2"): Promise<T> {
  const claims = sub ? JSON.stringify({ sub, aal }) : "";
  await db.exec(`set role ${role}; select set_config('request.jwt.claim.sub', '${sub ?? ""}', false); select set_config('request.jwt.claims', '${claims}', false);`);
  try {
    return await fn();
  } finally {
    await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false); select set_config('request.jwt.claims', '', false);`);
  }
}

const variantId = async (sku: string) =>
  (await db.query<{ id: string }>(`select id from product_variants where sku = $1`, [sku])).rows[0].id;
const stockOf = async (sku: string) =>
  (await db.query<{ stock: number }>(`select stock from product_variants where sku = $1`, [sku])).rows[0].stock;

function payload(items: { variant_id: string; quantity: number }[], extra: Record<string, unknown> = {}) {
  return JSON.stringify({
    customer_name: "Cliente Prueba", customer_email: "c@example.com", customer_phone: "2223000000",
    shipping_method: "retiro", server_key: KEY, items, ...extra,
  });
}

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    create role anon nologin; create role authenticated nologin;
    create schema auth;
    create table auth.users (id uuid primary key, email text);
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth to anon, authenticated;
    create function auth.jwt() returns jsonb language sql stable as
      $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
    grant execute on function auth.uid() to anon, authenticated;
    grant execute on function auth.jwt() to anon, authenticated;
  `);
  await db.exec(readFileSync("supabase/migrations/20261118000000_init.sql", "utf8"));
  await db.exec(readFileSync("supabase/migrations/20261119000000_suppliers.sql", "utf8"));
  await db.exec(readFileSync("supabase/migrations/20261120000000_purchasing.sql", "utf8"));
  await db.exec(readFileSync("supabase/migrations/20261121000000_order_protection.sql", "utf8"));
  await db.exec(readFileSync("supabase/migrations/20261122000000_fulfillment.sql", "utf8"));
  await db.exec(readFileSync("supabase/migrations/20261130000000_pagos_envios.sql", "utf8"));
  await db.exec(readFileSync("supabase/migrations/20261130010000_seguridad_panel.sql", "utf8"));
  await db.exec(readFileSync("supabase/migrations/20261209000000_costos.sql", "utf8"));
  await db.exec(readFileSync("supabase/migrations/20261209010000_compras_simples.sql", "utf8"));
  await db.exec(readFileSync("supabase/migrations/20261210000000_compras_conectadas.sql", "utf8"));
  await db.exec(readFileSync("supabase/migrations/20261211000000_compras_por_proveedor.sql", "utf8"));
  await db.exec(readFileSync("supabase/migrations/20261223000000_ventas_locales_gastos.sql", "utf8"));
  await db.exec(readFileSync("supabase/migrations/20261223010000_combos.sql", "utf8"));
  await db.exec(readFileSync("supabase/migrations/20261224000000_clientes.sql", "utf8"));
  await db.exec(readFileSync("supabase/migrations/20261224010000_compras_proveedor.sql", "utf8"));
  await db.exec(readFileSync("supabase/migrations/20261225000000_pagos_proveedor_medio.sql", "utf8"));
  await db.exec(readFileSync("supabase/seed.sql", "utf8"));
  await db.exec(readFileSync("tests/fixtures/demo-products.sql", "utf8"));
  await db.exec(`update private.server_config set key_hash = encode(sha256(convert_to('${KEY}', 'UTF8')), 'hex')`);
  await db.exec(`
    insert into auth.users values ('${ADMIN}', 'socio1@example.com'), ('${INTRUSO}', 'otro@example.com');
    insert into public.admin_profiles values ('${ADMIN}', 'socio1@example.com', 'Socio 1');
  `);
});

describe("migración + seed", () => {
  it("crea categorías y productos demo", async () => {
    const r = await db.query<{ n: number }>(`select count(*)::int n from products where is_demo`);
    expect(r.rows[0].n).toBe(10);
    const s = await db.query<{ search_text: string }>(`select search_text from products where slug = 'demo-cinturon-cuero'`);
    expect(s.rows[0].search_text).toContain("articulos de cuero");
  });
});

describe("RLS público", () => {
  it("anon ve solo productos activos", async () => {
    await db.exec(`update products set active = false where slug = 'demo-mate-madera'`);
    const n = await as("anon", null, async () => (await db.query<{ n: number }>(`select count(*)::int n from products`)).rows[0].n);
    expect(n).toBe(9);
    await db.exec(`update products set active = true where slug = 'demo-mate-madera'`);
  });

  it("anon no puede leer ni escribir pedidos ni catálogo", async () => {
    await as("anon", null, async () => {
      await expect(db.query(`select * from orders`)).rejects.toThrow(/permission denied/);
      await expect(db.query(`insert into orders (shipping_method, customer_name, customer_email, customer_phone, subtotal, total) values ('retiro','x','x@x.com','123456',0,0)`)).rejects.toThrow();
      await expect(db.query(`update product_variants set stock = 999`)).rejects.toThrow();
    });
  });

  it("un usuario logueado que no es socio no puede administrar", async () => {
    await as("authenticated", INTRUSO, async () => {
      const r = await db.query(`update product_variants set stock = 999 returning id`);
      expect(r.rows).toHaveLength(0); // RLS filtra todas las filas
      expect((await db.query(`select * from orders`)).rows).toHaveLength(0);
    });
  });
});

describe("create_order", () => {
  it("crea el pedido con precios de la base y reserva stock", async () => {
    const v = await variantId("DEMO-01-1");
    const before = await stockOf("DEMO-01-1");
    const res = await as("anon", null, () =>
      db.query<{ r: { number: number; public_token: string } }>(`select create_order($1::jsonb) r`, [
        payload([{ variant_id: v, quantity: 2 }, { variant_id: v, quantity: 1 }], { price: 1 }),
      ]),
    );
    expect(res.rows[0].r.number).toBe(1001);
    expect(await stockOf("DEMO-01-1")).toBe(before - 3);
    const o = await db.query<{ total: number; status: string; payment_status: string; shipping_cost: number }>(`select * from orders where number = 1001`);
    expect(o.rows[0]).toMatchObject({ total: 3000000, status: "nuevo", payment_status: "pendiente", shipping_cost: 0 });

    const pub = await as("anon", null, () =>
      db.query<{ r: { total: number; items: unknown[] } }>(`select get_public_order($1::uuid) r`, [res.rows[0].r.public_token]),
    );
    expect(pub.rows[0].r.total).toBe(3000000);
    expect(pub.rows[0].r.items).toHaveLength(1);
  });

  it("stock insuficiente revierte todo", async () => {
    const a = await variantId("DEMO-01-1");
    const b = await variantId("DEMO-07-2"); // stock 1
    const before = await stockOf("DEMO-01-1");
    const orders = (await db.query<{ n: number }>(`select count(*)::int n from orders`)).rows[0].n;
    await expect(
      as("anon", null, () => db.query(`select create_order($1::jsonb)`, [payload([{ variant_id: a, quantity: 1 }, { variant_id: b, quantity: 5 }])])),
    ).rejects.toThrow(/INSUFFICIENT_STOCK/);
    expect(await stockOf("DEMO-01-1")).toBe(before);
    expect((await db.query<{ n: number }>(`select count(*)::int n from orders`)).rows[0].n).toBe(orders);
  });

  it("valida datos y dirección de envío", async () => {
    const v = await variantId("DEMO-03-1");
    await expect(as("anon", null, () => db.query(`select create_order($1::jsonb)`, [payload([{ variant_id: v, quantity: 1 }], { shipping_method: "correo", shipping_cost: 100 })])))
      .rejects.toThrow(/INVALID_ORDER/);
    await expect(as("anon", null, () => db.query(`select create_order($1::jsonb)`, [payload([])]))).rejects.toThrow(/INVALID_ORDER/);
    await expect(as("anon", null, () => db.query(`select create_order($1::jsonb)`, [payload([{ variant_id: v, quantity: 50 }])]))).rejects.toThrow(/INVALID_ORDER/);
  });

  it("un socio que solo puso la contraseña (sin el código del celular) no ve ni toca nada", async () => {
    const aal1 = <T,>(fn: () => Promise<T>) => as("authenticated", ADMIN, fn, "aal1");
    expect((await aal1(() => db.query(`select * from orders`))).rows).toHaveLength(0);
    expect((await aal1(() => db.query(`select * from admin_profiles`))).rows).toHaveLength(0);
    expect((await aal1(() => db.query<{ r: boolean }>(`select is_admin() r`))).rows[0].r).toBe(false);
    expect((await aal1(() => db.query<{ r: boolean }>(`select tc_is_partner() r`))).rows[0].r).toBe(true);
    const v = await variantId("DEMO-02-1");
    await expect(aal1(() => db.query(`select admin_adjust_stock($1::uuid, 5, 'prueba')`, [v]))).rejects.toThrow();
    expect((await as("authenticated", ADMIN, () => db.query<{ r: boolean }>(`select is_admin() r`))).rows[0].r).toBe(true);
    expect((await as("authenticated", INTRUSO, () => db.query<{ r: boolean }>(`select tc_is_partner() r`))).rows[0].r).toBe(false);
  });

  it("sin la clave del servidor nadie puede crear pedidos ni leer la clave", async () => {
    const v = await variantId("DEMO-03-1");
    await expect(as("anon", null, () => db.query(`select create_order($1::jsonb)`, [payload([{ variant_id: v, quantity: 1 }], { server_key: "otra-clave-cualquiera-de-30-chars" })])))
      .rejects.toThrow(/FORBIDDEN/);
    await expect(as("anon", null, () => db.query(`select create_order($1::jsonb)`, [payload([{ variant_id: v, quantity: 1 }], { server_key: null })])))
      .rejects.toThrow(/FORBIDDEN/);
    await expect(as("anon", null, () => db.query(`select * from private.server_config`))).rejects.toThrow(/permission denied/);
    await expect(as("anon", null, () => db.query(`select tc_server_ok($1)`, [KEY]))).rejects.toThrow(/permission denied/);
    await expect(as("anon", null, () => db.query(`select server_get_order('nada', gen_random_uuid())`))).rejects.toThrow(/FORBIDDEN/);
  });

  it("envío por Correo: suma el costo, y es gratis desde $100.000 aunque el pedido diga otra cosa", async () => {
    const dir = { address_street: "Calle", address_number: "1", address_city: "Rosario", address_province: "Santa Fe", address_postal_code: "2000" };
    const v = await variantId("DEMO-04-1"); // $25.000
    const a = await as("anon", null, () =>
      db.query<{ r: { number: number } }>(`select create_order($1::jsonb) r`, [
        payload([{ variant_id: v, quantity: 1 }], { ...dir, customer_email: "envio1@example.com", customer_phone: "1100000001", shipping_method: "correo", shipping_cost: 1050000, shipping_service: "Correo Argentino · Clásico a domicilio" }),
      ]),
    );
    const oa = (await db.query<{ subtotal: number; shipping_cost: number; total: number; shipping_service: string }>(`select * from orders where number = $1`, [a.rows[0].r.number])).rows[0];
    expect(oa).toMatchObject({ subtotal: 2500000, shipping_cost: 1050000, total: 3550000, shipping_service: "Correo Argentino · Clásico a domicilio" });

    const m = await variantId("DEMO-03-1"); // $40.000 x 3 = $120.000
    const b = await as("anon", null, () =>
      db.query<{ r: { number: number } }>(`select create_order($1::jsonb) r`, [
        payload([{ variant_id: m, quantity: 3 }], { ...dir, customer_email: "envio2@example.com", customer_phone: "1100000002", shipping_method: "correo", shipping_cost: 1050000, payment_method: "mercadopago" }),
      ]),
    );
    const ob = (await db.query<{ shipping_cost: number; total: number; payment_method: string }>(`select * from orders where number = $1`, [b.rows[0].r.number])).rows[0];
    expect(ob).toMatchObject({ shipping_cost: 0, total: 12000000, payment_method: "mercadopago" });

    await expect(as("anon", null, () => db.query(`select create_order($1::jsonb)`, [payload([{ variant_id: v, quantity: 1 }], { ...dir, shipping_method: "correo" })])))
      .rejects.toThrow(/costo de envío/);
    await expect(as("anon", null, () => db.query(`select create_order($1::jsonb)`, [payload([{ variant_id: v, quantity: 1 }], { payment_method: "efectivo" })])))
      .rejects.toThrow(/Medio de pago/);
  });

  it("Mercado Pago: marca pagado con la clave, controla el monto y es idempotente", async () => {
    const v = await variantId("DEMO-10-1"); // $14.000
    const r = await as("anon", null, () =>
      db.query<{ r: { public_token: string } }>(`select create_order($1::jsonb) r`, [
        payload([{ variant_id: v, quantity: 1 }], { customer_email: "mp@example.com", customer_phone: "1100000003", payment_method: "mercadopago" }),
      ]),
    );
    const t = r.rows[0].r.public_token;
    const mark = (amount: number, id = "999") =>
      as("anon", null, async () => (await db.query<{ r: string }>(`select server_mark_paid_mp($1, $2::uuid, $3, $4) r`, [KEY, t, id, amount])).rows[0].r);
    await expect(as("anon", null, () => db.query(`select server_mark_paid_mp('mala-clave-mala-clave-mala-clave', $1::uuid, '1', 1400000)`, [t]))).rejects.toThrow(/FORBIDDEN/);
    expect(await mark(100)).toBe("monto");
    expect(await mark(1400000)).toBe("ok");
    expect(await mark(1400000)).toBe("ya_pagado");
    const o = (await db.query<{ payment_status: string; mp_payment_id: string }>(`select * from orders where public_token = $1`, [t])).rows[0];
    expect(o).toMatchObject({ payment_status: "pagado", mp_payment_id: "999" });
    const full = await as("anon", null, async () => (await db.query<{ r: { items: { weight_g: number | null }[]; customer_email: string } }>(`select server_get_order($1, $2::uuid) r`, [KEY, t])).rows[0].r);
    expect(full.customer_email).toBe("mp@example.com");
    await as("anon", null, () => db.query(`select server_note_order($1, $2::uuid, 'Envío cargado', true)`, [KEY, t]));
    expect((await db.query<{ shipping_imported_at: string | null }>(`select shipping_imported_at from orders where public_token = $1`, [t])).rows[0].shipping_imported_at).toBeTruthy();
  });

  it("rechaza variantes de productos ocultos", async () => {
    const v = await variantId("DEMO-02-1");
    await db.exec(`update products set active = false where slug = 'demo-mate-madera'`);
    await db.exec(`update product_variants set stock = 5 where sku = 'DEMO-02-1'`);
    await expect(as("anon", null, () => db.query(`select create_order($1::jsonb)`, [payload([{ variant_id: v, quantity: 1 }])]))).rejects.toThrow(/VARIANT_UNAVAILABLE/);
    await db.exec(`update products set active = true where slug = 'demo-mate-madera'`);
  });
});

describe("operaciones del panel", () => {
  it("un no-socio no puede cambiar estados", async () => {
    const id = (await db.query<{ id: string }>(`select id from orders where number = 1001`)).rows[0].id;
    await expect(as("authenticated", INTRUSO, () => db.query(`select admin_update_order_status($1, 'confirmado')`, [id]))).rejects.toThrow(/FORBIDDEN/);
    await expect(as("anon", null, () => db.query(`select admin_set_payment_status($1, 'pagado')`, [id]))).rejects.toThrow();
  });

  it("el socio marca pagado, cancela (devuelve stock) y queda registrado", async () => {
    const id = (await db.query<{ id: string }>(`select id from orders where number = 1001`)).rows[0].id;
    const before = await stockOf("DEMO-01-1");
    await as("authenticated", ADMIN, async () => {
      await db.query(`select admin_set_payment_status($1, 'pagado', 'op 555')`, [id]);
      await db.query(`select admin_update_order_status($1, 'cancelado', 'prueba')`, [id]);
      await db.query(`select admin_add_order_note($1, 'nota interna')`, [id]);
      // el socio sí puede leer pedidos
      expect((await db.query(`select * from orders`)).rows.length).toBeGreaterThan(0);
    });
    expect(await stockOf("DEMO-01-1")).toBe(before + 3);
    const ev = await db.query<{ type: string; actor_email: string | null }>(`select type, actor_email from order_events where order_id = $1 order by created_at, type`, [id]);
    expect(ev.rows.filter((e) => e.type !== "creado").every((e) => e.actor_email === "socio1@example.com")).toBe(true);
    await expect(as("authenticated", ADMIN, () => db.query(`select admin_update_order_status($1, 'confirmado')`, [id]))).rejects.toThrow(/INVALID_TRANSITION/);
  });

  it("el socio edita catálogo y queda updated_by", async () => {
    await as("authenticated", ADMIN, async () => {
      const r = await db.query(`update products set featured = true where slug = 'demo-mate-madera' returning id`);
      expect(r.rows).toHaveLength(1);
    });
    const p = await db.query<{ updated_by: string }>(`select updated_by from products where slug = 'demo-mate-madera'`);
    expect(p.rows[0].updated_by).toBe(ADMIN);
  });
});

describe("proveedores (SQL)", () => {
  it("solo los socios ven y editan proveedores; el historial se registra solo", async () => {
    const v = await variantId("DEMO-03-1");
    const offerId = await as("authenticated", ADMIN, async () => {
      const s = await db.query<{ id: string }>(`insert into suppliers (name) values ('Prov SQL') returning id`);
      const o = await db.query<{ id: string }>(
        `insert into supplier_offers (supplier_id, variant_id, cost, quality) values ($1, $2, 250000, 4) returning id`,
        [s.rows[0].id, v],
      );
      await db.query(`update supplier_offers set cost = 260000 where id = $1`, [o.rows[0].id]);
      await db.query(`update supplier_offers set notes = 'x' where id = $1`, [o.rows[0].id]);
      return o.rows[0].id;
    });
    const hist = await db.query<{ cost: number; actor_email: string }>(
      `select cost, actor_email from supplier_price_history where offer_id = $1 order by recorded_at, cost`, [offerId]);
    expect(hist.rows.map((h) => h.cost)).toEqual([250000, 260000]);
    expect(hist.rows.every((h) => h.actor_email === "socio1@example.com")).toBe(true);

    await as("authenticated", INTRUSO, async () => {
      expect((await db.query(`select * from suppliers`)).rows).toHaveLength(0);
      expect((await db.query(`select * from supplier_offers`)).rows).toHaveLength(0);
      await expect(db.query(`insert into supplier_price_history (offer_id, cost) values ($1, 1)`, [offerId])).rejects.toThrow();
    });
    await as("anon", null, async () => {
      await expect(db.query(`select * from suppliers`)).rejects.toThrow(/permission denied/);
      await expect(db.query(`select * from supplier_offers`)).rejects.toThrow(/permission denied/);
    });
  });

  it("borrar la variante desvincula la oferta y borrar el proveedor borra sus ofertas", async () => {
    const sid = (await db.query<{ id: string }>(`select id from suppliers where name = 'Prov SQL'`)).rows[0].id;
    await db.exec(`delete from product_variants where sku = 'DEMO-03-1'`);
    const o = await db.query<{ variant_id: string | null }>(`select variant_id from supplier_offers where supplier_id = $1`, [sid]);
    expect(o.rows[0].variant_id).toBeNull();
    await db.query(`delete from suppliers where id = $1`, [sid]);
    expect((await db.query(`select * from supplier_offers where supplier_id = $1`, [sid])).rows).toHaveLength(0);
  });
});

describe("libro de movimientos y compras (SQL)", () => {
  it("toda venta, cancelación y edición manual queda en el libro", async () => {
    const v = await variantId("DEMO-05-1");
    const res = await as("anon", null, () =>
      db.query<{ r: { public_token: string } }>(`select create_order($1::jsonb) r`, [payload([{ variant_id: v, quantity: 2 }])]),
    );
    expect(res.rows).toHaveLength(1);
    await db.exec(`update product_variants set stock = stock + 4 where sku = 'DEMO-05-1'`); // edición "por fuera"
    const moves = await db.query<{ kind: string; qty: number; stock_after: number }>(
      `select kind, qty, stock_after from stock_movements where variant_id = $1 order by created_at, kind`, [v]);
    expect(moves.rows.map((m) => m.kind)).toEqual(["inicial", "venta", "ajuste"]);
    expect(moves.rows.at(-1)!.stock_after).toBe(await stockOf("DEMO-05-1"));
    // anon nunca puede llamar a apply_stock_movement
    await expect(as("anon", null, () => db.query(`select apply_stock_movement($1, 100, 'ajuste', null, null, 'x', null)`, [v]))).rejects.toThrow();
    await expect(as("authenticated", INTRUSO, () => db.query(`select admin_adjust_stock($1, 5, 'robo')`, [v]))).rejects.toThrow(/FORBIDDEN/);
  });

  it("recepción parcial idempotente, fallados a reclamo y nunca más de lo pedido", async () => {
    const v = await variantId("DEMO-01-1");
    const before = await stockOf("DEMO-01-1");
    const ids = await as("authenticated", ADMIN, async () => {
      const s = await db.query<{ id: string }>(`insert into suppliers (name) values ('Prov compras') returning id`);
      const po = await db.query<{ id: string }>(`insert into purchase_orders (supplier_id) values ($1) returning id`, [s.rows[0].id]);
      const it = await db.query<{ id: string }>(
        `insert into purchase_order_items (purchase_order_id, variant_id, description, qty_ordered, unit_cost) values ($1, $2, 'Mate', 10, 400000) returning id`,
        [po.rows[0].id, v]);
      return { po: po.rows[0].id, item: it.rows[0].id, supplier: s.rows[0].id };
    });
    const lines = JSON.stringify([{ item_id: ids.item, qty_good: 6, qty_defective: 1, invoiced_unit_cost: 420000 }]);
    await expect(as("authenticated", ADMIN, () => db.query(`select receive_purchase_order($1, 'k0', $2::jsonb)`, [ids.po, lines]))).rejects.toThrow(/INVALID_TRANSITION/);
    await db.query(`update purchase_orders set status = 'enviada' where id = $1`, [ids.po]);
    const r1 = await as("authenticated", ADMIN, () => db.query<{ s: string }>(`select receive_purchase_order($1, 'k1', $2::jsonb) s`, [ids.po, lines]));
    const r2 = await as("authenticated", ADMIN, () => db.query<{ s: string }>(`select receive_purchase_order($1, 'k1', $2::jsonb) s`, [ids.po, lines]));
    expect([r1.rows[0].s, r2.rows[0].s]).toEqual(["recibida_parcial", "recibida_parcial"]);
    expect(await stockOf("DEMO-01-1")).toBe(before + 6);
    const claim = await db.query<{ qty: number }>(`select qty from quality_claims where purchase_order_id = $1`, [ids.po]);
    expect(claim.rows[0].qty).toBe(1);
    const tooMany = JSON.stringify([{ item_id: ids.item, qty_good: 4 }]);
    await expect(as("authenticated", ADMIN, () => db.query(`select receive_purchase_order($1, 'k2', $2::jsonb)`, [ids.po, tooMany]))).rejects.toThrow(/más de lo pedido/);
    const rest = JSON.stringify([{ item_id: ids.item, qty_good: 3 }]);
    const r3 = await as("authenticated", ADMIN, () => db.query<{ s: string }>(`select receive_purchase_order($1, 'k3', $2::jsonb) s`, [ids.po, rest]));
    expect(r3.rows[0].s).toBe("recibida");
    expect(await stockOf("DEMO-01-1")).toBe(before + 9);

    await as("authenticated", INTRUSO, async () => {
      expect((await db.query(`select * from purchase_orders`)).rows).toHaveLength(0);
      expect((await db.query(`select * from stock_movements`)).rows).toHaveLength(0);
      await expect(db.query(`select receive_purchase_order($1, 'k9', '[]'::jsonb)`, [ids.po])).rejects.toThrow(/FORBIDDEN/);
    });
    await as("anon", null, async () => {
      await expect(db.query(`select * from purchase_orders`)).rejects.toThrow(/permission denied/);
      await expect(db.query(`select * from quality_claims`)).rejects.toThrow(/permission denied/);
    });
  });
});

describe("protección de pedidos (SQL)", () => {
  it("máximo 3 pedidos impagos abiertos por cliente", async () => {
    const v = await variantId("DEMO-06-1");
    const p = (extra = {}) => payload([{ variant_id: v, quantity: 1 }], { customer_email: "acaparador@example.com", customer_phone: "11 5555-0000", ...extra });
    for (let i = 0; i < 3; i++) await as("anon", null, () => db.query(`select create_order($1::jsonb)`, [p()]));
    await expect(as("anon", null, () => db.query(`select create_order($1::jsonb)`, [p()]))).rejects.toThrow(/3 pedidos pendientes/);
    // mismo teléfono con otro email también cuenta
    await expect(as("anon", null, () => db.query(`select create_order($1::jsonb)`, [p({ customer_email: "otro@example.com", customer_phone: "1155550000" })]))).rejects.toThrow(/3 pedidos pendientes/);
  });

  it("cancela impagos vencidos y devuelve stock (una sola vez)", async () => {
    const before = await stockOf("DEMO-06-1");
    await db.exec(`update orders set created_at = now() - interval '49 hours' where customer_email = 'acaparador@example.com'`);
    const n = await db.query<{ n: number }>(`select cancel_expired_orders(48) n`);
    expect(n.rows[0].n).toBe(3);
    expect(await stockOf("DEMO-06-1")).toBe(before + 3);
    expect((await db.query<{ n: number }>(`select cancel_expired_orders(48) n`)).rows[0].n).toBe(0);
    const ev = await db.query<{ actor_email: string }>(
      `select e.actor_email from order_events e join orders o on o.id = e.order_id where o.customer_email = 'acaparador@example.com' and e.to_value = 'cancelado'`);
    expect(ev.rows.every((r) => r.actor_email === "sistema")).toBe(true);
    // con los pedidos cancelados, el cliente puede volver a comprar
    const v = await variantId("DEMO-06-1");
    await as("anon", null, () => db.query(`select create_order($1::jsonb)`, [payload([{ variant_id: v, quantity: 1 }], { customer_email: "acaparador@example.com" })]));
    await expect(as("anon", null, () => db.query(`select cancel_expired_orders(48)`))).rejects.toThrow();
  });
});

describe("depósito (SQL)", () => {
  it("armar exige pago, despachar exige armado y seguimiento; todo con autor", async () => {
    const v = await variantId("DEMO-06-1");
    const r = await as("anon", null, () =>
      db.query<{ r: { public_token: string; number: number } }>(`select create_order($1::jsonb) r`, [
        payload([{ variant_id: v, quantity: 1 }], {
          customer_email: "deposito@example.com", customer_phone: "1144440000", shipping_method: "correo", shipping_cost: 950000,
          address_street: "Calle", address_number: "1", address_city: "Chascomús", address_province: "Buenos Aires", address_postal_code: "7130",
        }),
      ]),
    );
    const id = (await db.query<{ id: string }>(`select id from orders where number = $1`, [r.rows[0].r.number])).rows[0].id;
    await as("authenticated", ADMIN, async () => {
      await expect(db.query(`select admin_mark_packed($1)`, [id])).rejects.toThrow(/no está pagado/);
      await db.query(`select admin_set_payment_status($1, 'pagado')`, [id]);
      expect((await db.query<{ n: number }>(`select admin_mark_labels_printed(array[$1]::uuid[]) n`, [id])).rows[0].n).toBe(1);
      await expect(db.query(`select admin_dispatch_order($1, 'Correo', 'X1')`, [id])).rejects.toThrow(/armar/);
      await db.query(`select admin_mark_packed($1)`, [id]);
      await expect(db.query(`select admin_dispatch_order($1, 'Correo', '')`, [id])).rejects.toThrow(/seguimiento/);
      await db.query(`select admin_dispatch_order($1, 'Correo Argentino', 'CA1AR')`, [id]);
    });
    const o = await db.query<{ status: string; packed_by_email: string; tracking_number: string; label_printed_at: string }>(`select * from orders where id = $1`, [id]);
    expect(o.rows[0]).toMatchObject({ status: "enviado", packed_by_email: "socio1@example.com", tracking_number: "CA1AR" });
    expect(o.rows[0].label_printed_at).toBeTruthy();
    const pub = await as("anon", null, () => db.query<{ r: { tracking_number: string } }>(`select get_public_order($1::uuid) r`, [r.rows[0].r.public_token]));
    expect(pub.rows[0].r.tracking_number).toBe("CA1AR");
    await expect(as("authenticated", INTRUSO, () => db.query(`select admin_mark_packed($1)`, [id]))).rejects.toThrow(/FORBIDDEN/);
  });
});

describe("costos privados (SQL)", () => {
  it("solo los socios con 2FA ven y cargan costos; la tienda no", async () => {
    const v = (await db.query<{ id: string }>(`select id from product_variants limit 1`)).rows[0].id;
    await as("authenticated", ADMIN, () => db.query(`insert into variant_costs (variant_id, cost, margin_pct) values ($1, 1000000, 20)`, [v]));
    expect((await as("authenticated", ADMIN, () => db.query(`select * from variant_costs`))).rows).toHaveLength(1);
    await expect(as("anon", null, () => db.query(`select * from variant_costs`))).rejects.toThrow();
    expect((await as("authenticated", INTRUSO, () => db.query(`select * from variant_costs`))).rows).toHaveLength(0);
    expect((await as("authenticated", ADMIN, () => db.query(`select * from variant_costs`), "aal1")).rows).toHaveLength(0);
  });
});

describe("compras simples (SQL)", () => {
  it("solo socios con 2FA ven y arman compras", async () => {
    const c = await as("authenticated", ADMIN, () => db.query<{ id: string }>(`insert into compras (name) values ('Primer pedido') returning id`));
    const id = c.rows[0].id;
    await as("authenticated", ADMIN, () => db.query(`insert into compra_items (compra_id, product_name, qty, unit_cost, sale_price) values ($1, 'Mate', 10, 500000, 800000)`, [id]));
    expect((await as("authenticated", ADMIN, () => db.query(`select * from compra_items`))).rows).toHaveLength(1);
    await expect(as("anon", null, () => db.query(`select * from compras`))).rejects.toThrow();
    expect((await as("authenticated", INTRUSO, () => db.query(`select * from compra_items`))).rows).toHaveLength(0);
    expect((await as("authenticated", ADMIN, () => db.query(`select * from compras`), "aal1")).rows).toHaveLength(0);
    await expect(as("authenticated", INTRUSO, () => db.query(`insert into compras (name) values ('x')`))).rejects.toThrow();
  });
});

describe("compras conectadas (SQL)", () => {
  it("al recibir suma al stock una sola vez y actualiza el costo sin tocar el precio", async () => {
    const v = (await db.query<{ id: string; stock: number; price: number }>(`select id, stock, price from product_variants order by id limit 1`)).rows[0];
    const c = await as("authenticated", ADMIN, () => db.query<{ id: string }>(`insert into compras (name) values ('Pedido conectado') returning id`));
    const id = c.rows[0].id;
    await as("authenticated", ADMIN, () => db.query(`insert into compra_items (compra_id, variant_id, product_name, qty, unit_cost) values ($1, $2, 'X', 4, 1000000)`, [id, v.id]));
    await as("authenticated", ADMIN, () => db.query(`insert into compra_items (compra_id, product_name, qty, unit_cost) values ($1, 'Sin conectar', 2, 500)`, [id]));
    await expect(as("authenticated", INTRUSO, () => db.query(`select admin_receive_compra($1)`, [id]))).rejects.toThrow();
    const r = await as("authenticated", ADMIN, () => db.query<{ admin_receive_compra: number }>(`select admin_receive_compra($1)`, [id]));
    expect(r.rows[0].admin_receive_compra).toBe(4);
    const after = (await db.query<{ stock: number; price: number }>(`select stock, price from product_variants where id = $1`, [v.id])).rows[0];
    expect(after.stock).toBe(v.stock + 4);
    expect(after.price).toBe(v.price);
    expect((await db.query<{ cost: number }>(`select cost from variant_costs where variant_id = $1`, [v.id])).rows[0].cost).toBe(1000000);
    await expect(as("authenticated", ADMIN, () => db.query(`select admin_receive_compra($1)`, [id]))).rejects.toThrow(/ya se recibió/);
    expect((await db.query<{ stock: number }>(`select stock from product_variants where id = $1`, [v.id])).rows[0].stock).toBe(v.stock + 4);
  });
});

describe("compras por proveedor (SQL)", () => {
  it("al recibir: ignora lo no pedido y el costo incluye extras por unidad y envío prorrateado", async () => {
    const vs = (await db.query<{ id: string; stock: number }>(`select id, stock from product_variants order by id limit 3`)).rows;
    const c = await as("authenticated", ADMIN, () => db.query<{ id: string }>(`insert into compras (name, supplier_name) values ('Por proveedor', 'Il Mate') returning id`));
    const id = c.rows[0].id;
    // A: 2 x $100 + grabado $20 c/u ; B: 1 x $200 ; C: no pedido
    await as("authenticated", ADMIN, () => db.query(`insert into compra_items (compra_id, variant_id, product_name, qty, unit_cost, extras) values ($1, $2, 'A', 2, 10000, '[{"label":"Grabado","amount":2000}]')`, [id, vs[0].id]));
    await as("authenticated", ADMIN, () => db.query(`insert into compra_items (compra_id, variant_id, product_name, qty, unit_cost) values ($1, $2, 'B', 1, 20000)`, [id, vs[1].id]));
    await as("authenticated", ADMIN, () => db.query(`insert into compra_items (compra_id, variant_id, product_name, qty, unit_cost, skipped, skip_reason) values ($1, $2, 'C', 5, 1000, true, 'sin stock')`, [id, vs[2].id]));
    // Envío $80 prorrateado (base A=200, B=200 → 40 c/u del total; A: 20 por unidad, B: 40) + $50 único
    await as("authenticated", ADMIN, () => db.query(`insert into compra_extras (compra_id, label, amount, mode) values ($1, 'Envío', 8000, 'prorratear'), ($1, 'Caja', 5000, 'unico')`, [id]));
    await as("authenticated", ADMIN, () => db.query(`insert into compra_pagos (compra_id, amount) values ($1, 10000)`, [id]));
    await expect(as("anon", null, () => db.query(`select * from compra_pagos`))).rejects.toThrow();
    // Sin medio de pago queda como transferencia; un medio inventado se rechaza.
    const medio = await db.query<{ payment_method: string }>(`select payment_method from compra_pagos where compra_id = $1`, [id]);
    expect(medio.rows[0].payment_method).toBe("transferencia");
    await expect(as("authenticated", ADMIN, () => db.query(`insert into compra_pagos (compra_id, amount, payment_method) values ($1, 100, 'cheque')`, [id]))).rejects.toThrow();
    await as("authenticated", ADMIN, () => db.query(`insert into compra_pagos (compra_id, amount, payment_method) values ($1, 100, 'inversion')`, [id]));
    const r = await as("authenticated", ADMIN, () => db.query<{ admin_receive_compra: number }>(`select admin_receive_compra($1)`, [id]));
    expect(r.rows[0].admin_receive_compra).toBe(3);
    const cost = async (v: string) => (await db.query<{ cost: number }>(`select cost from variant_costs where variant_id = $1`, [v])).rows[0]?.cost;
    expect(await cost(vs[0].id)).toBe(10000 + 2000 + 2000);
    expect(await cost(vs[1].id)).toBe(20000 + 4000);
    expect((await db.query<{ stock: number }>(`select stock from product_variants where id = $1`, [vs[2].id])).rows[0].stock).toBe(vs[2].stock);
  });
});

describe("ventas en local y gastos (SQL)", () => {
  const venta = (items: { variant_id: string; qty: number; unit_price?: number; gift?: boolean }[], extra: Record<string, unknown> = {}) =>
    JSON.stringify({ client_key: `clave-${Math.random()}`, channel: "local", payment_method: "efectivo", items, ...extra });
  const crear = (payload: string, who = ADMIN) =>
    as("authenticated", who, () => db.query<{ admin_create_venta_local: { id: string; number: number; total: number; repeated: boolean } }>(`select admin_create_venta_local($1::jsonb)`, [payload]));

  it("registra la venta, descuenta el stock, guarda precio y costo, y no se repite", async () => {
    await db.exec(`update product_variants set stock = 10, price = 1750000 where sku = 'DEMO-06-1'; update product_variants set stock = 4, price = 400000 where sku = 'DEMO-07-1'`);
    const a = await variantId("DEMO-06-1");
    const b = await variantId("DEMO-07-1");
    await db.query(`insert into variant_costs (variant_id, cost) values ($1, 763400) on conflict (variant_id) do update set cost = excluded.cost`, [a]);
    await db.query(`delete from variant_costs where variant_id = $1`, [b]);

    const payload = JSON.stringify({
      client_key: "venta-fija-123", channel: "whatsapp", payment_method: "transferencia", customer: "Antonia", discount: 150000,
      items: [{ variant_id: a, qty: 3 }, { variant_id: b, qty: 1, gift: true }],
    });
    const r = (await crear(payload)).rows[0].admin_create_venta_local;
    expect(r.repeated).toBe(false);
    expect(r.total).toBe(3 * 1750000 - 150000);
    expect(await stockOf("DEMO-06-1")).toBe(7);
    expect(await stockOf("DEMO-07-1")).toBe(3);

    const v = (await as("authenticated", ADMIN, () => db.query<{ subtotal: number; total: number; cost_total: number; actor_email: string; sold_on: string }>(`select subtotal, total, cost_total, actor_email, sold_on::text from ventas_locales where id = $1`, [r.id]))).rows[0];
    expect(v).toMatchObject({ subtotal: 5250000, total: 5100000, cost_total: 3 * 763400, actor_email: "socio1@example.com" });
    const items = (await as("authenticated", ADMIN, () => db.query<{ unit_price: number; is_gift: boolean; unit_cost: number | null }>(`select unit_price, is_gift, unit_cost from venta_local_items where venta_id = $1 order by sort_order`, [r.id]))).rows;
    expect(items).toEqual([{ unit_price: 1750000, is_gift: false, unit_cost: 763400 }, { unit_price: 0, is_gift: true, unit_cost: null }]);
    const mov = await db.query<{ kind: string; qty: number }>(`select kind, qty from stock_movements where ref_type = 'venta_local' and ref_id = $1 order by qty`, [r.id]);
    expect(mov.rows).toEqual([{ kind: "venta", qty: -3 }, { kind: "venta", qty: -1 }]);

    // Apretar dos veces "Registrar": misma venta, el stock no baja otra vez.
    const again = (await crear(payload)).rows[0].admin_create_venta_local;
    expect(again).toMatchObject({ id: r.id, repeated: true });
    expect(await stockOf("DEMO-06-1")).toBe(7);
  });

  it("si falta stock de un producto no guarda nada", async () => {
    await db.exec(`update product_variants set stock = 2 where sku = 'DEMO-06-1'; update product_variants set stock = 5 where sku = 'DEMO-07-1'`);
    const a = await variantId("DEMO-06-1");
    const b = await variantId("DEMO-07-1");
    const before = (await db.query<{ n: number }>(`select count(*)::int n from ventas_locales`)).rows[0].n;
    await expect(crear(venta([{ variant_id: b, qty: 1 }, { variant_id: a, qty: 3 }]))).rejects.toThrow(/INSUFFICIENT_STOCK/);
    expect(await stockOf("DEMO-07-1")).toBe(5);
    expect((await db.query<{ n: number }>(`select count(*)::int n from ventas_locales`)).rows[0].n).toBe(before);
  });

  it("valida medio de pago, descuento y productos", async () => {
    const a = await variantId("DEMO-07-1");
    await expect(crear(venta([{ variant_id: a, qty: 1 }], { payment_method: "cheque" }))).rejects.toThrow(/cobró/);
    await expect(crear(venta([], {}))).rejects.toThrow(/al menos un producto/);
    await expect(crear(venta([{ variant_id: a, qty: 1, unit_price: 1000 }], { discount: 5000 }))).rejects.toThrow(/descuento/);
    await expect(crear(venta([{ variant_id: a, qty: 0 }]))).rejects.toThrow(/Cantidad/);
  });

  it("anular devuelve el stock una sola vez", async () => {
    await db.exec(`update product_variants set stock = 6 where sku = 'DEMO-07-1'`);
    const a = await variantId("DEMO-07-1");
    const r = (await crear(venta([{ variant_id: a, qty: 2, unit_price: 500000 }]))).rows[0].admin_create_venta_local;
    expect(await stockOf("DEMO-07-1")).toBe(4);
    await expect(as("authenticated", INTRUSO, () => db.query(`select admin_anular_venta_local($1, 'x')`, [r.id]))).rejects.toThrow(/FORBIDDEN/);
    await as("authenticated", ADMIN, () => db.query(`select admin_anular_venta_local($1, 'me equivoqué')`, [r.id]));
    expect(await stockOf("DEMO-07-1")).toBe(6);
    await expect(as("authenticated", ADMIN, () => db.query(`select admin_anular_venta_local($1, 'otra vez')`, [r.id]))).rejects.toThrow(/ya está anulada/);
    expect(await stockOf("DEMO-07-1")).toBe(6);
  });

  it("solo socios con el segundo paso; las ventas no se tocan por fuera de las funciones", async () => {
    const a = await variantId("DEMO-07-1");
    await expect(crear(venta([{ variant_id: a, qty: 1 }]), INTRUSO)).rejects.toThrow(/FORBIDDEN/);
    await expect(as("authenticated", ADMIN, () => db.query(`select admin_create_venta_local($1::jsonb)`, [venta([{ variant_id: a, qty: 1 }])]), "aal1")).rejects.toThrow(/FORBIDDEN/);
    await expect(as("anon", null, () => db.query(`select * from ventas_locales`))).rejects.toThrow();
    expect((await as("authenticated", INTRUSO, () => db.query(`select * from ventas_locales`))).rows).toHaveLength(0);
    await expect(as("authenticated", ADMIN, () => db.query(`update ventas_locales set total = 1`))).rejects.toThrow();
    await expect(as("authenticated", ADMIN, () => db.query(`insert into ventas_locales (sold_on, channel, payment_method, client_key) values (current_date, 'local', 'efectivo', 'a-mano-12345')`))).rejects.toThrow();
  });

  it("gastos: los cargan y borran los socios, con quién lo cargó", async () => {
    await as("authenticated", ADMIN, () => db.query(`insert into gastos (spent_on, detail, amount, payment_method, actor_email) values ('2026-12-22', 'bolsas', 2090000, 'transferencia', 'otro@x.com')`));
    const g = (await as("authenticated", ADMIN, () => db.query<{ id: string; actor_email: string }>(`select id, actor_email from gastos where detail = 'bolsas'`))).rows[0];
    expect(g.actor_email).toBe("socio1@example.com");
    await expect(as("authenticated", INTRUSO, () => db.query(`insert into gastos (spent_on, detail, amount, payment_method) values (current_date, 'x', 100, 'efectivo')`))).rejects.toThrow();
    await expect(as("anon", null, () => db.query(`select * from gastos`))).rejects.toThrow();
    await as("authenticated", ADMIN, () => db.query(`delete from gastos where id = $1`, [g.id]));
    expect((await db.query(`select 1 from gastos where id = $1`, [g.id])).rows).toHaveLength(0);
  });
});

describe("combos", () => {
  const admin = <T,>(fn: () => Promise<T>) => as("authenticated", ADMIN, fn);
  const order = (items: { variant_id: string; quantity: number }[], phone: string) =>
    as("anon", null, () =>
      db.query<{ r: { number: number } }>(`select create_order($1::jsonb) r`, [
        payload(items, { customer_email: `combo${phone}@example.com`, customer_phone: phone }),
      ]),
    );

  beforeAll(async () => {
    await admin(() =>
      db.exec(`
        insert into products (slug, name) values ('combo-pieza-a', 'Pieza A'), ('combo-pieza-b', 'Pieza B'), ('combo-test', 'Combo test'), ('combo-test-2', 'Combo 2');
        insert into product_variants (product_id, name, sku, price, stock) select id, 'Único', 'PIEZA-A', 100000, 8 from products where slug = 'combo-pieza-a';
        insert into product_variants (product_id, name, sku, price, stock) select id, 'Único', 'PIEZA-B', 50000, 7 from products where slug = 'combo-pieza-b';
        insert into product_variants (product_id, name, sku, price, stock) select id, 'Único', 'COMBO-T', 180000, 99 from products where slug = 'combo-test';
        insert into product_variants (product_id, name, sku, price, stock) select id, 'Único', 'COMBO-T2', 1, 0 from products where slug = 'combo-test-2';
      `),
    );
    const [combo, a, b] = await Promise.all([variantId("COMBO-T"), variantId("PIEZA-A"), variantId("PIEZA-B")]);
    await admin(() =>
      db.query(`insert into combo_items (combo_variant_id, item_variant_id, quantity) values ($1, $2, 1), ($1, $3, 2)`, [combo, a, b]),
    );
  });

  it("el stock del combo es cuántos se pueden armar y no se edita a mano", async () => {
    expect(await stockOf("COMBO-T")).toBe(3); // A: 8, B: 7 / 2
    await admin(() => db.query(`update product_variants set stock = 50 where sku = 'COMBO-T'`));
    expect(await stockOf("COMBO-T")).toBe(3);
    const combo = await variantId("COMBO-T");
    const ajustes = await db.query<{ n: number }>(`select count(*)::int n from stock_movements where variant_id = $1 and kind <> 'inicial'`, [combo]);
    // El alta del producto con stock deja su "Stock inicial"; después, editar el stock del combo no registra nada.
    expect(ajustes.rows[0].n).toBe(0);
    await expect(admin(() => db.query(`select admin_adjust_stock($1, 1, 'x')`, [combo]))).rejects.toThrow(/combo no tiene stock propio/);
  });

  it("vender descuenta cada pieza y cancelar la devuelve", async () => {
    const [combo, a] = await Promise.all([variantId("COMBO-T"), variantId("PIEZA-A")]);
    const res = await order([{ variant_id: combo, quantity: 2 }, { variant_id: a, quantity: 1 }], "2223111111");
    expect(await stockOf("PIEZA-A")).toBe(5);
    expect(await stockOf("PIEZA-B")).toBe(3);
    expect(await stockOf("COMBO-T")).toBe(1);
    await expect(order([{ variant_id: combo, quantity: 2 }], "2223111112")).rejects.toThrow(/INSUFFICIENT_STOCK/);
    expect(await stockOf("PIEZA-A")).toBe(5);

    const id = (await db.query<{ id: string }>(`select id from orders where number = $1`, [res.rows[0].r.number])).rows[0].id;
    await admin(() => db.query(`select admin_update_order_status($1, 'cancelado', null)`, [id]));
    expect(await stockOf("PIEZA-A")).toBe(8);
    expect(await stockOf("PIEZA-B")).toBe(7);
    expect(await stockOf("COMBO-T")).toBe(3);
  });

  it("si entra stock de una pieza, el combo se recalcula", async () => {
    const b = await variantId("PIEZA-B");
    await admin(() => db.query(`select admin_adjust_stock($1, 4, 'compra')`, [b]));
    expect(await stockOf("COMBO-T")).toBe(5);
  });

  it("no se arma un combo dentro de otro y el público no ve las piezas", async () => {
    const [combo, combo2, a] = await Promise.all([variantId("COMBO-T"), variantId("COMBO-T2"), variantId("PIEZA-A")]);
    await expect(admin(() => db.query(`insert into combo_items (combo_variant_id, item_variant_id) values ($1, $2)`, [combo2, combo])))
      .rejects.toThrow(/otro combo adentro/);
    await expect(admin(() => db.query(`insert into combo_items (combo_variant_id, item_variant_id) values ($1, $2)`, [a, combo2])))
      .rejects.toThrow(/pieza de otro combo/);
    await expect(as("anon", null, () => db.query(`select * from combo_items`))).rejects.toThrow();
  });

  it("sin piezas deja de ser combo y queda sin stock", async () => {
    const combo = await variantId("COMBO-T");
    await admin(() => db.query(`delete from combo_items where combo_variant_id = $1`, [combo]));
    expect(await stockOf("COMBO-T")).toBe(0);
  });
});

describe("clientes (SQL)", () => {
  it("la venta rápida guarda el teléfono del cliente, solo con números y + ( ) -", async () => {
    await db.exec(`update product_variants set stock = 5 where sku = 'DEMO-07-1'`);
    const v = await variantId("DEMO-07-1");
    const payload = JSON.stringify({
      client_key: "clave-cliente-tel-1", channel: "whatsapp", payment_method: "efectivo", customer: "Antonia",
      customer_phone: "+54 9 2223 15-123456 <script>", items: [{ variant_id: v, qty: 1, unit_price: 1000 }],
    });
    const r = await as("authenticated", ADMIN, () => db.query<{ admin_create_venta_local: { id: string } }>(`select admin_create_venta_local($1::jsonb)`, [payload]));
    const row = (await db.query<{ customer_phone: string }>(`select customer_phone from ventas_locales where id = $1`, [r.rows[0].admin_create_venta_local.id])).rows[0];
    expect(row.customer_phone).toBe("+54 9 2223 15-123456 ");
  });
});

describe("compras conectadas con cada proveedor (SQL)", () => {
  it("al recibir, el precio de ese proveedor queda en su opción del producto (o se crea), con la fecha de compra", async () => {
    const vs = (await db.query<{ id: string }>(`select id from product_variants order by id limit 2`)).rows;
    const { sup, offer, compra } = await as("authenticated", ADMIN, async () => {
      const s = await db.query<{ id: string }>(`insert into suppliers (name) values ('Prov compras') returning id`);
      const o = await db.query<{ id: string }>(
        `insert into supplier_offers (supplier_id, variant_id, cost, active, notes) values ($1, $2, 5000, false, 'buena costura') returning id`,
        [s.rows[0].id, vs[0].id],
      );
      const c = await db.query<{ id: string }>(`insert into compras (name, supplier_id, supplier_name) values ('Pedido', $1, 'Prov compras') returning id`, [s.rows[0].id]);
      await db.query(`insert into compra_items (compra_id, variant_id, product_name, qty, unit_cost, extras) values ($1, $2, 'A', 2, 6000, '[{"label":"Grabado","amount":1000}]')`, [c.rows[0].id, vs[0].id]);
      await db.query(`insert into compra_items (compra_id, variant_id, product_name, qty, unit_cost) values ($1, $2, 'Mate nuevo', 1, 3000)`, [c.rows[0].id, vs[1].id]);
      return { sup: s.rows[0].id, offer: o.rows[0].id, compra: c.rows[0].id };
    });
    await as("authenticated", ADMIN, () => db.query(`select admin_receive_compra($1)`, [compra]));

    const offers = (await db.query<{ id: string; variant_id: string; cost: number; active: boolean; notes: string; last_bought_at: string | null; description: string }>(
      `select id, variant_id, cost, active, notes, last_bought_at::text, description from supplier_offers where supplier_id = $1 order by created_at`, [sup])).rows;
    expect(offers).toHaveLength(2);
    // La existente: nuevo precio (sin el grabado, que es de este pedido), vuelve a tener stock, notas intactas.
    expect(offers[0]).toMatchObject({ id: offer, cost: 6000, active: true, notes: "buena costura" });
    expect(offers[0].last_bought_at).not.toBeNull();
    // La nueva: se crea con el nombre del ítem.
    expect(offers[1]).toMatchObject({ variant_id: vs[1].id, cost: 3000, active: true, description: "Mate nuevo" });
    const hist = await db.query<{ cost: number }>(`select cost from supplier_price_history where offer_id = $1 order by recorded_at, cost`, [offer]);
    expect(hist.rows.map((h) => h.cost)).toEqual([5000, 6000]);
  });

  it("un pedido sin proveedor elegido no crea opciones", async () => {
    const before = Number((await db.query<{ n: string }>(`select count(*) as n from supplier_offers`)).rows[0].n);
    const v = (await db.query<{ id: string }>(`select id from product_variants order by id limit 1`)).rows[0].id;
    const c = await as("authenticated", ADMIN, async () => {
      const c = await db.query<{ id: string }>(`insert into compras (name, supplier_name) values ('Sin prov', 'Alguien') returning id`);
      await db.query(`insert into compra_items (compra_id, variant_id, product_name, qty, unit_cost) values ($1, $2, 'X', 1, 100)`, [c.rows[0].id, v]);
      return c.rows[0].id;
    });
    await as("authenticated", ADMIN, () => db.query(`select admin_receive_compra($1)`, [c]));
    expect(Number((await db.query<{ n: string }>(`select count(*) as n from supplier_offers`)).rows[0].n)).toBe(before);
  });
});
