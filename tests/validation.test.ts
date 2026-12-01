import { describe, expect, it } from "vitest";
import { checkoutSchema, mergeCartItems } from "@/lib/validation";

const base = {
  customer_name: "Juana Pérez",
  customer_email: "juana@example.com",
  customer_phone: "+54 9 2223 000000",
  customer_dni: "",
  shipping_method: "retiro",
  payment_method: "transferencia",
  notes: "",
  accept_terms: true,
  items: [{ variant_id: "v1", quantity: 1 }],
};

describe("checkout", () => {
  it("acepta retiro sin dirección", () => {
    const r = checkoutSchema.safeParse(base);
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.customer_dni).toBeNull();
  });

  it("exige dirección completa para envío", () => {
    const r = checkoutSchema.safeParse({ ...base, shipping_method: "correo" });
    expect(r.success).toBe(false);
    const fields = r.error!.issues.map((i) => i.path[0]);
    expect(fields).toEqual(expect.arrayContaining(["address_street", "address_city", "address_province", "address_postal_code"]));
  });

  it("valida provincia y código postal", () => {
    const ok = checkoutSchema.safeParse({
      ...base, shipping_method: "correo", address_street: "Calle 1", address_number: "100",
      address_city: "Brandsen", address_province: "Buenos Aires", address_postal_code: "B1980ABC",
    });
    expect(ok.success).toBe(true);
    const bad = checkoutSchema.safeParse({
      ...base, shipping_method: "correo", address_street: "Calle 1", address_number: "100",
      address_city: "X", address_province: "Narnia", address_postal_code: "12",
    });
    expect(bad.success).toBe(false);
  });

  it("exige un medio de pago válido y no acepta el envío a coordinar viejo", () => {
    expect(checkoutSchema.safeParse({ ...base, payment_method: "mercadopago" }).success).toBe(true);
    expect(checkoutSchema.safeParse({ ...base, payment_method: "efectivo" }).success).toBe(false);
    expect(checkoutSchema.safeParse({ ...base, payment_method: undefined }).success).toBe(false);
    expect(checkoutSchema.safeParse({ ...base, shipping_method: "envio_coordinar" }).success).toBe(false);
  });

  it("exige aceptar términos, email válido y carrito no vacío", () => {
    expect(checkoutSchema.safeParse({ ...base, accept_terms: false }).success).toBe(false);
    expect(checkoutSchema.safeParse({ ...base, customer_email: "no-es-email" }).success).toBe(false);
    expect(checkoutSchema.safeParse({ ...base, items: [] }).success).toBe(false);
    expect(checkoutSchema.safeParse({ ...base, items: [{ variant_id: "v1", quantity: 0 }] }).success).toBe(false);
    expect(checkoutSchema.safeParse({ ...base, items: [{ variant_id: "v1", quantity: 999 }] }).success).toBe(false);
  });

  it("une líneas repetidas", () => {
    expect(mergeCartItems([{ variant_id: "a", quantity: 1 }, { variant_id: "a", quantity: 2 }, { variant_id: "b", quantity: 1 }]))
      .toEqual([{ variant_id: "a", quantity: 3 }, { variant_id: "b", quantity: 1 }]);
  });
});
