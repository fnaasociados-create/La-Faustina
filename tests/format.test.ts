import { describe, expect, it } from "vitest";
import { centsToInput, formatOrderNumber, formatPrice, instagramLink, normalizeSearch, parsePriceToCents, searchTerms, slugify } from "@/lib/format";

describe("precios", () => {
  it.each([
    ["12500", 1250000],
    ["12.500", 1250000],
    ["12.500,50", 1250050],
    ["12500,5", 1250050],
    ["$ 1.234.567", 123456700],
    ["99.5", 9950],
    ["0", 0],
  ])("parsea %s", (input, cents) => expect(parsePriceToCents(input)).toBe(cents));

  it.each(["", "abc", "-5", "12,345,6", "1.23.4", "12,999"])("rechaza %s", (input) => {
    expect(parsePriceToCents(input)).toBeNull();
  });

  it("ida y vuelta input <-> centavos", () => {
    for (const c of [0, 100, 1250000, 1250050, 1250005]) expect(parsePriceToCents(centsToInput(c))).toBe(c);
  });

  it("formatea en pesos argentinos", () => {
    expect(formatPrice(1250000)).toBe("$ 12.500");
    expect(formatPrice(1250050)).toBe("$ 12.500,5");
  });

  it("numera pedidos", () => expect(formatOrderNumber(1001)).toBe("LF-001001"));
});

describe("búsqueda y slugs", () => {
  it("normaliza tildes y mayúsculas", () => {
    expect(normalizeSearch("Artículos de CUERO, Ñandú")).toBe("articulos de cuero nandu");
  });
  it("descarta términos cortos y caracteres especiales", () => {
    expect(searchTerms("a mate% _calabaza")).toEqual(["mate", "calabaza"]);
  });
  it("genera slugs", () => expect(slugify("Matera de Cuero Ñ — Edición 2")).toBe("matera-de-cuero-n-edicion-2"));
});

describe("instagram", () => {
  it.each([
    ["@la.faustina", "https://www.instagram.com/la.faustina/"],
    ["lafaustina", "https://www.instagram.com/lafaustina/"],
    ["https://www.instagram.com/lafaustina/", "https://www.instagram.com/lafaustina/"],
    ["", null],
    ["no es un usuario", null],
  ])("%s", (value, expected) => {
    expect(instagramLink(value)).toBe(expected);
  });
});
