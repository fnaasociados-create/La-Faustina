import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createDemoRepos } from "@/lib/data/demo/repo";
import { landedUnitCost, nameSimilarity, parseWeights, recommend, suggestMatches } from "@/lib/suppliers";
import { purchaseOrderMessage, whatsappLink } from "@/lib/purchasing";
import type { OfferWithContext } from "@/lib/types";

const base = {
  active: true, supplier_active: true, min_qty: null, supplier_shipping_cost: null, claims_count: 0,
  lead_time_days: null, supplier_lead_time_days: null, quality: null,
} as unknown as OfferWithContext;

describe("recomendación de compra", () => {
  it("no elige solo por precio: calidad y demora pesan", () => {
    const offers = [
      { ...base, id: "barato", supplier_name: "A", cost: 100000, quality: 2, supplier_lead_time_days: 15 },
      { ...base, id: "bueno", supplier_name: "B", cost: 108000, quality: 5, supplier_lead_time_days: 4 },
    ] as OfferWithContext[];
    const r = recommend(offers)!;
    expect(r.offerId).toBe("bueno");
    expect(r.reason).toMatch(/8 % más cara que A/);
    expect(r.reason).toMatch(/calidad 5 contra 2/);
  });

  it("si el precio pesa todo, gana el más barato", () => {
    const offers = [
      { ...base, id: "barato", supplier_name: "A", cost: 100000, quality: 2 },
      { ...base, id: "bueno", supplier_name: "B", cost: 108000, quality: 5 },
    ] as OfferWithContext[];
    expect(recommend(offers, parseWeights("100,0,0,0"))!.offerId).toBe("barato");
  });

  it("prorratea el envío del proveedor y penaliza reclamos", () => {
    expect(landedUnitCost({ cost: 100000, min_qty: null, supplier_shipping_cost: 500000 })).toBe(150000);
    const offers = [
      { ...base, id: "x", supplier_name: "X", cost: 100000, quality: 4, claims_count: 3 },
      { ...base, id: "y", supplier_name: "Y", cost: 100000, quality: 4, claims_count: 0 },
    ] as OfferWithContext[];
    expect(recommend(offers)!.offerId).toBe("y");
  });

  it("pesos inválidos vuelven al default", () => {
    expect(parseWeights("a,b")).toEqual({ price: 40, quality: 35, lead: 15, claims: 10 });
  });
});

describe("mismo producto con distinto nombre", () => {
  it("reconoce nombres parecidos aunque cambien plurales y tildes", () => {
    expect(nameSimilarity("Mates de calabaza chicos", "DEMO Mate de calabaza Chico")).toBeGreaterThan(0.6);
    expect(nameSimilarity("Cuchillo criollo", "Matera de cuero")).toBe(0);
  });
  it("sugiere la variante correcta", () => {
    const m = suggestMatches("Matera cuero negra", [
      { id: "v1", product: "Matera de cuero", variant: "Negra" },
      { id: "v2", product: "Matera de cuero", variant: "Marrón" },
      { id: "v3", product: "Mate de calabaza", variant: "Chico" },
    ]);
    expect(m[0].variantId).toBe("v1");
  });
});

describe("mensaje de WhatsApp", () => {
  it("arma el pedido y el enlace wa.me", () => {
    const text = purchaseOrderMessage({
      number: 7, total: 1060000, shipping_cost: 60000, notes: "",
      items: [{ qty_ordered: 10, description: "Mate imperial", unit_cost: 100000, supplier_sku: "MI-1" }],
    } as never);
    expect(text).toContain("OC-0007");
    expect(text).toContain("• 10 × Mate imperial (cód. MI-1)");
    expect(whatsappLink("011 15 1234-5678", "hola")).toBe("https://wa.me/54111512345678?text=hola");
    expect(whatsappLink("", "x")).toBeNull();
  });
});

let dir: string;
let repos: ReturnType<typeof createDemoRepos>;
beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "tc-po-"));
  repos = createDemoRepos({ dir, getActorEmail: async () => "socio2@demo.local" });
});
afterEach(() => rm(dir, { recursive: true, force: true }));

const stockOf = async (variantId: string) =>
  (await repos.admin.listProducts()).flatMap((p) => p.variants).find((v) => v.id === variantId)!.stock;

describe("libro de movimientos (demo)", () => {
  it("cada venta y cancelación queda registrada y cuadra con el stock", async () => {
    const before = await stockOf("var-05-1");
    await repos.store.createOrder({
      customer_name: "Cliente", customer_email: "c@x.com", customer_phone: "2223000000", customer_dni: null,
      shipping_method: "retiro", address_street: null, address_number: null, address_apartment: null, address_city: null,
      address_province: null, address_postal_code: null, notes: null, accept_terms: true,
      payment_method: "transferencia", shipping_cost: 0, shipping_service: null,
      items: [{ variant_id: "var-05-1", quantity: 2 }],
    });
    const [order] = await repos.admin.listOrders({});
    await repos.admin.updateOrderStatus(order.id, "cancelado", null);
    const moves = await repos.admin.listStockMovements({ variantId: "var-05-1" });
    expect(moves.map((m) => [m.kind, m.qty])).toEqual([["cancelacion", 2], ["venta", -2], ["inicial", before]]);
    expect(moves[0].stock_after).toBe(await stockOf("var-05-1"));
  });

  it("editar el stock a mano queda como ajuste con el socio", async () => {
    await repos.admin.bulkUpdateStock([{ variant_id: "var-05-1", price: 1200000, stock: 15 }]);
    const [m] = await repos.admin.listStockMovements({ variantId: "var-05-1" });
    expect(m).toMatchObject({ kind: "ajuste", qty: 5, stock_after: 15, actor_email: "socio2@demo.local" });
  });

  it("ajuste con motivo; no permite stock negativo", async () => {
    expect(await repos.admin.adjustStock("var-07-2", -1, "rotura")).toBe(0);
    await expect(repos.admin.adjustStock("var-07-2", -1, "otra")).rejects.toMatchObject({ code: "INSUFFICIENT_STOCK" });
    await expect(repos.admin.adjustStock("var-07-2", 1, "  ")).rejects.toMatchObject({ code: "INVALID_ORDER" });
  });
});

describe("órdenes de compra (demo)", () => {
  async function poWithMate(qty = 10) {
    const poId = await repos.admin.draftPurchaseOrderFor("sup-demo-2");
    await repos.admin.addPurchaseItem(poId, { offer_id: "off-demo-2", variant_id: "var-01-1", description: "Mate chico", qty_ordered: qty, unit_cost: 430000 });
    return poId;
  }

  it("arma, agrupa la misma oferta y usa el envío del proveedor", async () => {
    const poId = await poWithMate(5);
    expect(await repos.admin.draftPurchaseOrderFor("sup-demo-2")).toBe(poId);
    await repos.admin.addPurchaseItem(poId, { offer_id: "off-demo-2", variant_id: "var-01-1", description: "Mate chico", qty_ordered: 3, unit_cost: 430000 });
    const po = (await repos.admin.getPurchaseOrder(poId))!;
    expect(po.items).toHaveLength(1);
    expect(po.items[0].qty_ordered).toBe(8);
    expect(po.shipping_cost).toBe(600000);
    expect(po.total).toBe(8 * 430000 + 600000);
  });

  it("recepción parcial suma stock una sola vez, lo fallado genera reclamo", async () => {
    const poId = await poWithMate(10);
    await expect(repos.admin.receivePurchaseOrder(poId, randomUUID(), [], null)).rejects.toMatchObject({ code: "INVALID_TRANSITION" });
    await repos.admin.setPurchaseOrderStatus(poId, "enviada");
    const before = await stockOf("var-01-1");
    const item = (await repos.admin.getPurchaseOrder(poId))!.items[0];

    const key = randomUUID();
    const line = [{ item_id: item.id, qty_good: 6, qty_defective: 1, invoiced_unit_cost: 450000 }];
    expect(await repos.admin.receivePurchaseOrder(poId, key, line, "remito 1")).toBe("recibida_parcial");
    expect(await repos.admin.receivePurchaseOrder(poId, key, line, "doble clic")).toBe("recibida_parcial");
    expect(await stockOf("var-01-1")).toBe(before + 6);

    const claims = await repos.admin.listClaims({ supplierId: "sup-demo-2" });
    expect(claims[0]).toMatchObject({ qty: 1, status: "abierto", offer_id: "off-demo-2" });
    expect((await repos.admin.listOffers()).find((o) => o.id === "off-demo-2")!.claims_count).toBe(1);

    await expect(
      repos.admin.receivePurchaseOrder(poId, randomUUID(), [{ item_id: item.id, qty_good: 4, qty_defective: 0, invoiced_unit_cost: null }], null),
    ).rejects.toMatchObject({ code: "INVALID_ORDER" }); // quedan 3, no 4
    expect(await repos.admin.receivePurchaseOrder(poId, randomUUID(), [{ item_id: item.id, qty_good: 3, qty_defective: 0, invoiced_unit_cost: null }], null)).toBe("recibida");
    expect(await stockOf("var-01-1")).toBe(before + 9);
    const po = (await repos.admin.getPurchaseOrder(poId))!;
    expect(po.items[0]).toMatchObject({ qty_received: 9, qty_defective: 1, invoiced_unit_cost: 450000 });
    expect(po.receipts).toHaveLength(2);
    await expect(repos.admin.setPurchaseOrderStatus(poId, "cancelada")).rejects.toMatchObject({ code: "INVALID_TRANSITION" });
  });

  it("no se edita una orden enviada ni se envía vacía; no se borra un proveedor con compras", async () => {
    const empty = await repos.admin.createPurchaseOrder("sup-demo-1");
    await expect(repos.admin.setPurchaseOrderStatus(empty, "enviada")).rejects.toMatchObject({ code: "INVALID_ORDER" });
    const poId = await poWithMate(2);
    await repos.admin.setPurchaseOrderStatus(poId, "enviada");
    const item = (await repos.admin.getPurchaseOrder(poId))!.items[0];
    await expect(repos.admin.updatePurchaseItem(item.id, 5, 1)).rejects.toMatchObject({ code: "INVALID_TRANSITION" });
    await expect(repos.admin.deleteSupplier("sup-demo-2")).rejects.toMatchObject({ code: "CONFLICT" });
  });

  it("no recibe ítems sin vincular al catálogo", async () => {
    const poId = await repos.admin.createPurchaseOrder("sup-demo-1");
    await repos.admin.addPurchaseItem(poId, { offer_id: null, variant_id: null, description: "Mate nuevo", qty_ordered: 2, unit_cost: 100000 });
    await repos.admin.setPurchaseOrderStatus(poId, "enviada");
    const item = (await repos.admin.getPurchaseOrder(poId))!.items[0];
    await expect(
      repos.admin.receivePurchaseOrder(poId, randomUUID(), [{ item_id: item.id, qty_good: 2, qty_defective: 0, invoiced_unit_cost: null }], null),
    ).rejects.toThrow(/Vinculá/);
  });
});
