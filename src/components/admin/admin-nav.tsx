"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/**
 * Menú corto: 6 secciones. Cada sección agrupa sus páginas en pestañas
 * (ver SectionTabs), así no hay que ir saltando por un menú largo.
 */
export const SECTIONS = [
  { href: "/admin", label: "Inicio", tabs: [] as { href: string; label: string }[] },
  {
    href: "/admin/ventas-local",
    label: "Ventas",
    tabs: [
      { href: "/admin/ventas-local", label: "Venta rápida" },
      { href: "/admin/pedidos", label: "Pedidos web" },
      { href: "/admin/deposito", label: "Armar y despachar" },
    ],
  },
  {
    href: "/admin/caja",
    label: "Caja",
    tabs: [
      { href: "/admin/caja", label: "Resumen" },
      { href: "/admin/gastos", label: "Gastos" },
    ],
  },
  {
    href: "/admin/vitrina",
    label: "Productos",
    tabs: [
      { href: "/admin/vitrina", label: "Vitrina" },
      { href: "/admin/productos", label: "Lista y edición" },
      { href: "/admin/comparar", label: "Comparar precios" },
      { href: "/admin/movimientos", label: "Movimientos de stock" },
      { href: "/admin/categorias", label: "Categorías" },
    ],
  },
  {
    href: "/admin/mis-compras",
    label: "Compras",
    tabs: [
      { href: "/admin/mis-compras", label: "Pedidos a proveedores" },
      { href: "/admin/proveedores", label: "Proveedores" },
    ],
  },
  { href: "/admin/configuracion", label: "Configuración", tabs: [] },
];

const under = (pathname: string, href: string) => pathname === href || pathname.startsWith(`${href}/`);

export function sectionFor(pathname: string) {
  return SECTIONS.find((s) => s.href !== "/admin" && (under(pathname, s.href) || s.tabs.some((t) => under(pathname, t.href)))) ?? (pathname === "/admin" ? SECTIONS[0] : null);
}

export function AdminNav() {
  const pathname = usePathname();
  const current = sectionFor(pathname);
  return (
    <nav className="flex gap-1 overflow-x-auto lg:flex-col" aria-label="Panel">
      {SECTIONS.map((s) => {
        const active = current?.href === s.href;
        return (
          <Link
            key={s.href}
            href={s.href}
            className={`shrink-0 rounded-md px-3 py-2 text-sm transition ${active ? "bg-crudo text-carbon font-semibold" : "text-crudo/80 hover:bg-crudo/10 hover:text-crudo"}`}
          >
            {s.label}
          </Link>
        );
      })}
    </nav>
  );
}

/** Pestañas de la sección actual, arriba de cada página. */
export function SectionTabs() {
  const pathname = usePathname();
  const current = sectionFor(pathname);
  if (!current || current.tabs.length < 2) return null;
  const activeTab = [...current.tabs].sort((a, b) => b.href.length - a.href.length).find((t) => under(pathname, t.href));
  return (
    <nav aria-label={current.label} className="-mx-1 mb-6 flex gap-1 overflow-x-auto border-b border-carbon/10">
      {current.tabs.map((t) => {
        const active = activeTab?.href === t.href;
        return (
          <Link
            key={t.href}
            href={t.href}
            className={`shrink-0 border-b-2 px-3 pb-2 pt-1 text-sm transition ${active ? "border-cuero font-semibold text-carbon" : "border-transparent text-carbon-500 hover:text-carbon"}`}
          >
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
