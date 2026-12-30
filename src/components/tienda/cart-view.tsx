"use client";

import Link from "next/link";
import { Minus, Plus } from "lucide-react";
import { cart } from "@/lib/cart/store";
import { formatPrice } from "@/lib/format";
import { btn } from "@/components/ui/styles";
import { ProductImage } from "./product-image";
import { useFreshCart } from "./use-fresh-cart";
import { MAX_QTY_PER_LINE } from "@/lib/limits";
import { EnvioGratisAviso } from "./envio-gratis";

export function CartView({ freeShippingMin = null }: { freeShippingMin?: number | null }) {
  const { lines, subtotal, loading, hasIssues } = useFreshCart();

  if (!lines.length) {
    return (
      <div className="rounded-[3px] bg-white/[0.05] px-6 py-20 text-center">
        <p className="text-2xl font-semibold">Tu carrito está vacío</p>
        <p className="mt-2 text-crudo-100/60">Recorré el catálogo y sumá lo que te guste.</p>
        <Link href="/productos" className={`${btn.claro} mt-8`}>Ver catálogo</Link>
      </div>
    );
  }

  return (
    <div className="grid gap-12 lg:grid-cols-[1fr_360px]">
      <ul className="divide-y divide-crudo-100/[0.08] border-y border-crudo-100/[0.08]">
        {lines.map((l) => {
          const max = Math.min(MAX_QTY_PER_LINE, l.stock ?? MAX_QTY_PER_LINE);
          return (
            <li key={l.variant_id} className="flex gap-5 py-6">
              <Link href={`/producto/${l.product_slug}`} className="relative h-32 w-28 shrink-0 overflow-hidden rounded-[3px] bg-white/[0.07] sm:h-36 sm:w-32">
                <ProductImage image={l.image_url ? { url: l.image_url, alt: l.product_name } : null} name={l.product_name} sizes="128px" />
              </Link>
              <div className="flex min-w-0 flex-1 flex-col">
                <div className="flex justify-between gap-4">
                  <div className="min-w-0">
                    <Link href={`/producto/${l.product_slug}`} className="text-lg font-medium leading-snug hover:text-crudo-100">{l.product_name}</Link>
                    <p className="text-[15px] text-crudo-100/60">{l.variant_name}</p>
                  </div>
                  <p className="shrink-0 text-lg tabular-nums">{formatPrice(l.price * l.quantity)}</p>
                </div>
                {l.issue && <p className="mt-2 text-sm text-punzo">{l.issue}</p>}
                <div className="mt-auto flex items-center justify-between gap-3 pt-4">
                  <div className="flex items-center rounded-[2px] border border-crudo-100/15 bg-white/[0.04]">
                    <button type="button" className="flex h-9 w-9 items-center justify-center rounded-full" onClick={() => cart.setQuantity(l.variant_id, l.quantity - 1)} aria-label={`Restar uno de ${l.product_name}`}>
                      <Minus className="h-3.5 w-3.5" aria-hidden />
                    </button>
                    <span className="w-6 text-center text-sm tabular-nums">{l.quantity}</span>
                    <button type="button" className="flex h-9 w-9 items-center justify-center rounded-full disabled:opacity-30" onClick={() => cart.setQuantity(l.variant_id, l.quantity + 1)} disabled={l.quantity >= max} aria-label={`Sumar uno de ${l.product_name}`}>
                      <Plus className="h-3.5 w-3.5" aria-hidden />
                    </button>
                  </div>
                  <button type="button" onClick={() => cart.remove(l.variant_id)} className="text-sm text-crudo-100/55 hover:underline">
                    Quitar
                  </button>
                </div>
              </div>
            </li>
          );
        })}
      </ul>

      <aside className="h-fit lg:sticky lg:top-24">
        <dl className="space-y-3 text-[15px]">
          <div className="flex justify-between"><dt className="text-crudo-100/60">Subtotal</dt><dd className="tabular-nums">{formatPrice(subtotal)}</dd></div>
          <div className="flex justify-between"><dt className="text-crudo-100/60">Envío</dt><dd>Se define en el checkout</dd></div>
          <EnvioGratisAviso min={freeShippingMin} subtotal={subtotal} />
          <div className="flex justify-between border-t border-crudo-100/[0.08] pt-4 text-xl font-semibold"><dt>Total</dt><dd className="tabular-nums">{formatPrice(subtotal)}</dd></div>
        </dl>
        {hasIssues && <p className="mt-4 rounded-[3px] bg-punzo/[0.07] p-4 text-sm text-punzo">Corregí los productos marcados para continuar.</p>}
        <Link
          href="/checkout"
          aria-disabled={hasIssues || loading}
          className={`${btn.claro} mt-6 w-full ${hasIssues || loading ? "pointer-events-none opacity-40" : ""}`}
        >
          {loading ? "Verificando stock…" : "Finalizar compra"}
        </Link>
        <Link href="/productos" className="mt-4 block text-center text-sm text-crudo-100/55 hover:underline">Seguir comprando</Link>
      </aside>
    </div>
  );
}
