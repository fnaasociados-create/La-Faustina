import { normalizeSearch } from "@/lib/format";
import { diaAR } from "@/lib/caja";
import type { ClientesData, VentaChannel } from "@/lib/types";

/** Últimos 10 dígitos del teléfono (sin 54, 9, 0 ni 15 locales), o "" si no alcanza. */
export function telefonoClave(phone: string): string {
  let d = phone.replace(/\D/g, "");
  if (d.startsWith("54")) d = d.slice(2);
  if (d.startsWith("9")) d = d.slice(1);
  if (d.startsWith("0")) d = d.slice(1);
  const m = /^(\d{2,4})15(\d{6,8})$/.exec(d);
  if (m && (m[1] + m[2]).length === 10) d = m[1] + m[2];
  return d.length >= 8 ? d.slice(-10) : "";
}

export type Compra = {
  id: string;
  tipo: "web" | "local";
  numero: number;
  dia: string;
  total: number;
  canal: VentaChannel | "web";
};

export type Cliente = {
  key: string;
  name: string;
  phone: string;
  email: string;
  compras: Compra[];
  total: number;
  ultima: string;
  canales: (VentaChannel | "web")[];
};

/**
 * Junta en una ficha por cliente lo que compró por la web y en persona.
 * Se agrupa por teléfono; si la venta no tiene teléfono, por nombre.
 * No cuenta pedidos cancelados ni ventas anuladas, ni ventas sin nombre ni teléfono.
 */
export function agruparClientes(data: ClientesData): Cliente[] {
  const byKey = new Map<string, Cliente>();
  const nameToKey = new Map<string, string>();

  const add = (c: { name: string; phone: string; email: string; compra: Compra }) => {
    const tel = telefonoClave(c.phone);
    const nombre = normalizeSearch(c.name);
    const key = tel ? `tel:${tel}` : nameToKey.get(nombre) ?? (nombre ? `nombre:${nombre}` : "");
    if (!key) return;
    const x = byKey.get(key) ?? { key, name: c.name.trim(), phone: c.phone.trim(), email: c.email.trim(), compras: [], total: 0, ultima: "", canales: [] };
    if (!x.phone && c.phone) x.phone = c.phone.trim();
    if (!x.email && c.email) x.email = c.email.trim();
    if (!x.name && c.name) x.name = c.name.trim();
    x.compras.push(c.compra);
    x.total += c.compra.total;
    if (c.compra.dia > x.ultima) x.ultima = c.compra.dia;
    if (!x.canales.includes(c.compra.canal)) x.canales.push(c.compra.canal);
    byKey.set(key, x);
    if (nombre && !nameToKey.has(nombre)) nameToKey.set(nombre, key);
  };

  // Primero las que tienen teléfono, así una venta sin teléfono se suma al cliente que ya tiene ese nombre.
  const orders = data.orders.filter((o) => o.status !== "cancelado");
  const ventas = data.ventas.filter((v) => v.status === "registrada");
  const items = [
    ...orders.map((o) => ({
      name: o.customer_name, phone: o.customer_phone, email: o.customer_email,
      compra: { id: o.id, tipo: "web" as const, numero: o.number, dia: diaAR(o.created_at), total: o.total, canal: "web" as const },
    })),
    ...ventas.map((v) => ({
      name: v.customer, phone: v.customer_phone, email: "",
      compra: { id: v.id, tipo: "local" as const, numero: v.number, dia: v.sold_on, total: v.total, canal: v.channel },
    })),
  ].sort((a, b) => Number(Boolean(telefonoClave(b.phone))) - Number(Boolean(telefonoClave(a.phone))));
  for (const i of items) add(i);

  for (const c of byKey.values()) c.compras.sort((a, b) => b.dia.localeCompare(a.dia) || b.numero - a.numero);
  return [...byKey.values()].sort((a, b) => b.ultima.localeCompare(a.ultima) || b.total - a.total);
}

export function buscarClientes(list: Cliente[], q: string): Cliente[] {
  const t = normalizeSearch(q);
  const digits = q.replace(/\D/g, "");
  if (!t && !digits) return list;
  return list.filter((c) => normalizeSearch(`${c.name} ${c.email}`).includes(t) || (digits.length >= 3 && c.phone.replace(/\D/g, "").includes(digits)));
}
