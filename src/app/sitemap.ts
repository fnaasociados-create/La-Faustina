import type { MetadataRoute } from "next";
import { getStore } from "@/lib/data";
import { site } from "@/config/site";

/** Mapa del sitio para Google: inicio, catálogo, categorías con productos y cada producto publicado. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = site.url;
  const store = await getStore();
  const [categories, products] = await Promise.all([store.listCategories(), store.listProducts({ limit: 1000 })]);
  return [
    { url: `${base}/`, changeFrequency: "weekly", priority: 1 },
    { url: `${base}/productos`, changeFrequency: "daily", priority: 0.9 },
    ...categories.map((c) => ({ url: `${base}/categoria/${c.slug}`, changeFrequency: "weekly" as const, priority: 0.7 })),
    ...products.filter((p) => !p.is_demo).map((p) => ({ url: `${base}/producto/${p.slug}`, changeFrequency: "weekly" as const, priority: 0.8 })),
    { url: `${base}/como-comprar`, changeFrequency: "monthly", priority: 0.4 },
  ];
}
