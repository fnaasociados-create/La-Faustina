import type { CompraItem } from "@/lib/types";

/** "Diciembre de 2026" (hora de Argentina). */
export function mesActual(date = new Date()) {
  const s = date.toLocaleDateString("es-AR", { month: "long", year: "numeric", timeZone: "America/Argentina/Buenos_Aires" });
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export type GrupoProveedor = {
  key: string;
  name: string;
  phone: string;
  items: CompraItem[];
  cost: number;
  sale: number;
  units: number;
};

/** Agrupa los ítems por proveedor (mismo nombre, sin importar mayúsculas). */
export function porProveedor(items: CompraItem[]): GrupoProveedor[] {
  const map = new Map<string, GrupoProveedor>();
  for (const i of items) {
    const key = i.supplier_name.trim().toLowerCase() || "—";
    const g = map.get(key) ?? { key, name: i.supplier_name.trim() || "Sin proveedor", phone: "", items: [], cost: 0, sale: 0, units: 0 };
    if (!g.phone && i.supplier_phone) g.phone = i.supplier_phone;
    g.items.push(i);
    g.cost += i.qty * i.unit_cost;
    g.sale += i.qty * (i.sale_price ?? 0);
    g.units += i.qty;
    map.set(key, g);
  }
  return [...map.values()].sort((a, b) => (a.key === "—" ? 1 : b.key === "—" ? -1 : a.name.localeCompare(b.name, "es")));
}

/** Mensaje de WhatsApp para pedirle al proveedor. */
export function mensajeProveedor(storeName: string, g: GrupoProveedor) {
  const lines = g.items.map((i) => `• ${i.qty} x ${i.product_name}`);
  return `Hola! Te escribo de ${storeName}. Te quería hacer este pedido:\n${lines.join("\n")}\n\n¿Me confirmás disponibilidad y total? Gracias!`;
}
