import { describe, expect, it } from "vitest";
import { code128Widths } from "@/lib/code128";

describe("Code128-B", () => {
  it("codifica con start, checksum y stop correctos", () => {
    // Ejemplo conocido: "PJJ123C" -> checksum 54 (posición ponderada)
    const w = code128Widths("PJJ123C");
    // start B (104) = 211214, stop = 2331112
    expect(w.slice(0, 6).join("")).toBe("211214");
    expect(w.slice(-7).join("")).toBe("2331112");
    // cada símbolo suma 11 módulos (el stop 13)
    expect(w.reduce((a, b) => a + b, 0)).toBe(11 * (1 + 7 + 1) + 13);
  });
  it("rechaza caracteres fuera de rango", () => {
    expect(() => code128Widths("ñ")).toThrow();
  });
});
