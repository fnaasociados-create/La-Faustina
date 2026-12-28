"use client";

import { useEffect } from "react";
import { cart } from "@/lib/cart/store";
import { clearDraft } from "@/lib/checkout-draft";

/** Vacía el carrito y el borrador del formulario una vez que el pedido quedó registrado. */
export function ClearCart() {
  useEffect(() => {
    cart.clear();
    clearDraft();
  }, []);
  return null;
}
