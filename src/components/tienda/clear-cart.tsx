"use client";

import { useEffect } from "react";
import { cart } from "@/lib/cart/store";

/** Vacía el carrito una vez que el pedido quedó registrado. */
export function ClearCart() {
  useEffect(() => {
    cart.clear();
  }, []);
  return null;
}
