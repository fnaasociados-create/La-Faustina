import { describe, expect, it } from "vitest";
import { diaSiguiente, medioPagoProveedor, mesDe, resumenCaja, totalVenta } from "@/lib/caja";
import type { VentaLocal } from "@/lib/types";

const venta = (v: Partial<VentaLocal>): VentaLocal => ({
  id: Math.random().toString(), number: 1, sold_on: "2026-12-10", channel: "local", payment_method: "efectivo",
  customer: "", customer_phone: "", note: "", subtotal: 0, discount: 0, total: 0, cost_total: 0, status: "registrada",
  actor_email: null, created_at: "2026-12-10T15:00:00Z", anulada_at: null, anulada_motivo: "", items: [], ...v,
});

describe("mesDe", () => {
  it("arma el mes pedido con su anterior y siguiente", () => {
    expect(mesDe("2026-12")).toMatchObject({ mes: "2026-12", from: "2026-12-01", to: "2026-12-31", label: "Diciembre de 2026", prev: "2026-11", next: "2027-01" });
    expect(mesDe("2027-02")).toMatchObject({ from: "2027-02-01", to: "2027-02-28", prev: "2027-01" });
    expect(mesDe("2026-01").prev).toBe("2025-12");
  });
  it("sin mes (o con uno inválido) usa el mes actual de Argentina", () => {
    // 1 de enero a las 01:00 UTC todavía es 31 de diciembre en Argentina.
    expect(mesDe(null, new Date("2027-01-01T01:00:00Z")).mes).toBe("2026-12");
    expect(mesDe("2026-13", new Date("2026-05-10T12:00:00Z")).mes).toBe("2026-05");
  });
  it("día siguiente", () => {
    expect(diaSiguiente("2026-12-31")).toBe("2027-01-01");
    expect(diaSiguiente("2028-02-28")).toBe("2028-02-29");
  });
});

describe("totalVenta", () => {
  it("los regalos no suman al total pero sí al costo", () => {
    const t = totalVenta([{ qty: 3, unit_price: 1750000, gift: false, unit_cost: 763400 }, { qty: 1, unit_price: 1768000, gift: true, unit_cost: 872500 }], 150000);
    expect(t).toEqual({ subtotal: 5250000, total: 5100000, cost: 3 * 763400 + 872500, gain: 5100000 - (3 * 763400 + 872500), sinCosto: false });
  });
  it("avisa si falta el costo de un producto", () => {
    expect(totalVenta([{ qty: 1, unit_price: 100, gift: false, unit_cost: null }]).sinCosto).toBe(true);
  });
});

describe("resumenCaja", () => {
  it("separa efectivo y transferencia, resta gastos y no cuenta las anuladas", () => {
    const r = resumenCaja({
      ventas: [
        venta({ payment_method: "efectivo", total: 10600000, cost_total: 7233900 }),
        venta({ payment_method: "transferencia", total: 28468000, cost_total: 16013700, sold_on: "2026-12-11" }),
        venta({ payment_method: "efectivo", total: 99900, status: "anulada" }),
      ],
      gastos: [{ id: "g", spent_on: "2026-12-22", detail: "bolsas", amount: 2090000, payment_method: "transferencia", actor_email: null, created_at: "" }],
      // 23/12 02:00 UTC = 22/12 23:00 en Argentina
      web: [{ total: 500000, payment_method: "mercadopago", created_at: "2026-12-23T02:00:00Z" }],
      pagos_proveedores: [
        { amount: 300000, paid_at: "2026-12-05", payment_method: "transferencia" },
        { amount: 100000, paid_at: "2026-12-11", payment_method: "efectivo" },
        // Pagado con la inversión inicial: no sale de la caja.
        { amount: 9900000, paid_at: "2026-12-12", payment_method: "inversion" },
      ],
    });
    expect(r.entradas.efectivo).toBe(10600000);
    expect(r.entradas.transferencia).toBe(28468000);
    // Los pagos a proveedores se restan del medio con que se pagaron.
    expect(r.saldo.transferencia).toBe(28468000 - 2090000 - 300000);
    expect(r.saldo.efectivo).toBe(10600000 - 100000);
    expect(r.saldo.mercadopago).toBe(500000);
    expect(r.totalEntradas).toBe(10600000 + 28468000 + 500000);
    expect(r.saldoTotal).toBe(10600000 + 28468000 + 500000 - 2090000 - 400000);
    expect(r.local).toMatchObject({ count: 2, ganancia: 10600000 - 7233900 + 28468000 - 16013700, anuladas: 1 });
    expect(r.totalCompras).toBe(400000);
    expect(r.inversion).toBe(9900000);
    expect(r.porDia.map((d) => d.dia)).toEqual(["2026-12-22", "2026-12-11", "2026-12-10", "2026-12-05"]);
    expect(r.porDia[0]).toMatchObject({ web: 500000, gastos: 2090000 });
  });
});

describe("medioPagoProveedor", () => {
  it("sin medio guardado, lo cargado antes del corte es inversión inicial y lo de después, transferencia", () => {
    expect(medioPagoProveedor({ created_at: "2026-12-23T20:00:00Z" })).toBe("inversion");
    expect(medioPagoProveedor({ created_at: "2026-12-24T12:00:00Z" })).toBe("transferencia");
    expect(medioPagoProveedor({ payment_method: "efectivo", created_at: "2026-12-01T00:00:00Z" })).toBe("efectivo");
  });
});
