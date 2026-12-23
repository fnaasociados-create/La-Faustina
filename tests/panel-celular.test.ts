import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createDemoRepos } from "@/lib/data/demo/repo";
import { plazoDePago } from "@/lib/order-steps";

let dir: string;
let repos: ReturnType<typeof createDemoRepos>;

beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "tc-panel-"));
  repos = createDemoRepos({ dir, getActorEmail: async () => "socio2@demo.local" });
});
afterEach(() => rm(dir, { recursive: true, force: true }));

describe("plazo de pago", () => {
  const creado = "2026-12-23T12:00:00.000Z";
  const base = { status: "nuevo" as const, payment_status: "pendiente" as const, created_at: creado };

  it("cuenta las horas que quedan hasta la cancelación automática", () => {
    const p = plazoDePago(base, 10, Date.parse("2026-12-23T15:30:00.000Z"))!;
    expect(p.minutos).toBe(6 * 60 + 30);
    expect(p.texto).toBe("Quedan 6 h 30 min");
    expect(p.vence).toBe("19:00"); // 22:00 UTC = 19:00 en Argentina
    expect(p.urgente).toBe(false);
  });

  it("marca como urgente cuando faltan menos de 2 horas", () => {
    const p = plazoDePago(base, 10, Date.parse("2026-12-23T21:15:00.000Z"))!;
    expect(p.texto).toBe("Quedan 45 min");
    expect(p.urgente).toBe(true);
  });

  it("no corre para pedidos pagados o cancelados", () => {
    expect(plazoDePago({ ...base, payment_status: "pagado" }, 10)).toBeNull();
    expect(plazoDePago({ ...base, status: "cancelado" }, 10)).toBeNull();
  });
});

describe("combos: suma tachada automática (demo)", () => {
  it("el precio tachado es la suma de las piezas y sigue los cambios de precio", async () => {
    const a = repos.admin;
    const piezas = (await a.listProducts()).flatMap((p) => p.variants).slice(0, 2);
    const p = await a.createProduct({ name: "Combo prueba", slug: "", description: "", category_id: null, active: true, featured: false });
    const combo = await a.createVariant(p.id, {
      name: "Único", sku: null, price: 100, compare_at_price: null, stock: 0, active: true, weight_g: null, length_cm: null, width_cm: null, height_cm: null,
    });
    await a.setComboItem(combo, piezas[0].id, 2);
    await a.setComboItem(combo, piezas[1].id, 1);
    await a.syncComboCompareAt([combo]);
    const items = await a.listComboItems(combo);
    expect(items.map((i) => i.price)).toEqual([piezas[0].price, piezas[1].price]);
    const suma = 2 * piezas[0].price + piezas[1].price;
    const leer = async () => (await a.getProduct(p.id))!.variants[0].compare_at_price;
    expect(await leer()).toBe(suma);

    // Cambia el precio de una pieza: el combo se actualiza.
    await a.bulkUpdateStock([{ variant_id: piezas[1].id, price: piezas[1].price + 5000, stock: piezas[1].stock }]);
    await a.syncComboCompareAt([piezas[1].id]);
    expect(await leer()).toBe(suma + 5000);

    // Si el combo no es más barato que sus piezas, no se muestra tachado.
    await a.bulkUpdateStock([{ variant_id: combo, price: suma + 999999, stock: 0 }]);
    await a.syncComboCompareAt([combo]);
    expect(await leer()).toBeNull();
  });
});
