import "server-only";

/**
 * Clave que el servidor de la tienda le presenta a la base para crear pedidos y
 * marcar pagos de Mercado Pago (ver supabase/migrations/20261130000000_pagos_envios.sql).
 * Es una cadena aleatoria de 32 caracteres o más que solo conoce el servidor.
 */
export function serverKey(): string {
  const k = process.env.SERVER_DB_KEY ?? "";
  if (k.length < 24) throw new Error("Falta SERVER_DB_KEY (mínimo 24 caracteres) en las variables de entorno del servidor.");
  return k;
}
