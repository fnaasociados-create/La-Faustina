"use client";

import { useCallback, useState } from "react";
import { Search } from "lucide-react";
import { Sheet } from "@/components/ui/sheet";
import { container } from "@/components/ui/styles";

const SUGERENCIAS = ["Mates", "Materas", "Yerberas", "Cuchillos", "Cuero"];

export function SearchButton() {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex h-10 w-10 items-center justify-center rounded-full text-crudo-100/85 transition hover:bg-white/10 hover:text-crudo-100"
        aria-label="Buscar"
      >
        <Search className="flota h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden />
      </button>
      <Sheet open={open} onClose={close} label="Buscar" side="top">
        <div className={`${container} py-10 pr-14`}>
          <form action="/productos" role="search" onSubmit={close}>
            <label htmlFor="q-global" className="sr-only">Buscar productos</label>
            <div className="flex items-center gap-3 border-b border-crudo-100/15 pb-3">
              <Search className="h-6 w-6 shrink-0 text-crudo-100/60" strokeWidth={1.75} aria-hidden />
              <input
                id="q-global"
                name="q"
                type="search"
                data-autofocus
                placeholder="Buscar en la tienda"
                className="w-full bg-transparent text-2xl font-medium tracking-tight placeholder:text-crudo-100/40 focus:outline-none sm:text-3xl"
              />
            </div>
          </form>
          <p className="mt-6 text-xs text-crudo-100/60">Sugerencias</p>
          <ul className="mt-2 flex flex-wrap gap-2">
            {SUGERENCIAS.map((s) => (
              <li key={s}>
                <a href={`/productos?q=${encodeURIComponent(s)}`} className="inline-flex rounded-[2px] bg-white/[0.07] px-4 py-2 text-sm text-crudo-100/80 transition hover:bg-white/15">
                  {s}
                </a>
              </li>
            ))}
          </ul>
        </div>
      </Sheet>
    </>
  );
}
