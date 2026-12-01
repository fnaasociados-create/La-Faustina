"use client";

import { ShoppingBag } from "lucide-react";
import { cartDrawer, useCartCount } from "@/lib/cart/store";

export function CartButton() {
  const count = useCartCount();
  return (
    <button
      type="button"
      onClick={cartDrawer.open}
      className="relative flex h-10 w-10 items-center justify-center rounded-full text-crudo-100/85 transition hover:bg-white/10 hover:text-crudo-100"
      aria-label={`Carrito, ${count} ${count === 1 ? "producto" : "productos"}`}
    >
      <ShoppingBag className="flota h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden />
      {count > 0 && (
        <span className="absolute right-0.5 top-0.5 flex h-[18px] min-w-[18px] animate-fade-in items-center justify-center rounded-full bg-crudo-100 px-1 text-[10px] font-semibold text-cuero-900 tabular-nums">
          {count}
        </span>
      )}
    </button>
  );
}
