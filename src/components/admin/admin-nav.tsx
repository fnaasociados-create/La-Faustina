"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const items = [
  ["/admin", "Resumen"],
  ["/admin/pedidos", "Pedidos"],
  ["/admin/deposito", "Depósito"],
  ["/admin/productos", "Productos"],
  ["/admin/vitrina", "Vitrina (ganancia)"],
  ["/admin/stock", "Stock y precios"],
  ["/admin/proveedores", "Proveedores"],
  ["/admin/comparar", "Comparar precios"],
  ["/admin/compras", "Compras"],
  ["/admin/movimientos", "Movimientos de stock"],
  ["/admin/categorias", "Categorías"],
  ["/admin/configuracion", "Configuración"],
] as const;

export function AdminNav() {
  const pathname = usePathname();
  return (
    <nav className="flex gap-1 overflow-x-auto lg:flex-col" aria-label="Panel">
      {items.map(([href, text]) => {
        const active = href === "/admin" ? pathname === href : pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            className={`shrink-0 rounded-md px-3 py-2 text-sm transition ${active ? "bg-crudo text-carbon font-semibold" : "text-crudo/80 hover:bg-crudo/10 hover:text-crudo"}`}
          >
            {text}
          </Link>
        );
      })}
    </nav>
  );
}
