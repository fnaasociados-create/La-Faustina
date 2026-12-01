import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentAdmin } from "@/lib/auth";
import { getAuth, getBackend } from "@/lib/data";
import { LoginForm } from "@/components/admin/login-form";
import { Logo } from "@/components/ui/logo";

export const metadata: Metadata = { title: "Ingresar al panel", robots: { index: false, follow: false } };

export default async function LoginPage() {
  if (await getCurrentAdmin()) redirect("/admin");
  const mfa = await getAuth().mfaState();
  if (mfa === "verificar" || mfa === "activar") redirect("/admin/verificar");
  const demo = getBackend() === "demo";
  return (
    <div className="flex min-h-screen flex-col">
      <div className="flex flex-1 items-center justify-center p-4">
        <div className="w-full max-w-sm">
          <div className="mb-8 text-center"><Logo /></div>
          <div className="rounded-lg border border-carbon/10 bg-white p-6 shadow-sm">
            <h1 className="mb-1 font-display font-semibold text-2xl">Panel de gestión</h1>
            <p className="mb-6 text-sm text-carbon-500">Acceso exclusivo para los socios.</p>
            <LoginForm />
          </div>
          {demo && (
            <p className="mt-4 rounded-md bg-suela/15 p-3 text-xs text-cuero-800">
              <strong>Modo DEMO:</strong> usuarios socio1@demo.local, socio2@demo.local y socio3@demo.local. La contraseña está en
              <code> DEMO_ADMIN_PASSWORD</code> del archivo <code>.env.local</code>.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
