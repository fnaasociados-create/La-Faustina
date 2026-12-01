import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createDemoRepos } from "@/lib/data/demo/repo";
import { parseOrderCode, variantBarcode } from "@/lib/packing";
import type { CreateOrderInput as CheckoutInput } from "@/lib/data/types";

let dir: string;
let repos: ReturnType<typeof createDemoRepos>;
const checkout = (method: "retiro" | "correo"): CheckoutInput => ({
  payment_method: "transferencia", shipping_cost: method === "retiro" ? 0 : 900000, shipping_service: null,
  customer_name: "Cliente", customer_email: `c${Math.random()}@x.com`, customer_phone: String(Math.floor(Math.random() * 1e9)), customer_dni: null,
  shipping_method: method, address_street: method === "retiro" ? null : "Calle", address_number: method === "retiro" ? null : "1",
  address_apartment: null, address_city: method === "retiro" ? null : "Chascomús", address_province: method === "retiro" ? null : "Buenos Aires",
  address_postal_code: method === "retiro" ? null : "7130", notes: null, accept_terms: true,
  items: [{ variant_id: "var-01-1", quantity: 2 }, { variant_id: "var-05-1", quantity: 1 }],
});

beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "tc-dep-"));
  repos = createDemoRepos({ dir, getActorEmail: async () => "socio3@demo.local" });
});
afterEach(() => rm(dir, { recursive: true, force: true }));

describe("códigos", () => {
  it("lee números de pedido escaneados o tipeados", () => {
    expect(parseOrderCode("LF-001001")).toBe(1001);
    expect(parseOrderCode("lm001001")).toBe(1001);
    expect(parseOrderCode(" 1001 ")).toBe(1001);
    expect(parseOrderCode("DEMO-01-1")).toBeNull();
  });
  it("usa el SKU o un código derivado", () => {
    expect(variantBarcode({ id: "x", sku: "demo-01-1" })).toBe("DEMO-01-1");
    expect(variantBarcode({ id: "1234abcd-0000", sku: null })).toBe("V-1234ABCD");
  });
});

describe("circuito de depósito (demo)", () => {
  it("solo los pagados entran a la cola; armar exige pago; despachar exige armado", async () => {
    const { number } = await repos.store.createOrder(checkout("correo"));
    expect(await repos.admin.listFulfillmentQueue()).toHaveLength(0);
    const [o] = await repos.admin.listOrders({});
    await expect(repos.admin.markPacked(o.id)).rejects.toThrow(/no está pagado/);

    await repos.admin.setPaymentStatus(o.id, "pagado", null);
    expect((await repos.admin.listFulfillmentQueue()).map((x) => x.id)).toEqual([o.id]);

    expect(await repos.admin.markLabelsPrinted([o.id])).toBe(1);
    const packing = (await repos.admin.getPackingOrder(number))!;
    expect(packing.items.map((i) => [i.codes[0], i.quantity])).toEqual([["DEMO-01-1", 2], ["DEMO-05-1", 1]]);

    await expect(repos.admin.dispatchOrder(o.id, "Correo", "AB123")).rejects.toThrow(/armar/);
    await repos.admin.markPacked(o.id);
    await expect(repos.admin.dispatchOrder(o.id, "Correo", " ")).rejects.toThrow(/seguimiento/);
    await repos.admin.dispatchOrder(o.id, "Correo Argentino", "CA123456789AR");

    const d = (await repos.admin.getOrder(o.id))!;
    expect(d).toMatchObject({ status: "enviado", tracking_number: "CA123456789AR", packed_by_email: "socio3@demo.local" });
    expect(d.label_printed_at).toBeTruthy();
    expect(d.events.slice(-2).map((e) => e.note)).toEqual(["Armado y verificado con escáner", "Despachado por Correo Argentino · seguimiento CA123456789AR"]);
    expect(await repos.admin.listFulfillmentQueue()).toHaveLength(0);
    const pub = await repos.store.getPublicOrder(d.public_token);
    expect(pub).toMatchObject({ tracking_number: "CA123456789AR", carrier: "Correo Argentino" });
  });

  it("retiro: se marca listo para retirar sin seguimiento", async () => {
    await repos.store.createOrder(checkout("retiro"));
    const [o] = await repos.admin.listOrders({});
    await repos.admin.setPaymentStatus(o.id, "pagado", null);
    await repos.admin.markPacked(o.id);
    await repos.admin.dispatchOrder(o.id, "retiro", "");
    const d = (await repos.admin.getOrder(o.id))!;
    expect(d.status).toBe("enviado");
    expect(d.events.at(-1)!.note).toBe("Listo para retirar");
  });
});
