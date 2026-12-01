import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";

/**
 * Puerta de entrada de cada request:
 *
 * 1. SEPARACIÓN TIENDA / PANEL. Si ADMIN_HOST está definido (ej. gestion.lafaustina.com.ar),
 *    el panel SOLO responde en ese dominio y la tienda pública devuelve 404 en /admin.
 *    En el dominio del panel no se sirve la tienda. Sin ADMIN_HOST (desarrollo local)
 *    todo funciona en el mismo dominio.
 * 2. Chequeo OPTIMISTA de sesión del panel (la verificación real es requireAdmin + RLS).
 * 3. Cabeceras de seguridad, incluida una CSP con nonce distinto en cada request.
 */
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const host = (request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? "").toLowerCase();
  const adminHost = process.env.ADMIN_HOST?.toLowerCase();
  const isAdminPath = pathname === "/admin" || pathname.startsWith("/admin/");
  const onAdminHost = Boolean(adminHost) && host === adminHost;
  // Redirecciones siempre dentro del MISMO dominio que pidió el usuario.
  const proto = request.headers.get("x-forwarded-proto") ?? request.nextUrl.protocol.replace(":", "");
  const sameHost = (path: string) => new URL(path, host ? `${proto}://${host}` : request.url);

  if (adminHost) {
    if (isAdminPath && !onAdminHost) return notFound();
    if (onAdminHost && !isAdminPath && !pathname.startsWith("/api/demo-uploads/")) {
      return NextResponse.redirect(sameHost("/admin"));
    }
  }
  // Las páginas de muestra de marca solo existen en desarrollo o en el dominio del panel.
  if (pathname.startsWith("/muestras") && process.env.NODE_ENV === "production" && !onAdminHost) return notFound();

  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const csp = contentSecurityPolicy(nonce);
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);

  let response = NextResponse.next({ request: { headers: requestHeaders } });

  if (isAdminPath && pathname !== "/admin/login") {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    const toLogin = () => withSecurity(NextResponse.redirect(sameHost("/admin/login")), csp, true);

    if (!url || !key) {
      if (!request.cookies.has("tc_demo_session")) return toLogin();
    } else {
      const supabase = createServerClient(url, key, {
        cookies: {
          getAll: () => request.cookies.getAll(),
          setAll: (toSet) => {
            for (const { name, value } of toSet) request.cookies.set(name, value);
            response = NextResponse.next({ request: { headers: requestHeaders } });
            for (const { name, value, options } of toSet) response.cookies.set(name, value, options);
          },
        },
      });
      const { data } = await supabase.auth.getClaims();
      if (!data?.claims?.sub) return toLogin();
    }
  }

  return withSecurity(response, csp, isAdminPath);
}

function contentSecurityPolicy(nonce: string) {
  const isDev = process.env.NODE_ENV === "development";
  let supabaseOrigin = "";
  try {
    supabaseOrigin = process.env.NEXT_PUBLIC_SUPABASE_URL ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).origin : "";
  } catch {
    supabaseOrigin = "";
  }
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ""}`,
    // Estilos: archivos propios + atributos style de React (sin scripts: riesgo bajo).
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' blob: data: ${supabaseOrigin}`.trim(),
    "font-src 'self'",
    `connect-src 'self' ${supabaseOrigin}${isDev ? " ws:" : ""}`.trim(),
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(isDev ? [] : ["upgrade-insecure-requests"]),
  ].join("; ");
}

function withSecurity(response: NextResponse, csp: string, isAdmin: boolean) {
  const h = response.headers;
  h.set("Content-Security-Policy", csp);
  h.set("X-Content-Type-Options", "nosniff");
  h.set("X-Frame-Options", "DENY");
  h.set("Referrer-Policy", "strict-origin-when-cross-origin");
  h.set("Permissions-Policy", "camera=(self), microphone=(), geolocation=(), payment=()");
  h.set("Cross-Origin-Opener-Policy", "same-origin");
  if (process.env.NODE_ENV === "production") h.set("Strict-Transport-Security", "max-age=63072000; includeSubDomains; preload");
  if (isAdmin) {
    h.set("X-Robots-Tag", "noindex, nofollow");
    h.set("Cache-Control", "no-store");
  }
  return response;
}

function notFound() {
  return new NextResponse("No encontrado", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8", "X-Robots-Tag": "noindex" } });
}

export const config = {
  matcher: [
    {
      source: "/((?!_next/static|_next/image|favicon.ico|icon.svg).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
