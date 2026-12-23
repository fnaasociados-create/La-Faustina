import Link from "next/link";
import { Search } from "lucide-react";
import type { Category, ProductCard, ProductSort } from "@/lib/types";
import { container } from "@/components/ui/styles";
import { ProductGrid } from "./product-card";
import { SortSelect } from "./sort-select";

export const SORTS: [ProductSort, string][] = [
  ["relevancia", "Relevancia"],
  ["precio-asc", "Menor precio"],
  ["precio-desc", "Mayor precio"],
  ["nuevos", "Más nuevos"],
];

export function parseSort(v: string | string[] | undefined): ProductSort {
  return SORTS.some(([s]) => s === v) ? (v as ProductSort) : "relevancia";
}

/** Listado con filtros. Funciona también sin JavaScript (formularios GET). */
export function Catalog({
  title,
  products,
  categories,
  activeCategory,
  q,
  sort,
  basePath,
}: {
  title: string;
  intro?: string;
  products: ProductCard[];
  categories: Category[];
  activeCategory?: string;
  q?: string;
  sort: ProductSort;
  basePath: string;
}) {
  const chip = (active: boolean) =>
    `rotulo inline-flex min-h-9 shrink-0 items-center px-3 transition text-crudo-100 ${active ? "underline decoration-crudo-100 decoration-1 underline-offset-[6px]" : "hover:opacity-80"}`;

  return (
    <div className={`${container} pt-12 sm:pt-16`}>
      <header>
        <h1 className="text-[22px] font-semibold">{title}</h1>
      </header>

      <div className="sticky top-16 z-30 -mx-5 mt-8 bg-negro px-5 py-3 sm:-mx-8 sm:px-8">
        <div className="flex flex-col gap-3 md:flex-row md:items-center">
          <nav aria-label="Filtrar por categoría" className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5 md:mx-0 md:min-w-0 md:flex-1 md:flex-wrap md:gap-y-1 md:overflow-visible md:px-0">
            <Link href="/productos" className={chip(!activeCategory)} aria-current={!activeCategory ? "page" : undefined}>Todo</Link>
            {categories.map((c) => (
              <Link key={c.id} href={`/categoria/${c.slug}`} className={chip(activeCategory === c.slug)} aria-current={activeCategory === c.slug ? "page" : undefined}>
                {c.name}
              </Link>
            ))}
          </nav>
          <div className="flex items-center gap-2 md:ml-auto">
            <form action="/productos" role="search" className="relative flex-1 md:w-56 md:flex-none">
              <label htmlFor="q-catalog" className="sr-only">Buscar en el catálogo</label>
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-crudo-100/60" strokeWidth={1.75} aria-hidden />
              <input
                id="q-catalog"
                name="q"
                type="search"
                defaultValue={q}
                placeholder="Buscar"
                className="h-9 w-full bg-negro pl-9 pr-3 text-sm placeholder:text-crudo-100/45 focus:outline-none"
              />
              {activeCategory && basePath === "/productos" && <input type="hidden" name="categoria" value={activeCategory} />}
            </form>
            <SortSelect value={sort} options={SORTS} q={q} categoria={basePath === "/productos" ? activeCategory : undefined} basePath={basePath} />
          </div>
        </div>
      </div>

      <p className="mb-6 mt-6 text-sm text-crudo-100/60" aria-live="polite">
        {products.length} {products.length === 1 ? "producto" : "productos"}
        {q ? <> para «<span className="text-crudo-100">{q}</span>»</> : null}
      </p>

      {products.length ? (
        <ProductGrid products={products} headingLevel={2} dark />
      ) : (
        <div className="px-6 py-20 text-center">
          <p className="text-2xl font-semibold">No encontramos productos</p>
          <p className="mt-2 text-crudo-100/60">Probá con otras palabras o mirá todo el catálogo.</p>
          <Link href="/productos" className="mt-6 inline-block font-medium text-crudo-100/55 hover:underline">Ver todo el catálogo</Link>
        </div>
      )}
    </div>
  );
}
