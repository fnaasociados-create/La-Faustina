import type { Variant } from "@/lib/types";

/** Código de barras de una variante: su SKU, o uno derivado del id si no tiene SKU. */
export function variantBarcode(v: Pick<Variant, "id" | "sku">): string {
  return (v.sku?.trim() || `V-${v.id.replace(/-/g, "").slice(0, 8)}`).toUpperCase();
}

/** "LF-001001", "lf001001", "1001" -> 1001 (también lee los viejos LM-). */
export function parseOrderCode(code: string): number | null {
  const m = /^\s*(?:[A-Za-z]{1,4}-?)?0*(\d{1,9})\s*$/.exec(code);
  return m ? Number(m[1]) : null;
}

export function normalizeScan(code: string): string {
  return code.trim().toUpperCase();
}
