import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import type { AdminUser } from "@/lib/types";
import type { AuthProvider } from "@/lib/data/types";

/**
 * Login del modo DEMO: tres socios de prueba con una contraseña definida en
 * .env.local (DEMO_ADMIN_PASSWORD). La sesión es una cookie firmada con
 * DEMO_SESSION_SECRET. Con Supabase configurado esto no se usa.
 */
export const DEMO_ADMINS: AdminUser[] = [
  { id: "demo-socio-1", email: "socio1@demo.local", display_name: "Socio 1 (demo)" },
  { id: "demo-socio-2", email: "socio2@demo.local", display_name: "Socio 2 (demo)" },
  { id: "demo-socio-3", email: "socio3@demo.local", display_name: "Socio 3 (demo)" },
];

const COOKIE = "tc_demo_session";
const MAX_AGE = 60 * 60 * 12;

function secret() {
  const s = process.env.DEMO_SESSION_SECRET;
  return s && s.length >= 16 ? s : null;
}

function sign(payload: string, key: string) {
  return createHmac("sha256", key).update(payload).digest("base64url");
}

function safeEqual(a: string, b: string) {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}

export const demoAuth: AuthProvider = {
  async getCurrentAdmin() {
    const key = secret();
    const raw = (await cookies()).get(COOKIE)?.value;
    if (!key || !raw) return null;
    const [email, exp, sig] = raw.split("|");
    if (!email || !exp || !sig || !safeEqual(sig, sign(`${email}|${exp}`, key))) return null;
    if (Number(exp) < Date.now() / 1000) return null;
    return DEMO_ADMINS.find((a) => a.email === email) ?? null;
  },

  async signIn(email, password) {
    const key = secret();
    const expected = process.env.DEMO_ADMIN_PASSWORD;
    if (!key || !expected) {
      return { ok: false, error: "Modo DEMO sin configurar: faltan DEMO_ADMIN_PASSWORD y DEMO_SESSION_SECRET en .env.local." };
    }
    const admin = DEMO_ADMINS.find((a) => a.email === email.trim().toLowerCase());
    if (!admin || !safeEqual(password, expected)) return { ok: false, error: "Email o contraseña incorrectos." };
    const exp = Math.floor(Date.now() / 1000) + MAX_AGE;
    const payload = `${admin.email}|${exp}`;
    (await cookies()).set(COOKIE, `${payload}|${sign(payload, key)}`, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: MAX_AGE,
    });
    return { ok: true };
  },

  async signOut() {
    (await cookies()).delete(COOKIE);
  },

  // El modo DEMO (solo en tu compu) no tiene segundo paso: con Supabase es obligatorio.
  async mfaState() {
    return (await demoAuth.getCurrentAdmin()) ? "ok" : "sin_sesion";
  },
  async mfaEnroll() {
    throw new Error("La verificación en dos pasos solo existe con Supabase.");
  },
  async mfaVerify() {
    return { ok: false, error: "La verificación en dos pasos solo existe con Supabase." };
  },
};

export const DEMO_SESSION_COOKIE = COOKIE;
