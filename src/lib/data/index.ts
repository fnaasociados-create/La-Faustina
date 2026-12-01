import "server-only";
import path from "node:path";
import { connection } from "next/server";
import { getBackend } from "@/lib/env";
import type { AdminRepository, AuthProvider, StoreRepository } from "@/lib/data/types";
import { createDemoRepos } from "@/lib/data/demo/repo";
import { demoAuth } from "@/lib/auth/demo";
import { createSupabaseRepos, supabaseAuth } from "@/lib/data/supabase/repo";

let demo: ReturnType<typeof createDemoRepos> | null = null;
function demoRepos() {
  demo ??= createDemoRepos({
    dir: path.join(process.cwd(), ".data"),
    getActorEmail: async () => (await demoAuth.getCurrentAdmin())?.email ?? null,
  });
  return demo;
}

/**
 * Repositorio público. Llama a connection() para que las páginas se rendericen
 * en cada request (stock y precios siempre actualizados).
 */
export async function getStore(): Promise<StoreRepository> {
  await connection();
  return getBackend() === "supabase" ? (await createSupabaseRepos()).store : demoRepos().store;
}

/** Repositorio del panel. Usar SOLO después de requireAdmin(). */
export async function getAdminRepo(): Promise<AdminRepository> {
  await connection();
  return getBackend() === "supabase" ? (await createSupabaseRepos()).admin : demoRepos().admin;
}

export function getAuth(): AuthProvider {
  return getBackend() === "supabase" ? supabaseAuth : demoAuth;
}

export { getBackend };
