import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createDemoRepos } from "@/lib/data/demo/repo";
import { csvCell, groupByVariant, highlights, marginPct } from "@/lib/suppliers";
import type { OfferInput, SupplierInput } from "@/lib/validation";
import type { OfferWithContext } from "@/lib/types";

describe("cálculos de proveedores", () => {
  it("margen sobre precio de venta", () => {
    expect(marginPct(10000, 6000)).toBeCloseTo(0.4);
    expect(marginPct(null, 6000)).toBeNull();
    expect(marginPct(10000, 12000)).toBeCloseTo(-0.2);
  });

  const base = { active: true, supplier_active: true } as OfferWithContext;
  it("marca más barato y mejor calidad (ignorando no vigentes)", () => {
    const offers = [
      { ...base, id: "a", cost: 500, quality: 3 },
      { ...base, id: "b", cost: 700, quality: 5 },
      { ...base, id: "c", cost: 100, quality: 5, active: false },
      { ...base, id: "d", cost: 600, quality: 5 },
    ] as OfferWithContext[];
    expect(highlights(offers)).toEqual({ cheapest: "a", bestQuality: "d" });
  });

  it("agrupa por variante ordenando por costo", () => {
    const g = groupByVariant([
      { ...base, id: "x", variant_id: "v1", cost: 9 },
      { ...base, id: "y", variant_id: "v1", cost: 3 },
      { ...base, id: "z", variant_id: null, cost: 1 },
    ] as OfferWithContext[]);
    expect(g.get("v1")!.map((o) => o.id)).toEqual(["y", "x"]);
    expect(g.get("sin-vincular")!.map((o) => o.id)).toEqual(["z"]);
  });

  it("CSV: escapa separadores y evita inyección de fórmulas", () => {
    expect(csvCell('a;b"c')).toBe('"a;b""c"');
    expect(csvCell("=HYPERLINK(1)")).toBe("'=HYPERLINK(1)");
    expect(csvCell(null)).toBe("");
  });
});

let dir: string;
let repos: ReturnType<typeof createDemoRepos>;
const supplier: SupplierInput = {
  name: "Proveedor Test", kind: "proveedor", shipping_cost: null, commercial_terms: "", warranty: "", contact_name: "", whatsapp: "", email: "", city: "", province: "", cuit: "",
  payment_terms: "", lead_time_days: 5, min_order: "", rating: 4, notes: "", active: true,
};
const offer = (supplier_id: string, extra: Partial<OfferInput> = {}): OfferInput => ({
  supplier_id, variant_id: "var-01-1", supplier_sku: null, description: "", cost: 300000,
  min_qty: null, quality: 4, lead_time_days: null, notes: "", finish: "", material: "", active: true, ...extra,
});

beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "tc-sup-"));
  repos = createDemoRepos({ dir, getActorEmail: async () => "socio3@demo.local" });
});
afterEach(() => rm(dir, { recursive: true, force: true }));

describe("proveedores demo", () => {
  it("trae los 2 proveedores DEMO con sus ofertas", async () => {
    const list = await repos.admin.listSuppliers();
    expect(list.map((s) => s.name)).toEqual(["DEMO Proveedor Llanura", "DEMO Proveedor Norte"]);
    const offers = await repos.admin.listOffers({ productId: "prod-01" });
    expect(offers).toHaveLength(2);
    expect(offers[0].variant_price).toBe(1000000);
  });

  it("crea proveedor y oferta, y registra historial al cambiar el costo", async () => {
    const s = await repos.admin.createSupplier(supplier);
    await repos.admin.createOffer(offer(s.id));
    let detail = await repos.admin.getSupplier(s.id);
    expect(detail!.offers).toHaveLength(1);
    expect(detail!.offers[0]).toMatchObject({ product_name: "DEMO Mate de calabaza", supplier_lead_time_days: 5 });
    const id = detail!.offers[0].id;

    await repos.admin.updateOffer(id, offer(s.id, { cost: 350000 }));
    await repos.admin.updateOffer(id, offer(s.id, { cost: 350000, notes: "sin cambio de costo" }));
    detail = await repos.admin.getSupplier(s.id);
    expect(detail!.history.map((h) => h.cost)).toEqual([350000, 300000]);
    expect(detail!.history[0].actor_email).toBe("socio3@demo.local");
  });

  it("filtra ofertas por categoría y desvincula al borrar el producto", async () => {
    expect((await repos.admin.listOffers({ categoryId: "cat-cuchillos" })).map((o) => o.id)).toEqual(["off-demo-5"]);
    await repos.admin.deleteProduct("prod-01");
    const unlinked = (await repos.admin.listOffers()).filter((o) => o.variant_id === null);
    expect(unlinked.map((o) => o.id).sort()).toEqual(["off-demo-1", "off-demo-2"]);
  });

  it("borrar proveedor borra sus ofertas", async () => {
    await repos.admin.deleteSupplier("sup-demo-2");
    const offers = await repos.admin.listOffers();
    expect(offers.every((o) => o.supplier_id === "sup-demo-1")).toBe(true);
  });

  it("rechaza ofertas de proveedores o variantes inexistentes", async () => {
    await expect(repos.admin.createOffer(offer("nope"))).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(repos.admin.createOffer(offer("sup-demo-1", { variant_id: "nope" }))).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});
