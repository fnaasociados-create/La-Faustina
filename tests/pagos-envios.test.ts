import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  billableWeightG,
  buildBox,
  freeShippingMin,
  postalDigits,
  provinceCode,
  qualifiesForFreeShipping,
  referenceRate,
  zoneOf,
} from "@/lib/shipping";
import { whatsappLink } from "@/lib/format";
import { verifyWebhookSignature } from "@/lib/payments/mercadopago";
import { PROVINCES } from "@/config/site";

describe("envíos", () => {
  it("todas las provincias tienen código de Correo y zona", () => {
    for (const p of PROVINCES) expect(provinceCode(p)).toMatch(/^[A-Z]$/);
    expect(zoneOf("Buenos Aires")).toBe(1);
    expect(zoneOf("Mendoza")).toBe(2);
    expect(zoneOf("Salta")).toBe(3);
  });

  it("arma el bulto sumando pesos y apilando alturas, con valores por defecto", () => {
    const box = buildBox([
      { quantity: 2, weight_g: 400, length_cm: 12, width_cm: 12, height_cm: 12 },
      { quantity: 1, weight_g: null, length_cm: null, width_cm: null, height_cm: null },
    ]);
    expect(box).toEqual({ weight_g: 150 + 800 + 800, length_cm: 25, width_cm: 20, height_cm: 36 });
    expect(billableWeightG(box)).toBe(Math.max(1750, Math.ceil(((25 * 20 * 36) / 6000) * 1000)));
  });

  it("tarifa de referencia: escalones de 1 kg y redondeo a $500", () => {
    const chico = { weight_g: 500, length_cm: 10, width_cm: 10, height_cm: 10 };
    expect(referenceRate("Buenos Aires", chico)).toBe(10500 * 100);
    expect(referenceRate("Salta", chico)).toBe(11500 * 100);
    const cinco = { weight_g: 5000, length_cm: 10, width_cm: 10, height_cm: 10 };
    expect(referenceRate("Mendoza", cinco)).toBe(19000 * 100);
  });

  it("envío gratis desde el monto configurado", () => {
    expect(freeShippingMin({ free_shipping_min: "100000" })).toBe(10_000_000);
    expect(freeShippingMin({ free_shipping_min: "" })).toBeNull();
    expect(qualifiesForFreeShipping(9_999_999, { free_shipping_min: "100000" })).toBe(false);
    expect(qualifiesForFreeShipping(10_000_000, { free_shipping_min: "100000" })).toBe(true);
    expect(qualifiesForFreeShipping(99_000_000, { free_shipping_min: "" })).toBe(false);
  });

  it("código postal: 4 dígitos o CPA", () => {
    expect(postalDigits("1980")).toBe("1980");
    expect(postalDigits("B1980ABC")).toBe("1980");
    expect(postalDigits("19800")).toBeNull();
  });
});

describe("WhatsApp de comprobantes", () => {
  it("normaliza los formatos comunes", () => {
    const want = "https://wa.me/5492223123456?text=hola";
    expect(whatsappLink("+54 9 2223 123456", "hola")).toBe(want);
    expect(whatsappLink("02223 15-123456", "hola")).toBe(want);
    expect(whatsappLink("5492223123456", "hola")).toBe(want);
    expect(whatsappLink("2223123456", "hola")).toBe(want);
    expect(whatsappLink("123", "hola")).toBeNull();
  });
});

describe("firma de webhooks de Mercado Pago", () => {
  const secret = "secreto";
  const sign = (manifest: string) => createHmac("sha256", secret).update(manifest).digest("hex");

  it("acepta la firma correcta y rechaza las demás", () => {
    const v1 = sign("id:123456;request-id:abc-1;ts:1700000000;");
    const ok = { secret, xSignature: `ts=1700000000,v1=${v1}`, xRequestId: "abc-1", dataId: "123456" };
    expect(verifyWebhookSignature(ok)).toBe(true);
    expect(verifyWebhookSignature({ ...ok, dataId: "123457" })).toBe(false);
    expect(verifyWebhookSignature({ ...ok, xRequestId: "otro" })).toBe(false);
    expect(verifyWebhookSignature({ ...ok, xSignature: null })).toBe(false);
    expect(verifyWebhookSignature({ ...ok, secret: "" })).toBe(false);
  });
});
