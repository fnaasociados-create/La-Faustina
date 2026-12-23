import { describe, expect, it } from "vitest";
import { agruparClientes, buscarClientes, telefonoClave } from "@/lib/clientes";
import type { ClientesData } from "@/lib/types";

const order = (o: Partial<ClientesData["orders"][number]>): ClientesData["orders"][number] => ({
  id: Math.random().toString(), number: 1001, customer_name: "Ana", customer_phone: "", customer_email: "", total: 1000,
  created_at: "2026-12-10T15:00:00Z", status: "nuevo", payment_status: "pagado", ...o,
});
const venta = (v: Partial<ClientesData["ventas"][number]>): ClientesData["ventas"][number] => ({
  id: Math.random().toString(), number: 1, customer: "", customer_phone: "", total: 500, sold_on: "2026-12-12",
  created_at: "2026-12-12T15:00:00Z", status: "registrada", channel: "local", ...v,
});

describe("telefonoClave", () => {
  it("el mismo celular escrito de distintas formas da la misma clave", () => {
    const k = "2223123456";
    expect(telefonoClave("+54 9 2223 123456")).toBe(k);
    expect(telefonoClave("02223 15-123456")).toBe(k);
    expect(telefonoClave("5492223123456")).toBe(k);
    expect(telefonoClave("123")).toBe("");
  });
});

describe("agruparClientes", () => {
  it("junta web y en persona por teléfono, y por nombre cuando no hay teléfono", () => {
    const list = agruparClientes({
      orders: [
        order({ customer_name: "Antonia Pérez", customer_phone: "+54 9 2223 123456", total: 5000 }),
        order({ customer_name: "Otro", customer_phone: "1144445555", status: "cancelado" }),
      ],
      ventas: [
        venta({ customer: "Antonia", customer_phone: "02223 15-123456", total: 2000, channel: "whatsapp", sold_on: "2026-12-20" }),
        venta({ customer: "antonia pérez", total: 1000 }),
        venta({ customer: "Meme", total: 7000 }),
        venta({ customer: "", total: 99 }),
        venta({ customer: "Meme", total: 1, status: "anulada" }),
      ],
    });
    expect(list.map((c) => c.name)).toEqual(["Antonia Pérez", "Meme"]);
    const a = list[0];
    expect(a.compras).toHaveLength(3);
    expect(a.total).toBe(8000);
    expect(a.ultima).toBe("2026-12-20");
    expect(a.canales.sort()).toEqual(["local", "web", "whatsapp"]);
    expect(list[1].total).toBe(7000);
  });

  it("busca por nombre o por parte del teléfono", () => {
    const list = agruparClientes({ orders: [order({ customer_name: "Juan Gómez", customer_phone: "2223 456789" })], ventas: [venta({ customer: "Meme" })] });
    expect(buscarClientes(list, "gomez").map((c) => c.name)).toEqual(["Juan Gómez"]);
    expect(buscarClientes(list, "4567").map((c) => c.name)).toEqual(["Juan Gómez"]);
    expect(buscarClientes(list, "")).toHaveLength(2);
  });
});
