"use client";

import { useSyncExternalStore } from "react";
import { MAX_LINES, MAX_QTY_PER_LINE } from "@/lib/limits";

/**
 * Carrito en el navegador (localStorage). Guarda una "foto" de nombre y precio
 * solo para mostrar; el precio real y el stock se recalculan en el servidor
 * en la página del carrito y al confirmar el pedido.
 */
export type CartLine = {
  variant_id: string;
  quantity: number;
  product_name: string;
  variant_name: string;
  product_slug: string;
  price: number;
  image_url: string | null;
};

const KEY = "tc-cart-v1";
const EMPTY: CartLine[] = [];
let cache: CartLine[] | null = null;
const listeners = new Set<() => void>();

function read(): CartLine[] {
  if (cache) return cache;
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    cache = Array.isArray(parsed)
      ? parsed.filter((l) => l && typeof l.variant_id === "string" && Number.isInteger(l.quantity) && l.quantity > 0)
      : [];
  } catch {
    cache = [];
  }
  return cache!;
}

function write(lines: CartLine[]) {
  cache = lines;
  try {
    localStorage.setItem(KEY, JSON.stringify(lines));
  } catch {
    // almacenamiento no disponible (modo privado): el carrito vive en memoria
  }
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) {
      cache = null;
      listener();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export const cart = {
  add(line: Omit<CartLine, "quantity">, quantity: number, maxStock: number) {
    const lines = read();
    const existing = lines.find((l) => l.variant_id === line.variant_id);
    const limit = Math.min(MAX_QTY_PER_LINE, maxStock);
    if (existing) {
      write(
        lines.map((l) =>
          l.variant_id === line.variant_id ? { ...l, ...line, quantity: Math.min(limit, l.quantity + quantity) } : l,
        ),
      );
    } else if (lines.length < MAX_LINES) {
      write([...lines, { ...line, quantity: Math.min(limit, quantity) }]);
    }
  },
  setQuantity(variantId: string, quantity: number) {
    const q = Math.max(0, Math.min(MAX_QTY_PER_LINE, Math.floor(quantity)));
    write(q === 0 ? read().filter((l) => l.variant_id !== variantId) : read().map((l) => (l.variant_id === variantId ? { ...l, quantity: q } : l)));
  },
  /** Actualiza nombre/precio/imagen con datos frescos del servidor. */
  refresh(updates: (Partial<CartLine> & { variant_id: string })[]) {
    const byId = new Map(updates.map((u) => [u.variant_id, u]));
    write(read().map((l) => (byId.has(l.variant_id) ? { ...l, ...byId.get(l.variant_id) } : l)));
  },
  remove(variantId: string) {
    write(read().filter((l) => l.variant_id !== variantId));
  },
  clear() {
    write([]);
  },
};

export function useCart(): CartLine[] {
  return useSyncExternalStore(subscribe, read, () => EMPTY);
}

export function useCartCount(): number {
  return useCart().reduce((n, l) => n + l.quantity, 0);
}

// ---------- mini-carrito lateral ----------

let drawerOpen = false;
const drawerListeners = new Set<() => void>();
const setDrawer = (v: boolean) => {
  drawerOpen = v;
  drawerListeners.forEach((l) => l());
};

export const cartDrawer = {
  open: () => setDrawer(true),
  close: () => setDrawer(false),
};

export function useCartDrawerOpen(): boolean {
  return useSyncExternalStore(
    (l) => {
      drawerListeners.add(l);
      return () => drawerListeners.delete(l);
    },
    () => drawerOpen,
    () => false,
  );
}
