"use client";

import { useRouter } from "next/navigation";
import { ChevronDown } from "lucide-react";
import type { ProductSort } from "@/lib/types";

/** Selector de orden: navega al cambiar. Sin JavaScript, el formulario envía igual. */
export function SortSelect({
  value,
  options,
  q,
  categoria,
  basePath,
}: {
  value: ProductSort;
  options: [ProductSort, string][];
  q?: string;
  categoria?: string;
  basePath: string;
}) {
  const router = useRouter();
  return (
    <form action={basePath} className="relative">
      {q && <input type="hidden" name="q" value={q} />}
      {categoria && <input type="hidden" name="categoria" value={categoria} />}
      <label htmlFor="orden" className="sr-only">Ordenar por</label>
      <select
        id="orden"
        name="orden"
        defaultValue={value}
        onChange={(e) => {
          const params = new URLSearchParams();
          if (q) params.set("q", q);
          if (categoria) params.set("categoria", categoria);
          if (e.target.value !== "relevancia") params.set("orden", e.target.value);
          const qs = params.toString();
          router.push(qs ? `${basePath}?${qs}` : basePath, { scroll: false });
        }}
        className="h-9 appearance-none bg-negro pl-4 pr-9 text-sm text-crudo-100/80 focus:outline-none"
      >
        {options.map(([v, l]) => (
          <option key={v} value={v}>{l}</option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-crudo-100/60" aria-hidden />
      <noscript>
        <button className="ml-2 text-sm text-crudo-100/55">Aplicar</button>
      </noscript>
    </form>
  );
}
