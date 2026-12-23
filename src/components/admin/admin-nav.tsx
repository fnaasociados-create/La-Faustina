"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Boxes, Home, Settings, ShoppingBag, Truck, Wallet } from "lucide-react";

/**
 * Menú corto: 6 secciones (5 abajo en el celular). Cada sección agrupa sus páginas en pestañas
 * (ver SectionTabs), así no hay que ir saltando por un menú largo.
 */
export const SECTIONS = [
  { href: "/admin", label: "Inicio", tabs: [] as { href: string; label: string }[] },
  {
    href: "/admin/ventas-local",
    label: "Ventas",
    tabs: [
      { href: "/admin/ventas-local", label: "Venta rápida" },
      { href: "/admin/ventas", label: "Todas" },
      { href: "/admin/pedidos", label: "Pedidos web" },
      { href: "/admin/deposito", label: "Armar y despachar" },
      { href: "/admin/clientes", label: "Clientes" },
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
    href: "/admin/productos",
    label: "Productos",
    tabs: [
      { href: "/admin/productos", label: "Productos" },
      { href: "/admin/comparar", label: "Comparar proveedores" },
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
  {
    href: "/admin/configuracion",
    label: "Configuración",
    tabs: [
      { href: "/admin/configuracion", label: "Tienda" },
      { href: "/admin/categorias", label: "Categorías" },
      { href: "/admin/movimientos", label: "Movimientos de stock" },
    ],
  },
];

const under = (pathname: string, href: string) => pathname === href || pathname.startsWith(`${href}/`);

export function sectionFor(pathname: string) {
  return SECTIONS.find((s) => s.href !== "/admin" && (under(pathname, s.href) || s.tabs.some((t) => under(pathname, t.href)))) ?? (pathname === "/admin" ? SECTIONS[0] : null);
}

export function AdminNav() {
  const pathname = usePathname();
  const current = sectionFor(pathname);
  return (
    <nav className="hidden gap-1 lg:flex lg:flex-col" aria-label="Panel">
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

const ICON: Record<string, typeof Home> = {
  "/admin": Home,
  "/admin/ventas-local": ShoppingBag,
  "/admin/caja": Wallet,
  "/admin/productos": Boxes,
  "/admin/mis-compras": Truck,
  "/admin/configuracion": Settings,
};

/** Barra fija abajo en el celular: las secciones a un toque con el pulgar. */
export function MobileNav() {
  const pathname = usePathname();
  const current = sectionFor(pathname);
  const items = SECTIONS.filter((s) => s.href !== "/admin/configuracion");
  return (
    <nav
      aria-label="Panel"
      className="fixed inset-x-0 bottom-0 z-40 grid border-t border-carbon/10 bg-white pb-[env(safe-area-inset-bottom)] lg:hidden"
      style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}
    >
      {items.map((s) => {
        const active = current?.href === s.href;
        const Icon = ICON[s.href] ?? Home;
        return (
          <Link
            key={s.href}
            href={s.href}
            aria-current={active ? "page" : undefined}
            className={`flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] ${active ? "font-semibold text-cuero" : "text-carbon-500"}`}
          >
            <Icon aria-hidden="true" className="size-5" strokeWidth={active ? 2.25 : 1.75} />
            {s.label}
          </Link>
        );
      })}
    </nav>
  );
}
