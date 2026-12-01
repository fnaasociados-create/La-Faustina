"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { ChevronDown, House, Menu } from "lucide-react";
import type { Category } from "@/lib/types";
import { Sheet } from "@/components/ui/sheet";

export function MobileMenu({ categories }: { categories: Category[] }) {
  const [open, setOpen] = useState(false);
  const [catalogoAbierto, setCatalogoAbierto] = useState(false);
  const close = useCallback(() => {
    setOpen(false);
    setCatalogoAbierto(false);
  }, []);
  const subLinks = [{ href: "/productos", name: "Ver todo" }, ...categories.map((c) => ({ href: `/categoria/${c.slug}`, name: c.name }))];

  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="-ml-2 flex h-10 w-10 items-center justify-center rounded-full text-crudo-100/85 hover:bg-white/10"
        aria-label="Abrir menú"
        aria-expanded={open}
      >
        <Menu className="flota h-5 w-5" strokeWidth={1.75} aria-hidden />
      </button>
      <Sheet open={open} onClose={close} label="Menú" side="left">
        <nav className="flex-1 overflow-y-auto px-6 pb-8 pt-16" aria-label="Menú principal">
          <Link href="/" onClick={close} className="mb-4 inline-flex items-center gap-2.5 py-2 text-[15px] text-crudo-100/80 hover:text-crudo-100">
            <House className="h-[18px] w-[18px]" strokeWidth={1.5} aria-hidden />
            Inicio
          </Link>
          {/* "Catálogo" se despliega recién al tocarlo */}
          <button
            type="button"
            onClick={() => setCatalogoAbierto((v) => !v)}
            aria-expanded={catalogoAbierto}
            aria-controls="menu-catalogo"
            className="flex w-full items-center justify-between py-2.5 text-left text-[26px] font-semibold tracking-tight text-crudo-100"
          >
            Catálogo
            <ChevronDown className={`h-5 w-5 text-crudo-100/60 transition-transform duration-300 ${catalogoAbierto ? "rotate-180" : ""}`} strokeWidth={1.5} aria-hidden />
          </button>
          {catalogoAbierto && (
            <ul id="menu-catalogo" className="mb-2 space-y-0.5 pl-1">
              {subLinks.map((l, i) => (
                <li key={l.href} className="animate-fade-up" style={{ animationDelay: `${i * 30}ms` }}>
                  <Link href={l.href} onClick={close} className="block py-2 text-[18px] text-crudo-100/75 hover:text-crudo-100">
                    {l.name}
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <ul className="mt-12 space-y-3 text-[15px] text-crudo-100/80">
            <li><Link href="/carrito" onClick={close}>Carrito</Link></li>
            <li><Link href="/como-comprar" onClick={close}>Cómo comprar</Link></li>
            <li><Link href="/legales/arrepentimiento" onClick={close}>Botón de arrepentimiento</Link></li>
          </ul>
        </nav>
      </Sheet>
    </div>
  );
}
