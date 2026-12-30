"use client";

import Link from "next/link";
import { Minus, Plus } from "lucide-react";
import { cart, cartDrawer, useCart, useCartDrawerOpen } from "@/lib/cart/store";
import { formatPrice } from "@/lib/format";
import { Sheet } from "@/components/ui/sheet";
import { btn } from "@/components/ui/styles";
import { MAX_QTY_PER_LINE } from "@/lib/limits";
import { ProductImage } from "./product-image";
import { EnvioGratisAviso } from "./envio-gratis";

/** Mini-carrito lateral. Los precios definitivos se verifican en /carrito y en el checkout. */
export function CartDrawer({ freeShippingMin = null }: { freeShippingMin?: number | null }) {
  const open = useCartDrawerOpen();
  const lines = useCart();
  const subtotal = lines.reduce((s, l) => s + l.price * l.quantity, 0);

  return (
    <Sheet open={open} onClose={cartDrawer.close} label="Carrito">
      <div className="px-6 pb-4 pt-6">
        <h2 className="text-3xl">Carrito</h2>
      </div>
      {lines.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
          <p className="text-crudo-100/60">Tu carrito está vacío.</p>
          <Link href="/productos" onClick={cartDrawer.close} className={btn.contorno}>Ver catálogo</Link>
        </div>
      ) : (
        <>
          <ul className="flex-1 divide-y divide-crudo-100/[0.08] overflow-y-auto px-6">
            {lines.map((l) => (
              <li key={l.variant_id} className="flex gap-4 py-4">
                <div className="relative h-20 w-16 shrink-0 overflow-hidden rounded-[2px]">
                  <ProductImage image={l.image_url ? { url: l.image_url, alt: l.product_name } : null} name={l.product_name} sizes="64px" />
                </div>
                <div className="flex min-w-0 flex-1 flex-col">
                  <p className="text-[15px] font-medium leading-snug">{l.product_name}</p>
                  <p className="text-[13px] text-crudo-100/60">{l.variant_name}</p>
                  <div className="mt-auto flex items-center justify-between pt-2">
                    <div className="flex items-center gap-1">
                      <button type="button" onClick={() => cart.setQuantity(l.variant_id, l.quantity - 1)} className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-white/10" aria-label={`Restar uno de ${l.product_name}`}>
                        <Minus className="h-3.5 w-3.5" aria-hidden />
                      </button>
                      <span className="w-6 text-center text-sm tabular-nums">{l.quantity}</span>
                      <button type="button" onClick={() => cart.setQuantity(l.variant_id, l.quantity + 1)} disabled={l.quantity >= MAX_QTY_PER_LINE} className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-white/10 disabled:opacity-30" aria-label={`Sumar uno de ${l.product_name}`}>
                        <Plus className="h-3.5 w-3.5" aria-hidden />
                      </button>
                    </div>
                    <span className="text-[15px] tabular-nums">{formatPrice(l.price * l.quantity)}</span>
                  </div>
                </div>
              </li>
            ))}
          </ul>
          <div className="space-y-3 border-t border-crudo-100/[0.08] px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-5">
            <div className="flex justify-between text-[15px]">
              <span>Subtotal</span>
              <span className="font-semibold tabular-nums">{formatPrice(subtotal)}</span>
            </div>
            <EnvioGratisAviso min={freeShippingMin} subtotal={subtotal} />
            <p className="text-xs text-crudo-100/60">El envío se define en el checkout. El stock se verifica al confirmar.</p>
            <Link href="/checkout" onClick={cartDrawer.close} className={`${btn.claro} w-full`}>Finalizar compra</Link>
            <Link href="/carrito" onClick={cartDrawer.close} className={`${btn.contorno} w-full`}>Ver carrito</Link>
          </div>
        </>
      )}
    </Sheet>
  );
}
