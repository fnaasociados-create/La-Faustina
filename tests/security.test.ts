import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createDemoRepos } from "@/lib/data/demo/repo";
import { sniffImageType } from "@/lib/image-check";
import { hit } from "@/lib/rate-limit";
import type { CreateOrderInput as CheckoutInput } from "@/lib/data/types";

let dir: string;
let repos: ReturnType<typeof createDemoRepos>;
const order = (email: string, phone = "2223000000"): CheckoutInput => ({
  customer_name: "Cliente", customer_email: email, customer_phone: phone, customer_dni: null, shipping_method: "retiro",
  address_street: null, address_number: null, address_apartment: null, address_city: null, address_province: null,
  address_postal_code: null, notes: null, accept_terms: true, items: [{ variant_id: "var-05-1", quantity: 1 }],
  payment_method: "transferencia", shipping_cost: 0, shipping_service: null,
});

beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "tc-sec-"));
  repos = createDemoRepos({ dir, getActorEmail: async () => "socio1@demo.local" });
});
afterEach(() => rm(dir, { recursive: true, force: true }));

describe("anti acaparamiento", () => {
  it("máximo 3 pedidos impagos por email o teléfono", async () => {
    for (let i = 0; i < 3; i++) await repos.store.createOrder(order("a@x.com"));
    await expect(repos.store.createOrder(order("a@x.com"))).rejects.toThrow(/3 pedidos pendientes/);
    await expect(repos.store.createOrder(order("b@x.com", "222-300-0000"))).rejects.toThrow(/3 pedidos pendientes/);
    // pagar uno libera un lugar
    const [o] = await repos.admin.listOrders({});
    await repos.admin.setPaymentStatus(o.id, "pagado", null);
    await expect(repos.store.createOrder(order("a@x.com"))).resolves.toBeTruthy();
  });

  it("cancela impagos de más de 48 h y devuelve el stock", async () => {
    await repos.store.createOrder(order("c@x.com"));
    const file = path.join(dir, "demo-db.json");
    const data = JSON.parse(await readFile(file, "utf8"));
    const stockBefore = data.variants.find((v: { id: string }) => v.id === "var-05-1").stock;
    data.orders[0].created_at = new Date(Date.now() - 49 * 3600_000).toISOString();
    await writeFile(file, JSON.stringify(data));

    const [o] = await repos.admin.listOrders({});
    expect(o.status).toBe("cancelado");
    const detail = await repos.admin.getOrder(o.id);
    expect(detail!.events.at(-1)).toMatchObject({ to_value: "cancelado", actor_email: "sistema" });
    const after = (await repos.admin.getProduct("prod-05"))!.variants.find((v) => v.id === "var-05-1")!.stock;
    expect(after).toBe(stockBefore + 1);
    await repos.admin.listOrders({}); // no se devuelve dos veces
    expect((await repos.admin.getProduct("prod-05"))!.variants.find((v) => v.id === "var-05-1")!.stock).toBe(after);
  });
});

describe("imágenes", () => {
  it("reconoce firmas reales y rechaza archivos disfrazados", () => {
    expect(sniffImageType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
    expect(sniffImageType(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe("image/png");
    expect(sniffImageType(new TextEncoder().encode("RIFF____WEBPVP8 "))).toBe("image/webp");
    expect(sniffImageType(new TextEncoder().encode("<svg onload=alert(1)>"))).toBeNull();
    expect(sniffImageType(new TextEncoder().encode("%PDF-1.7"))).toBeNull();
  });
});

describe("límite de intentos", () => {
  it("bloquea al superar el límite dentro de la ventana", () => {
    const key = `t-${Math.random()}`;
    for (let i = 0; i < 5; i++) expect(hit(key, 5, 60_000).ok).toBe(true);
    const r = hit(key, 5, 60_000);
    expect(r.ok).toBe(false);
    expect(r.retryInSec).toBeGreaterThan(0);
  });
});
