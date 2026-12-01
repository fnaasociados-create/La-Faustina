import "server-only";
import { headers } from "next/headers";

/**
 * Límite de intentos en memoria (ventana deslizante por clave).
 * Primera barrera contra fuerza bruta y abuso de formularios. En producción
 * se complementa con los límites propios de Supabase Auth y con el tope de
 * pedidos impagos por cliente en la base de datos.
 */
const buckets = new Map<string, number[]>();

export function hit(key: string, limit: number, windowMs: number): { ok: boolean; retryInSec: number } {
  const now = Date.now();
  const list = (buckets.get(key) ?? []).filter((t) => now - t < windowMs);
  if (list.length >= limit) {
    buckets.set(key, list);
    return { ok: false, retryInSec: Math.ceil((windowMs - (now - list[0])) / 1000) };
  }
  list.push(now);
  buckets.set(key, list);
  if (buckets.size > 5000) {
    for (const [k, v] of buckets) if (!v.some((t) => now - t < windowMs)) buckets.delete(k);
  }
  return { ok: true, retryInSec: 0 };
}

export function reset(key: string) {
  buckets.delete(key);
}

export async function clientIp(): Promise<string> {
  const h = await headers();
  return (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "local").trim().slice(0, 64);
}
