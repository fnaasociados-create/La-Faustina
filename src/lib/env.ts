import "server-only";

/**
 * Selección del backend de datos.
 *
 * - "supabase": cuando están definidas NEXT_PUBLIC_SUPABASE_URL y
 *   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (ver .env.example).
 * - "demo": base local en .data/demo-db.json, solo para desarrollo
 *   (o si se fuerza con TIENDA_DEMO=1). Nunca se usa en producción por accidente.
 */
export type Backend = "supabase" | "demo";

export function supabaseConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  return url && key ? { url, key } : null;
}

export function getBackend(): Backend {
  if (supabaseConfig()) return "supabase";
  if (process.env.NODE_ENV !== "production" || process.env.TIENDA_DEMO === "1") return "demo";
  throw new Error(
    "Falta configurar Supabase (NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY). " +
      "El modo DEMO solo funciona en desarrollo o con TIENDA_DEMO=1.",
  );
}
