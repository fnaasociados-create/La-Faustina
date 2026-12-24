import Link from "next/link";
import type { ProductCard as Card } from "@/lib/types";
import { formatPrice } from "@/lib/format";
import { ProductImage } from "./product-image";

/** Precio a la derecha del nombre, en letra normal. */
function PrecioDestacado({ value, compareAt, from, dark }: { value: number | null; compareAt: number | null; from: boolean; dark: boolean }) {
  const tenue = dark ? "text-crudo-100/55" : "text-carbon-500";
  if (value === null) return <span className={`text-sm ${tenue}`}>Sin precio</span>;
  const numero = (cents: number) => formatPrice(cents).replace(/^\$\s?/, "");
  return (
    <span className="flex shrink-0 flex-col items-start leading-none sm:items-end">
      <span className={`whitespace-nowrap text-[16px] font-medium tabular-nums ${dark ? "text-crudo-100" : "text-carbon"}`}>
        {from && <span className={`mr-1.5 text-[12px] font-normal ${tenue}`}>desde</span>}
        $ {numero(value)}
      </span>
      {compareAt && compareAt > value ? (
        <s className={`mt-1 whitespace-nowrap text-[12px] tabular-nums ${tenue}`}>$ {numero(compareAt)}</s>
      ) : null}
    </span>
  );
}

/** Tarjeta de producto: foto, y debajo solo el nombre y el precio en la misma línea. `dark`: textos claros para fondo oscuro. */
export function ProductCard({ product, priority = false, headingLevel = 3, dark = false }: { product: Card; priority?: boolean; headingLevel?: 2 | 3; dark?: boolean }) {
  const Heading = headingLevel === 2 ? "h2" : "h3";
  const range = product.min_price !== null && product.max_price !== null && product.max_price > product.min_price;
  return (
    <Link href={`/producto/${product.slug}`} className="group block">
      <div className="relative aspect-[4/5] overflow-hidden bg-negro">
        <div className="absolute inset-0 transition-transform duration-700 ease-[var(--ease-apple)] group-hover:scale-[1.03]">
          <ProductImage image={product.image} name={product.name} priority={priority} />
        </div>
      </div>
      <div className="flex flex-col gap-1.5 px-1 pt-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4 sm:pt-4">
        <Heading className={`font-display text-[15px] font-medium leading-snug sm:text-[17px] ${dark ? "text-crudo-100/90 group-hover:text-crudo-100" : "text-carbon group-hover:text-cuero"}`}>
          {product.name}
        </Heading>
        {product.in_stock ? (
          <PrecioDestacado value={product.min_price} compareAt={range ? null : product.compare_at_price} from={range} dark={dark} />
        ) : (
          // Sin stock: no se muestra el precio, solo el aviso.
          <span className={`shrink-0 whitespace-nowrap text-[15px] font-medium ${dark ? "text-crudo-100/70" : "text-carbon-500"}`}>Sin stock</span>
        )}
      </div>
    </Link>
  );
}

export function ProductGrid({ products, columns = 4, headingLevel = 3, dark = false }: { products: Card[]; columns?: 3 | 4; headingLevel?: 2 | 3; dark?: boolean }) {
  return (
    <div className={`grid grid-cols-2 gap-x-3 gap-y-8 sm:gap-x-6 sm:gap-y-12 ${columns === 3 ? "lg:grid-cols-3" : "lg:grid-cols-4"}`}>
      {products.map((p, i) => (
        <div key={p.id} className="reveal">
          <ProductCard product={p} priority={i < 2} headingLevel={headingLevel} dark={dark} />
        </div>
      ))}
    </div>
  );
}
