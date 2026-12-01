import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getAuth } from "@/lib/data";
import { logoutAction } from "@/app/admin/actions";
import { MfaForm } from "@/components/admin/mfa-form";
import { Logo } from "@/components/ui/logo";
import { site } from "@/config/site";

export const metadata: Metadata = { title: "Verificación en dos pasos", robots: { index: false, follow: false } };

/**
 * Segundo paso del ingreso al panel. La primera vez se vincula una app de códigos
 * (Google Authenticator, Microsoft Authenticator, 1Password…); después se pide el código en cada ingreso.
 */
export default async function VerificarPage() {
  const auth = getAuth();
  const state = await auth.mfaState();
  if (state === "ok") redirect("/admin");
  if (state === "sin_sesion") redirect("/admin/login");
  const enroll = state === "activar" ? await auth.mfaEnroll() : null;

  return (
    <div className="flex min-h-screen flex-col">
      <div className="flex flex-1 items-center justify-center p-4">
        <div className="w-full max-w-sm">
          <div className="mb-8 text-center"><Logo /></div>
          <div className="rounded-lg border border-carbon/10 bg-white p-6 shadow-sm">
            {enroll ? (
              <>
                <h1 className="mb-1 font-display text-2xl font-semibold">Vinculá tu celular</h1>
                <p className="mb-5 text-sm text-carbon-500">
                  Se hace una sola vez. Instalá Google Authenticator (o Microsoft Authenticator) en tu celular, tocá “+”, escaneá este código
                  y escribí abajo los 6 números que te muestra.
                </p>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={enroll.qr} alt="Código QR para vincular la app" width={200} height={200} className="mx-auto mb-4 rounded-md border border-carbon/10 bg-white p-2" />
                <details className="mb-5 text-sm text-carbon-500">
                  <summary className="cursor-pointer">No puedo escanear</summary>
                  <p className="mt-2">En la app elegí “Ingresar clave” y pegá esta:</p>
                  <code className="mt-1 block select-all break-all rounded bg-crudo-200 p-2 text-xs text-carbon">{enroll.secret}</code>
                </details>
                <MfaForm factorId={enroll.factorId} submitLabel="Vincular y entrar" />
              </>
            ) : (
              <>
                <h1 className="mb-1 font-display text-2xl font-semibold">Código de seguridad</h1>
                <p className="mb-6 text-sm text-carbon-500">Abrí la app de códigos en tu celular y escribí los 6 números de {site.name}.</p>
                <MfaForm submitLabel="Entrar" />
              </>
            )}
          </div>
          <form action={logoutAction} className="mt-4 text-center">
            <button className="text-sm text-carbon-500 underline-offset-4 hover:underline">Salir</button>
          </form>
        </div>
      </div>
    </div>
  );
}
