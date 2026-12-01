import type {
  Category,
  Product,
  ProductCard,
  ProductImage,
  ProductSort,
  Variant,
} from "@/lib/types";
import { normalizeSearch, searchTerms } from "@/lib/format";

export function buildCard(
  product: Product,
  category: Category | null,
  variants: Variant[],
  images: ProductImage[],
): ProductCard {
  const active = variants.filter((v) => v.active);
  const prices = active.map((v) => v.price);
  const cheapest = [...active].sort((a, b) => a.price - b.price)[0];
  const firstImage = [...images].sort((a, b) => a.sort_order - b.sort_order)[0] ?? null;
  return {
    id: product.id,
    slug: product.slug,
    name: product.name,
    is_demo: product.is_demo,
    featured: product.featured,
    category_name: category?.name ?? null,
    image: firstImage,
    min_price: prices.length ? Math.min(...prices) : null,
    max_price: prices.length ? Math.max(...prices) : null,
    compare_at_price: cheapest?.compare_at_price ?? null,
    in_stock: active.some((v) => v.stock > 0),
  };
}

/** Texto indexado para la búsqueda (equivalente a la columna search_text en SQL). */
export function productSearchText(product: Pick<Product, "name" | "description">, categoryName?: string | null) {
  return normalizeSearch(`${product.name} ${product.description} ${categoryName ?? ""}`);
}

export function matchesSearch(text: string, q: string): boolean {
  const terms = searchTerms(q);
  return terms.every((t) => text.includes(t));
}

export function sortCards(cards: ProductCard[], sort: ProductSort = "relevancia", createdAt?: Map<string, string>) {
  const sorted = [...cards];
  const price = (c: ProductCard) => c.min_price ?? Number.MAX_SAFE_INTEGER;
  switch (sort) {
    case "precio-asc":
      sorted.sort((a, b) => price(a) - price(b));
      break;
    case "precio-desc":
      sorted.sort((a, b) => (b.min_price ?? -1) - (a.min_price ?? -1));
      break;
    case "nuevos":
      if (createdAt) sorted.sort((a, b) => (createdAt.get(b.id) ?? "").localeCompare(createdAt.get(a.id) ?? ""));
      break;
    default:
      // Primero lo que hay en stock, luego destacados, luego alfabético.
      sorted.sort(
        (a, b) =>
          Number(b.in_stock) - Number(a.in_stock) ||
          Number(b.featured) - Number(a.featured) ||
          a.name.localeCompare(b.name, "es"),
      );
  }
  return sorted;
}
