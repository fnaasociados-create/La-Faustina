import type { Metadata } from "next";
import { getStore } from "@/lib/data";
import { Catalog, parseSort } from "@/components/tienda/catalog";

export const metadata: Metadata = { title: "Catálogo" };

export default async function ProductosPage({ searchParams }: PageProps<"/productos">) {
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.slice(0, 80) : "";
  const categoria = typeof sp.categoria === "string" ? sp.categoria : undefined;
  const sort = parseSort(sp.orden);
  const store = await getStore();
  const [categories, products] = await Promise.all([
    store.listCategories(),
    store.listProducts({ q, categorySlug: categoria, sort }),
  ]);
  const cat = categories.find((c) => c.slug === categoria);
  return (
    <Catalog
      title={q ? "Resultados de búsqueda" : cat ? cat.name : "Catálogo"}
      intro={q ? undefined : "Todos nuestros productos criollos, camperos y de talabartería."}
      products={products}
      categories={categories}
      activeCategory={cat?.slug}
      q={q}
      sort={sort}
      basePath="/productos"
    />
  );
}
