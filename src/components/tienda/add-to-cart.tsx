"use client";

import { useState } from "react";
import { Minus, Plus } from "lucide-react";
import type { Variant } from "@/lib/types";
import { cart, cartDrawer } from "@/lib/cart/store";
import { formatPrice } from "@/lib/format";
import { Price } from "@/components/ui/price";
import { btn } from "@/components/ui/styles";
import { MAX_QTY_PER_LINE } from "@/lib/limits";

type Props = {
  product: { name: string; slug: string; image_url: string | null };
  variants: Variant[];
};

export function AddToCart({ product, variants }: Props) {
  const firstAvailable = variants.find((v) => v.stock > 0) ?? variants[0];
  const [variantId, setVariantId] = useState(firstAvailable?.id);
  const [qty, setQty] = useState(1);
  const variant = variants.find((v) => v.id === variantId);

  if (!variant) return <p className="text-crudo-100/60">Este producto no tiene variantes disponibles.</p>;

  const max = Math.min(variant.stock, MAX_QTY_PER_LINE);
  const outOfStock = variant.stock <= 0;

  function add() {
    if (!variant || outOfStock) return;
    cart.add(
      {
        variant_id: variant.id,
        product_name: product.name,
        variant_name: variant.name,
        product_slug: product.slug,
        price: variant.price,
        image_url: product.image_url,
      },
      qty,
      variant.stock,
    );
    cartDrawer.open();
  }

  const stockText = variant.stock === 1 ? "Última unidad" : variant.stock <= 3 ? `Últimas ${variant.stock} unidades` : "En stock";

  return (
    <div>
      {/* Sin stock: no se muestra el precio, solo el aviso. */}
      {outOfStock ? (
        <p className="text-2xl font-medium">Sin stock</p>
      ) : (
        <Price value={variant.price} compareAt={variant.compare_at_price} className="text-2xl font-medium" />
      )}

      {variants.length > 1 && (
        <fieldset className="mt-8">
          <legend className="mb-3 text-[15px] font-medium">
            Elegí una opción
          </legend>
          <div className="flex flex-wrap gap-2">
            {variants.map((v) => {
              const selected = v.id === variantId;
              return (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => {
                    setVariantId(v.id);
                    setQty(1);
                  }}
                  aria-pressed={selected}
                  className={`min-h-11 px-3 text-[15px] text-crudo-100 transition duration-200 ${
                    selected ? "underline decoration-1 underline-offset-[6px]" : "hover:opacity-80"
                  } ${v.stock <= 0 ? "opacity-50 line-through" : ""}`}
                >
                  {v.name}
                </button>
              );
            })}
          </div>
        </fieldset>
      )}

      {!outOfStock && (
        <p className={`mt-6 text-sm text-crudo-100/70`} aria-live="polite">
          {stockText}
        </p>
      )}

      {!outOfStock && (
        <div className="mt-4 flex items-stretch gap-3">
          <div className="flex items-center">
            <button type="button" className="flex h-11 w-11 items-center justify-center rounded-full disabled:opacity-30" onClick={() => setQty((q) => Math.max(1, q - 1))} disabled={qty <= 1} aria-label="Restar uno">
              <Minus className="h-4 w-4" aria-hidden />
            </button>
            <span className="w-6 text-center tabular-nums" aria-live="polite" aria-label={`Cantidad ${qty}`}>{qty}</span>
            <button type="button" className="flex h-11 w-11 items-center justify-center rounded-full disabled:opacity-30" onClick={() => setQty((q) => Math.min(max, q + 1))} disabled={qty >= max} aria-label="Sumar uno">
              <Plus className="h-4 w-4" aria-hidden />
            </button>
          </div>
          <button type="button" onClick={add} className={`${btn.dark} flex-1 !bg-negro text-crudo-100 underline-offset-[6px] hover:underline`}>
            Agregar al carrito
          </button>
        </div>
      )}

      {/* Barra de compra fija en celular */}
      <div className="fixed inset-x-0 bottom-0 z-30 bg-negro/95 px-5 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur-xl lg:hidden">
        <div className="flex items-center gap-4">
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] text-crudo-100/60">{variants.length > 1 ? variant.name : product.name}</p>
            <p className="font-semibold tabular-nums">{outOfStock ? "Sin stock" : formatPrice(variant.price)}</p>
          </div>
          {!outOfStock && (
            <button type="button" onClick={add} className={`${btn.dark} !bg-negro text-crudo-100 underline-offset-[6px] hover:underline`}>
              Agregar
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
