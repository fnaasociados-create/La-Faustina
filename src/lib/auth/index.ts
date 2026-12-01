import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getAuth } from "@/lib/data";
import type { AdminUser } from "@/lib/types";

/** Administrador de la sesión actual (memoizado por request). */
export const getCurrentAdmin = cache(async (): Promise<AdminUser | null> => {
  await connection(); // siempre por request, nunca prerenderizado
  return getAuth().getCurrentAdmin();
});

/**
 * Verificación real de acceso. Usar al comienzo de cada página del panel y
 * de cada Server Action administrativa (el proxy solo hace un chequeo optimista).
 */
export async function requireAdmin(): Promise<AdminUser> {
  const admin = await getCurrentAdmin();
  if (admin) return admin;
  // Entró con la contraseña pero le falta el código del celular.
  const state = await getAuth().mfaState();
  redirect(state === "verificar" || state === "activar" ? "/admin/verificar" : "/admin/login");
}
