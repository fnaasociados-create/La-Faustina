"use client";

import { useEffect, useState } from "react";
import { cart, useCart, type CartLine } from "@/lib/cart/store";
import { refreshCartAction } from "@/app/(tienda)/actions";

export type FreshLine = CartLine & { stock: number | null; available: boolean; issue: string | null };

/** Carrito con precios y stock verificados en el servidor. */
export function useFreshCart() {
  const lines = useCart();
  const [checkedKey, setCheckedKey] = useState<string | null>(null);
  const [info, setInfo] = useState<Map<string, { stock: number; available: boolean }>>(new Map());
  const key = lines.map((l) => l.variant_id).sort().join(",");
  const loading = key !== "" && key !== checkedKey;

  useEffect(() => {
    if (!key) return;
    let cancelled = false;
    refreshCartAction(key.split(","))
      .then((fresh) => {
        if (cancelled) return;
        cart.refresh(
          fresh.map((f) => ({
            variant_id: f.variant_id,
            price: f.price,
            product_name: f.product_name,
            variant_name: f.variant_name,
            product_slug: f.product_slug,
            image_url: f.image_url,
          })),
        );
        setInfo(new Map(fresh.map((f) => [f.variant_id, { stock: f.stock, available: f.available }])));
      })
      .catch(() => undefined)
      .finally(() => !cancelled && setCheckedKey(key));
    return () => {
      cancelled = true;
    };
  }, [key]);

  const fresh: FreshLine[] = lines.map((l) => {
    const i = info.get(l.variant_id);
    const available = loading ? true : Boolean(i?.available);
    const stock = i?.stock ?? null;
    let issue: string | null = null;
    if (!loading && !available) issue = "Ya no está disponible. Quitalo para continuar.";
    else if (!loading && stock !== null && stock < l.quantity)
      issue = stock === 0 ? "Sin stock. Quitalo para continuar." : `Solo quedan ${stock} unidades.`;
    return { ...l, stock, available, issue };
  });

  const subtotal = fresh.reduce((s, l) => s + l.price * l.quantity, 0);
  const hasIssues = fresh.some((l) => l.issue);
  return { lines: fresh, subtotal, loading, hasIssues };
}
