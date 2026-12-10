import type { CompraDetail, CompraExtra, CompraItem, CompraPago } from "@/lib/types";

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

export type LineaCompra = {
  item: CompraItem;
  /** Extras por unidad de este producto (grabado, etc.). */
  extraUnit: number;
  /** Parte por unidad de los gastos del pedido prorrateados. */
  shareUnit: number;
  /** Costo final por unidad (lo que queda como costo al recibir). */
  finalUnit: number;
  /** Total de la línea con todo. */
  total: number;
};

/** Totales del pedido: productos, extras, prorrateo, pagos y ganancia. Igual que en la base al recibir. */
export function calcCompra(c: Pick<CompraDetail, "items" | "extras" | "pagos">) {
  const pedidos = c.items.filter((i) => !i.skipped);
  const base = pedidos.reduce((s, i) => s + i.qty * i.unit_cost, 0);
  const prorr = c.extras.filter((e) => e.mode === "prorratear").reduce((s, e) => s + e.amount, 0);
  const unico = c.extras.filter((e) => e.mode === "unico").reduce((s, e) => s + e.amount, 0);
  const lineas: LineaCompra[] = pedidos.map((item) => {
    const extraUnit = item.extras.reduce((s, e) => s + e.amount, 0);
    const shareUnit = base > 0 ? (prorr * (item.qty * item.unit_cost)) / base / item.qty : 0;
    const finalUnit = Math.round(item.unit_cost + extraUnit + shareUnit);
    return { item, extraUnit, shareUnit, finalUnit, total: Math.round((item.unit_cost + extraUnit + shareUnit) * item.qty) };
  });
  const itemExtras = lineas.reduce((s, l) => s + l.extraUnit * l.item.qty, 0);
  const total = base + itemExtras + prorr + unico;
  const paid = c.pagos.reduce((s, p) => s + p.amount, 0);
  const sale = pedidos.reduce((s, i) => s + i.qty * (i.sale_price ?? 0), 0);
  return {
    lineas,
    byId: new Map(lineas.map((l) => [l.item.id, l])),
    units: pedidos.reduce((s, i) => s + i.qty, 0),
    base,
    itemExtras,
    prorr,
    unico,
    total,
    paid,
    pending: Math.max(0, total - paid),
    sale,
    /** Ganancia si se vende todo (los gastos únicos también restan). */
    gain: sale ? sale - total : null,
  };
}

/** Totales para la lista, sin cargar el detalle. */
export function resumenCompra(items: Pick<CompraItem, "qty" | "unit_cost" | "sale_price" | "skipped" | "extras">[], extras: Pick<CompraExtra, "amount">[], pagos: Pick<CompraPago, "amount">[]) {
  const pedidos = items.filter((i) => !i.skipped);
  return {
    items: pedidos.length,
    units: pedidos.reduce((s, i) => s + i.qty, 0),
    total_cost:
      pedidos.reduce((s, i) => s + i.qty * (i.unit_cost + (i.extras ?? []).reduce((a, e) => a + e.amount, 0)), 0) +
      extras.reduce((s, e) => s + e.amount, 0),
    total_sale: pedidos.reduce((s, i) => s + i.qty * (i.sale_price ?? 0), 0),
    paid: pagos.reduce((s, p) => s + p.amount, 0),
  };
}

/** Mensaje de WhatsApp con el pedido entero para el proveedor (solo lo que se pide). */
export function mensajePedido(storeName: string, items: CompraItem[]) {
  const lines = items.filter((i) => !i.skipped).map((i) => `• ${i.qty} x ${i.product_name}${i.extras.length ? ` (${i.extras.map((e) => e.label).join(", ")})` : ""}`);
  return `Hola! Te escribo de ${storeName}. Te quería hacer este pedido:\n${lines.join("\n")}\n\n¿Me confirmás disponibilidad, total y cuándo estaría? Gracias!`;
}

/** "2026-12-15" → "15/12/2026" (sin corrimiento de zona horaria). */
export function fechaCorta(d: string | null) {
  if (!d) return "";
  const [y, m, day] = d.slice(0, 10).split("-");
  return `${day}/${m}/${y}`;
}

export const hoyAR = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Argentina/Buenos_Aires" });
