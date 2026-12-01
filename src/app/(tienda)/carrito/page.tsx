import type { Metadata } from "next";
import { CartView } from "@/components/tienda/cart-view";
import { container } from "@/components/ui/styles";

export const metadata: Metadata = { title: "Carrito", robots: { index: false } };

export default function CarritoPage() {
  return (
    <div className={`${container} pt-12 sm:pt-16`}>
      <h1 className="mb-10 text-5xl sm:text-6xl">Carrito</h1>
      <CartView />
    </div>
  );
}
