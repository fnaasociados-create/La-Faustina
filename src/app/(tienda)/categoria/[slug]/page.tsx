import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getStore } from "@/lib/data";
import { Catalog, parseSort } from "@/components/tienda/catalog";

export async function generateMetadata({ params }: PageProps<"/categoria/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const cat = await (await getStore()).getCategoryBySlug(slug);
  return { title: cat?.name ?? "Categoría", description: cat?.description };
}

export default async function CategoriaPage({ params, searchParams }: PageProps<"/categoria/[slug]">) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const store = await getStore();
  const [categories, category] = await Promise.all([store.listCategories(), store.getCategoryBySlug(slug)]);
  if (!category) notFound();
  const sort = parseSort(sp.orden);
  const products = await store.listProducts({ categorySlug: slug, sort });
  return (
    <Catalog
      title={category.name}
      intro={category.description}
      products={products}
      categories={categories}
      activeCategory={slug}
      sort={sort}
      basePath={`/categoria/${slug}`}
    />
  );
}
