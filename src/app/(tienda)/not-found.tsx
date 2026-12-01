import Link from "next/link";
import { btn } from "@/components/ui/styles";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-xl px-5 py-32 text-center">
      <p className="text-[15px] text-crudo-100/60">Error 404</p>
      <h1 className="mt-3 text-5xl sm:text-6xl">No encontramos esta página</h1>
      <p className="mt-4 text-lg text-crudo-100/60">Puede que el producto ya no esté disponible o que el enlace sea incorrecto.</p>
      <Link href="/productos" className={`${btn.claro} mt-10`}>Ver catálogo</Link>
    </div>
  );
}
