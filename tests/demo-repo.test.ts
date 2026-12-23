import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createDemoRepos } from "@/lib/data/demo/repo";
import type { CreateOrderInput } from "@/lib/data/types";
type CheckoutInput = CreateOrderInput;

let dir: string;
let repos: ReturnType<typeof createDemoRepos>;

const order = (items: CheckoutInput["items"], extra: Partial<CheckoutInput> = {}): CheckoutInput => ({
  customer_name: "Cliente Prueba",
  customer_email: "Cliente@Example.com",
  customer_phone: "2223000000",
  customer_dni: null,
  shipping_method: "retiro",
  payment_method: "transferencia",
  shipping_cost: 0,
  shipping_service: null,
  address_street: null, address_number: null, address_apartment: null,
  address_city: null, address_province: null, address_postal_code: null,
  notes: null,
  accept_terms: true,
  items,
  ...extra,
});

beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "tc-demo-"));
  repos = createDemoRepos({ dir, getActorEmail: async () => "socio1@demo.local" });
});
afterEach(() => rm(dir, { recursive: true, force: true }));

describe("catálogo demo", () => {
  it("lista las 5 categorías reales", async () => {
    const cats = await repos.store.listCategories();
    expect(cats.map((c) => c.name)).toEqual(["Mates", "Materas", "Yerberas", "Cuchillos", "Artículos de cuero"]);
  });

  it("no muestra en la tienda una categoría sin productos", async () => {
    await repos.admin.createCategory({ name: "Ponchos", slug: "", description: "", sort_order: 9, active: true });
    expect((await repos.admin.listCategories()).some((c) => c.name === "Ponchos")).toBe(true);
    expect((await repos.store.listCategories()).some((c) => c.name === "Ponchos")).toBe(false);
  });

  it("todos los productos semilla son DEMO", async () => {
    const all = await repos.store.listProducts({});
    expect(all.length).toBe(10);
    expect(all.every((p) => p.is_demo && p.name.startsWith("DEMO"))).toBe(true);
  });

  it("busca sin tildes y filtra por categoría", async () => {
    expect((await repos.store.listProducts({ q: "cuchíllo" })).length).toBe(2);
    expect((await repos.store.listProducts({ categorySlug: "mates" })).length).toBe(2);
    expect((await repos.store.listProducts({ q: "inexistente" })).length).toBe(0);
  });

  it("ordena por precio", async () => {
    const asc = await repos.store.listProducts({ sort: "precio-asc" });
    const prices = asc.map((p) => p.min_price!);
    expect(prices).toEqual([...prices].sort((a, b) => a - b));
  });

  it("oculta productos de categorías ocultas", async () => {
    const cats = await repos.admin.listCategories();
    const mates = cats.find((c) => c.slug === "mates")!;
    await repos.admin.updateCategory(mates.id, { ...mates, active: false });
    expect((await repos.store.listProducts({})).length).toBe(8);
    expect(await repos.store.getProductBySlug("demo-mate-calabaza")).toBeNull();
  });
});

describe("pedidos demo", () => {
  it("crea un pedido, recalcula precios y reserva stock", async () => {
    const { number, public_token } = await repos.store.createOrder(order([{ variant_id: "var-01-1", quantity: 2 }, { variant_id: "var-01-1", quantity: 1 }]));
    expect(number).toBe(1001);
    const pub = await repos.store.getPublicOrder(public_token);
    expect(pub!.total).toBe(3 * 1000000);
    expect(pub!.payment_status).toBe("pendiente");
    expect(pub!.items).toHaveLength(1);
    const p = await repos.store.getProductBySlug("demo-mate-calabaza");
    expect(p!.variants.find((v) => v.id === "var-01-1")!.stock).toBe(5);
  });

  it("rechaza stock insuficiente sin modificar nada", async () => {
    await expect(repos.store.createOrder(order([{ variant_id: "var-01-1", quantity: 1 }, { variant_id: "var-01-2", quantity: 99 }])))
      .rejects.toMatchObject({ code: "INSUFFICIENT_STOCK" });
    const p = await repos.store.getProductBySlug("demo-mate-calabaza");
    expect(p!.variants.find((v) => v.id === "var-01-1")!.stock).toBe(8);
    expect(await repos.admin.listOrders({})).toHaveLength(0);
  });

  it("rechaza variantes inexistentes u ocultas", async () => {
    await expect(repos.store.createOrder(order([{ variant_id: "nope", quantity: 1 }]))).rejects.toMatchObject({ code: "VARIANT_UNAVAILABLE" });
    const prod = await repos.admin.getProduct("prod-01");
    await repos.admin.updateProduct("prod-01", { ...prod!, active: false });
    await expect(repos.store.createOrder(order([{ variant_id: "var-01-1", quantity: 1 }]))).rejects.toMatchObject({ code: "VARIANT_UNAVAILABLE" });
  });

  it("envío por Correo suma el costo cotizado al total", async () => {
    const { public_token } = await repos.store.createOrder(order([{ variant_id: "var-03-2", quantity: 1 }], {
      shipping_method: "correo", shipping_cost: 1050000, shipping_service: "Correo Argentino · Clásico a domicilio",
      address_street: "Calle", address_number: "1", address_city: "Brandsen", address_province: "Buenos Aires", address_postal_code: "1980",
    }));
    const o = (await repos.store.getPublicOrder(public_token))!;
    expect(o.shipping_cost).toBe(1050000);
    expect(o.total).toBe(4000000 + 1050000);
  });

  it("envío gratis desde el monto de configuración (aunque el pedido traiga un costo)", async () => {
    const { public_token } = await repos.store.createOrder(order([{ variant_id: "var-03-1", quantity: 3 }], {
      shipping_method: "correo", shipping_cost: 1050000, shipping_service: null,
      address_street: "Calle", address_number: "1", address_city: "Brandsen", address_province: "Buenos Aires", address_postal_code: "1980",
    }));
    const o = (await repos.store.getPublicOrder(public_token))!;
    expect(o.subtotal).toBe(12000000);
    expect(o.shipping_cost).toBe(0);
    expect(o.total).toBe(12000000);
  });

  it("Mercado Pago: marca pagado una sola vez y rechaza montos menores", async () => {
    const { public_token } = await repos.store.createOrder(order([{ variant_id: "var-05-1", quantity: 1 }], { payment_method: "mercadopago" }));
    expect(await repos.store.serverMarkPaidMP(public_token, "123", 100)).toBe("monto");
    expect(await repos.store.serverMarkPaidMP(public_token, "124", 1200000)).toBe("ok");
    expect(await repos.store.serverMarkPaidMP(public_token, "124", 1200000)).toBe("ya_pagado");
    const o = (await repos.store.serverGetOrder(public_token))!;
    expect(o.payment_status).toBe("pagado");
    expect(o.mp_payment_id).toBe("124");
    expect(o.items[0].weight_g).toBe(500);
  });

  it("cancelar devuelve el stock, registra al socio y es definitivo", async () => {
    await repos.store.createOrder(order([{ variant_id: "var-07-2", quantity: 1 }]));
    const [o] = await repos.admin.listOrders({});
    let p = await repos.admin.getProduct("prod-07");
    expect(p!.variants.find((v) => v.id === "var-07-2")!.stock).toBe(0);

    await repos.admin.updateOrderStatus(o.id, "cancelado", "cliente desistió");
    p = await repos.admin.getProduct("prod-07");
    expect(p!.variants.find((v) => v.id === "var-07-2")!.stock).toBe(1);

    const detail = await repos.admin.getOrder(o.id);
    expect(detail!.events.at(-1)).toMatchObject({ type: "estado", to_value: "cancelado", actor_email: "socio1@demo.local" });
    await expect(repos.admin.updateOrderStatus(o.id, "confirmado", null)).rejects.toMatchObject({ code: "INVALID_TRANSITION" });
    await expect(repos.admin.setPaymentStatus(o.id, "pagado", null)).rejects.toMatchObject({ code: "INVALID_TRANSITION" });
  });

  it("marca pago manualmente con registro", async () => {
    await repos.store.createOrder(order([{ variant_id: "var-05-1", quantity: 1 }]));
    const [o] = await repos.admin.listOrders({});
    await repos.admin.setPaymentStatus(o.id, "pagado", "op 123");
    const d = await repos.admin.getOrder(o.id);
    expect(d!.payment_status).toBe("pagado");
    expect(d!.events.map((e) => e.type)).toEqual(["creado", "pago"]);
  });

  it("borra los productos DEMO conservando los pedidos", async () => {
    await repos.store.createOrder(order([{ variant_id: "var-05-1", quantity: 1 }]));
    expect(await repos.admin.deleteDemoProducts()).toBe(10);
    expect(await repos.store.listProducts({})).toHaveLength(0);
    const [o] = await repos.admin.listOrders({});
    const d = await repos.admin.getOrder(o.id);
    expect(d!.items[0].product_name).toBe("DEMO Yerbera forrada en cuero");
    expect(d!.items[0].product_id).toBeNull();
  });

  it("pedidos concurrentes no venden de más", async () => {
    // var-07-2 tiene stock 1: de 5 pedidos simultáneos solo uno puede salir.
    const results = await Promise.allSettled(
      Array.from({ length: 5 }, () => repos.store.createOrder(order([{ variant_id: "var-07-2", quantity: 1 }]))),
    );
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  });
});

describe("ventas en local y caja (demo)", () => {
  it("descuenta stock, no se repite, se anula una vez y entra en la caja por medio de pago", async () => {
    const [p] = await repos.admin.listProducts();
    const v = p.variants[0];
    const stock = v.stock;
    await repos.admin.setVariantCost(v.id, { cost: 1000, margin_pct: null });
    const input = {
      client_key: "clave-demo-001", sold_on: "", channel: "local" as const, payment_method: "efectivo" as const,
      customer: "Meme", note: "", discount: 0, items: [{ variant_id: v.id, qty: 1, unit_price: 5000, gift: false }],
    };
    const r = await repos.admin.createVentaLocal(input);
    expect(r).toMatchObject({ number: 1, total: 5000, repeated: false });
    expect((await repos.admin.createVentaLocal(input)).repeated).toBe(true);
    const after = (await repos.admin.getProduct(p.id))!.variants.find((x) => x.id === v.id)!;
    expect(after.stock).toBe(stock - 1);

    await repos.admin.createGasto({ spent_on: "2026-12-22", detail: "bolsas", amount: 2000, payment_method: "efectivo" });
    const hoy = new Date().toLocaleDateString("en-CA", { timeZone: "America/Argentina/Buenos_Aires" });
    const caja = await repos.admin.caja("2000-01-01", hoy);
    expect(caja.ventas).toHaveLength(1);
    expect(caja.ventas[0]).toMatchObject({ cost_total: 1000, customer: "Meme" });
    expect(caja.gastos.map((g) => g.detail)).toEqual(["bolsas"]);

    await repos.admin.anularVentaLocal(r.id, "prueba");
    await expect(repos.admin.anularVentaLocal(r.id, "prueba")).rejects.toThrow(/ya está anulada/);
    expect((await repos.admin.getProduct(p.id))!.variants.find((x) => x.id === v.id)!.stock).toBe(stock);
  });

  it("no vende más de lo que hay", async () => {
    const [p] = await repos.admin.listProducts();
    const v = p.variants[0];
    await expect(
      repos.admin.createVentaLocal({
        client_key: "clave-demo-002", sold_on: "", channel: "whatsapp", payment_method: "transferencia",
        customer: "", note: "", discount: 0, items: [{ variant_id: v.id, qty: v.stock + 1, unit_price: 100, gift: false }],
      }),
    ).rejects.toThrow(/stock suficiente/);
    expect(await repos.admin.listVentasLocales("2000-01-01", "2100-01-01")).toHaveLength(0);
  });
});

describe("compras conectadas con cada proveedor (demo)", () => {
  it("al recibir, el precio de ese proveedor queda en su opción del producto", async () => {
    const a = repos.admin;
    const sup = await a.createSupplier({
      name: "Prov demo", kind: "proveedor", shipping_cost: null, commercial_terms: "", warranty: "", contact_name: "",
      whatsapp: "", email: "", city: "", province: "", cuit: "", payment_terms: "", lead_time_days: null,
      min_order: "", rating: null, notes: "", active: true,
    });
    const [p] = await a.listProducts();
    const v = p.variants[0];
    const id = await a.createCompra({ name: "Pedido", supplier_id: sup.id, supplier_name: "Prov demo", supplier_phone: "" });
    await a.addCompraItem(id, { variant_id: v.id, product_name: p.name, supplier_name: "", supplier_phone: "", qty: 2, unit_cost: 4200, sale_price: null, extras: [] });
    await a.receiveCompra(id);
    const offers = (await a.listOffers()).filter((o) => o.supplier_id === sup.id);
    expect(offers).toHaveLength(1);
    expect(offers[0]).toMatchObject({ variant_id: v.id, cost: 4200, active: true });
    expect(offers[0].last_bought_at).toBeTruthy();
  });
});

describe("pedido sin proveedor (demo)", () => {
  it("se le puede elegir proveedor mientras no llegó, y después no", async () => {
    const a = repos.admin;
    const sup = await a.createSupplier({
      name: "Prov tarde", kind: "proveedor", shipping_cost: null, commercial_terms: "", warranty: "", contact_name: "",
      whatsapp: "", email: "", city: "", province: "", cuit: "", payment_terms: "", lead_time_days: null,
      min_order: "", rating: null, notes: "", active: true,
    });
    const id = await a.createCompra({ name: "Viejo", supplier_id: null, supplier_name: "", supplier_phone: "" });
    await a.setCompraSupplier(id, { supplier_id: sup.id, supplier_name: "Prov tarde", supplier_phone: "" });
    expect((await a.getCompra(id))?.supplier_id).toBe(sup.id);
    await a.receiveCompra(id);
    await expect(a.setCompraSupplier(id, { supplier_id: null, supplier_name: "", supplier_phone: "" })).rejects.toThrow(/ya llegó/);
  });
});
