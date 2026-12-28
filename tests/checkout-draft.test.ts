import { describe, expect, it } from "vitest";
import { checkoutSchema } from "@/lib/validation";
import { CHECKOUT_DRAFT_TTL_MS, parseDraft, pickDraft, serializeDraft } from "@/lib/checkout-draft";

describe("borrador del checkout", () => {
  const values = {
    customer_name: "Juana Pérez",
    customer_email: "juana@example.com",
    customer_phone: "2223 000000",
    shipping_method: "correo",
    address_postal_code: "1980",
    address_province: "Buenos Aires",
    accept_terms: "on",
    items: '[{"variant_id":"x","quantity":1}]',
    otro: "no",
  };

  it("guarda solo los datos de la persona, sin carrito ni términos", () => {
    const d = pickDraft(values);
    expect(d.customer_name).toBe("Juana Pérez");
    expect(d.address_province).toBe("Buenos Aires");
    expect(d).not.toHaveProperty("accept_terms");
    expect(d).not.toHaveProperty("items");
    expect(d).not.toHaveProperty("otro");
  });

  it("recupera lo guardado después de recargar la página", () => {
    const raw = serializeDraft(values, 1_000);
    expect(parseDraft(raw, 1_000 + 16 * 60_000)).toEqual(pickDraft(values));
  });

  it("descarta borradores vencidos o rotos", () => {
    const raw = serializeDraft(values, 1_000);
    expect(parseDraft(raw, 1_000 + CHECKOUT_DRAFT_TTL_MS + 1)).toBeNull();
    expect(parseDraft("{roto", 0)).toBeNull();
    expect(parseDraft(null, 0)).toBeNull();
    expect(parseDraft(JSON.stringify({ at: 0, v: { customer_name: 5 } }), 0)).toBeNull();
  });
});

describe("errores del checkout en un solo intento", () => {
  it("marca contacto y dirección juntos", () => {
    const r = checkoutSchema.safeParse({
      customer_name: "",
      customer_email: "",
      customer_phone: "",
      shipping_method: "correo",
      payment_method: "transferencia",
      accept_terms: false,
      items: [{ variant_id: "v1", quantity: 1 }],
    });
    expect(r.success).toBe(false);
    const fields = r.error!.issues.map((i) => i.path[0]);
    expect(fields).toEqual(expect.arrayContaining(["customer_name", "accept_terms", "address_street", "address_postal_code"]));
  });
});
