import { CAJA_METHODS, type CajaData, type CajaMethod, type PagoProveedorMedio, type VentaChannel, type VentaLocal } from "@/lib/types";

export const CHANNEL_LABEL: Record<VentaChannel, string> = {
  local: "En persona",
  whatsapp: "WhatsApp",
  instagram: "Instagram",
  otro: "Otro",
};

export const METHOD_LABEL: Record<CajaMethod, string> = {
  efectivo: "Efectivo",
  transferencia: "Transferencia",
  mercadopago: "Mercado Pago",
  otro: "Otro",
};

/** Medios para un pago a proveedor: los de la caja y la inversión inicial. */
export const PAGO_LABEL: Record<PagoProveedorMedio, string> = { ...METHOD_LABEL, inversion: "Inversión inicial" };

/**
 * Los pagos a proveedores cargados antes de que la caja los restara (24/12/2026,
 * 06:35 en Argentina) se hicieron con la inversión inicial de los socios.
 */
export const CORTE_INVERSION_INICIAL = "2026-12-24T09:35:00Z";

/** Medio de un pago a proveedor; si la base todavía no lo guarda, se deduce por la fecha de carga. */
export function medioPagoProveedor(p: { payment_method?: PagoProveedorMedio | null; created_at?: string | null }): PagoProveedorMedio {
  if (p.payment_method) return p.payment_method;
  return p.created_at && p.created_at < CORTE_INVERSION_INICIAL ? "inversion" : "transferencia";
}

const TZ = "America/Argentina/Buenos_Aires";

/** Día (YYYY-MM-DD) en hora de Argentina de un instante ISO. */
export function diaAR(iso: string | Date): string {
  return new Date(iso).toLocaleDateString("en-CA", { timeZone: TZ });
}

export type Mes = { mes: string; from: string; to: string; label: string; prev: string; next: string };

/** Mes pedido por la URL (?mes=2026-12) o el mes actual de Argentina. */
export function mesDe(param?: string | null, now = new Date()): Mes {
  const m = /^(\d{4})-(\d{2})$/.exec(param ?? "");
  let y: number, mo: number;
  if (m && Number(m[2]) >= 1 && Number(m[2]) <= 12) {
    y = Number(m[1]);
    mo = Number(m[2]);
  } else {
    const [ty, tm] = diaAR(now).split("-");
    y = Number(ty);
    mo = Number(tm);
  }
  const key = (yy: number, mm: number) => `${yy}-${String(mm).padStart(2, "0")}`;
  const last = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  const label = new Date(Date.UTC(y, mo - 1, 15)).toLocaleDateString("es-AR", { month: "long", year: "numeric", timeZone: "UTC" });
  return {
    mes: key(y, mo),
    from: `${key(y, mo)}-01`,
    to: `${key(y, mo)}-${String(last).padStart(2, "0")}`,
    label: label.charAt(0).toUpperCase() + label.slice(1),
    prev: mo === 1 ? key(y - 1, 12) : key(y, mo - 1),
    next: mo === 12 ? key(y + 1, 1) : key(y, mo + 1),
  };
}

/** Totales de una venta mientras se arma (misma cuenta que la base). */
export function totalVenta(items: { qty: number; unit_price: number; gift: boolean; unit_cost?: number | null }[], discount = 0) {
  const subtotal = items.reduce((s, i) => s + (i.gift ? 0 : i.qty * i.unit_price), 0);
  const cost = items.reduce((s, i) => s + i.qty * (i.unit_cost ?? 0), 0);
  const sinCosto = items.some((i) => i.unit_cost === null || i.unit_cost === undefined);
  const total = Math.max(0, subtotal - discount);
  return { subtotal, total, cost, gain: total - cost, sinCosto };
}

/** Ganancia de una venta registrada (total cobrado menos lo que nos costó, regalos incluidos). */
export const gananciaVenta = (v: Pick<VentaLocal, "total" | "cost_total">) => v.total - v.cost_total;
export const ventaSinCosto = (v: Pick<VentaLocal, "items">) => v.items.some((i) => i.unit_cost === null);

const porMedio = () => Object.fromEntries(CAJA_METHODS.map((m) => [m, 0])) as Record<CajaMethod, number>;

export type DiaCaja = { dia: string; local: number; web: number; gastos: number; compras: number };

/**
 * Resumen de caja de un período: cuánto entró por cada medio (ventas en local
 * y pedidos web pagados), cuánto salió en gastos y en pagos a proveedores, y
 * cuánto queda. Las ventas anuladas no cuentan.
 */
export function resumenCaja(data: CajaData) {
  const ventas = data.ventas.filter((v) => v.status === "registrada");
  const entradas = porMedio();
  const gastos = porMedio();
  const compras = porMedio();
  const dias = new Map<string, DiaCaja>();
  const dia = (d: string) => {
    const x = dias.get(d) ?? { dia: d, local: 0, web: 0, gastos: 0, compras: 0 };
    dias.set(d, x);
    return x;
  };

  for (const v of ventas) {
    entradas[v.payment_method] += v.total;
    dia(v.sold_on).local += v.total;
  }
  for (const o of data.web) {
    entradas[o.payment_method] += o.total;
    dia(diaAR(o.created_at)).web += o.total;
  }
  for (const g of data.gastos) {
    gastos[g.payment_method] += g.amount;
    dia(g.spent_on).gastos += g.amount;
  }
  let inversion = 0;
  for (const p of data.pagos_proveedores) {
    // Lo pagado con la inversión inicial no sale de la caja.
    if (p.payment_method === "inversion") {
      inversion += p.amount;
      continue;
    }
    compras[p.payment_method] += p.amount;
    dia(p.paid_at).compras += p.amount;
  }

  const saldo = porMedio();
  for (const m of CAJA_METHODS) saldo[m] = entradas[m] - gastos[m] - compras[m];
  const sum = (r: Record<CajaMethod, number>) => CAJA_METHODS.reduce((s, m) => s + r[m], 0);

  const localTotal = ventas.reduce((s, v) => s + v.total, 0);
  const localCosto = ventas.reduce((s, v) => s + v.cost_total, 0);
  return {
    entradas,
    gastos,
    compras,
    saldo,
    totalEntradas: sum(entradas),
    totalGastos: sum(gastos),
    totalCompras: sum(compras),
    /** Pagos a proveedores hechos con la inversión inicial (no se restan). */
    inversion,
    saldoTotal: sum(saldo),
    local: {
      count: ventas.length,
      total: localTotal,
      costo: localCosto,
      ganancia: localTotal - localCosto,
      sinCosto: ventas.filter(ventaSinCosto).length,
      anuladas: data.ventas.length - ventas.length,
    },
    web: { count: data.web.length, total: data.web.reduce((s, o) => s + o.total, 0) },
    porDia: [...dias.values()].sort((a, b) => b.dia.localeCompare(a.dia)),
  };
}

/** Mensaje cuando en Supabase todavía no se corrió la migración de ventas y gastos. */
export const FALTA_MIGRACION =
  "Falta crear las tablas de ventas en local y gastos. En Supabase → SQL Editor, corré el archivo supabase/migrations/20261223000000_ventas_locales_gastos.sql.";

/** Día siguiente de una fecha YYYY-MM-DD. */
export function diaSiguiente(d: string): string {
  const [y, m, dd] = d.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, dd + 1)).toISOString().slice(0, 10);
}

/** Día de la semana y fecha para el encabezado: "Miércoles 23 de diciembre". */
export function fechaLarga(dia: string): string {
  const [y, m, d] = dia.split("-").map(Number);
  const s = new Date(Date.UTC(y, m - 1, d, 12)).toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export type StockAlerta = { productId: string; name: string; stock: number };

/** Productos publicados sin stock y con poco stock (1 o 2), sin contar los combos (su stock depende de las piezas). */
export function alertasStock(
  products: { id: string; name: string; active: boolean; variants: { id: string; name: string; stock: number; active: boolean }[] }[],
  comboIds: Set<string> = new Set(),
  poco = 2,
) {
  const sin: StockAlerta[] = [];
  const bajo: StockAlerta[] = [];
  for (const p of products) {
    if (!p.active) continue;
    for (const v of p.variants) {
      if (!v.active) continue;
      const name = p.variants.length > 1 ? `${p.name} · ${v.name}` : p.name;
      const a = { productId: p.id, name, stock: v.stock };
      if (v.stock <= 0 && !comboIds.has(v.id)) sin.push(a);
      else if (v.stock <= poco && !comboIds.has(v.id)) bajo.push(a);
    }
  }
  const byName = (a: StockAlerta, b: StockAlerta) => a.name.localeCompare(b.name, "es");
  return { sin: sin.sort(byName), bajo: bajo.sort((a, b) => a.stock - b.stock || byName(a, b)) };
}
