import type { Category } from "@/lib/types";
import { Logo } from "@/components/ui/logo";
import { container } from "@/components/ui/styles";
import { CartButton } from "./cart-button";
import { MobileMenu } from "./mobile-menu";
import { SearchButton } from "./search-button";

/** Encabezado: menú desplegable a la izquierda, logo al centro, búsqueda y carrito a la derecha. */
export function Header({ categories }: { categories: Category[] }) {
  return (
    <header className="encabezado sticky top-0 z-40 text-crudo-100">
      <div className={`${container} relative flex h-16 items-center gap-2`}>
        <MobileMenu categories={categories} />
        <Logo light titulo className="flota absolute left-1/2 -translate-x-1/2" />
        <div className="ml-auto flex items-center">
          <SearchButton />
          <CartButton />
        </div>
      </div>
    </header>
  );
}
