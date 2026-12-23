import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { getBackend } from "@/lib/data";
import { logoutAction } from "@/app/admin/actions";
import { AdminNav, MobileNav, SectionTabs } from "@/components/admin/admin-nav";
import { site } from "@/config/site";

export const metadata: Metadata = { title: { default: "Panel", template: `%s · Panel ${site.name}` }, robots: { index: false, follow: false } };

export default async function PanelLayout({ children }: LayoutProps<"/admin">) {
  const admin = await requireAdmin();
  const demo = getBackend() === "demo";
  return (
    <div className="flex min-h-screen flex-col bg-crudo-100 lg:flex-row">
      <aside className="hidden flex-col gap-4 bg-cuero p-4 text-crudo lg:flex lg:sticky lg:top-0 lg:h-screen lg:w-60 lg:shrink-0">
        <div className="flex items-center justify-between lg:block">
          <Link href="/admin" className="font-display text-xl font-semibold">{site.name}</Link>
          <p className="text-xs uppercase tracking-[0.2em] text-crudo/60 lg:mt-1">Panel de gestión</p>
        </div>
        <AdminNav />
        <div className="mt-auto hidden space-y-3 border-t border-crudo/10 pt-4 text-sm lg:block">
          <p className="text-crudo/70">
            Sesión: <span className="block font-medium text-crudo">{admin.display_name}</span>
            <span className="block text-xs text-crudo/60">{admin.email}</span>
          </p>
          <div className="flex gap-3">
            <a href={process.env.SITE_URL?.trim() || "/"} target="_blank" rel="noopener" className="text-crudo/80 underline-offset-4 hover:underline">Ver tienda ↗</a>
            <form action={logoutAction}>
              <button className="text-crudo/80 underline-offset-4 hover:underline">Salir</button>
            </form>
          </div>
        </div>
      </aside>
      <div className="min-w-0 flex-1">
        {demo && (
          <div className="bg-suela/20 px-4 py-2 text-center text-xs text-cuero-800">
            <strong>Modo DEMO local:</strong> los datos se guardan en <code>.data/demo-db.json</code>. Configurá Supabase para operar en serio.
          </div>
        )}
        <div className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-carbon/10 bg-cuero px-4 py-2.5 text-sm text-crudo lg:hidden">
          <Link href="/admin" className="font-display text-lg font-semibold">{site.name}</Link>
          <span className="flex items-center gap-4">
            <Link href="/admin/configuracion" className="text-crudo/80">Configuración</Link>
            <form action={logoutAction}><button className="text-crudo/80">Salir</button></form>
          </span>
        </div>
        <div className="mx-auto max-w-6xl p-4 pb-24 sm:p-8 lg:pb-8">
          <SectionTabs />
          {children}
        </div>
      </div>
      <MobileNav />
    </div>
  );
}
