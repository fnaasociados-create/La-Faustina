import Image from "next/image";
import Link from "next/link";
import { container } from "@/components/ui/styles";
import { VerArticulos } from "@/components/tienda/ver-articulos";
import { SelloCircular } from "@/components/marca/sellos";
import { MARCA_ID } from "@/components/ui/logo";
import { getStore } from "@/lib/data";
import { ProductGrid } from "@/components/tienda/product-card";

/**
 * Inicio: la foto de campo con el título ocupa la primera pantalla, igual que antes.
 * Debajo, una franja con hasta 4 productos destacados: se eligen en el panel con
 * "Destacado en el inicio". Si no hay ninguno marcado, se muestran los primeros del catálogo.
 * (Si no hay productos publicados, queda solo la portada: la clase `solo-portada` oculta el pie y el scroll, ver globals.css.)
 */
export default async function Home() {
  const store = await getStore();
  let destacados = await store.listProducts({ featured: true, limit: 4 });
  if (destacados.length === 0) destacados = await store.listProducts({ limit: 4 });
  return (
    <>
    <div className={`${destacados.length === 0 ? "solo-portada " : ""}relative isolate h-[calc(100svh-4rem)] min-h-[480px] overflow-hidden bg-cuero-900`}>
      <div aria-hidden className="absolute inset-0 -z-20">
        <Image
          src="/portada-caballos.jpg"
          alt=""
          width={1920}
          height={1255}
          priority
          unoptimized
          className="h-full w-full object-cover object-[center_40%]"
        />
        <div className="absolute inset-0 bg-black/35 lg:bg-transparent lg:bg-linear-to-r lg:from-black/55 lg:via-black/20 lg:via-45% lg:to-black/0" />
      </div>

      <section className={`${container} flex h-full items-center`}>
        <div className="max-w-xl animate-fade-up">
          <p className="rotulo text-carbon">Talabartería, mates y cuchillos</p>
          <h1 className="mt-6 font-display text-[52px] leading-[0.95] text-crudo-100 [text-shadow:0_2px_24px_rgba(0,0,0,0.35)] sm:text-[84px]">
            Tradición criolla,
            <br />
            <span className="font-medium text-crudo-100">desde Brandsen.</span>
          </h1>
          <p className="mt-6 text-[17px] leading-relaxed text-crudo-100/90">Brandsen, Buenos Aires.</p>
        </div>
      </section>

      {/* Sello de la marca sobre la foto, arriba a la derecha (solo trazo, sin fondo) */}
      <span aria-hidden className="absolute right-5 top-6 w-24 text-crudo-100/80 [&>svg]:h-auto [&>svg]:w-full drop-shadow-[0_2px_10px_rgba(0,0,0,0.45)] sm:right-8 sm:top-10 sm:w-36 lg:w-44">
        <SelloCircular id={MARCA_ID} uid="portada" size={176} />
      </span>

      <VerArticulos />

      {/* El botón de arrepentimiento tiene que quedar accesible desde el inicio. */}
      <Link
        href="/legales/arrepentimiento"
        className="absolute bottom-4 right-5 text-[12px] text-crudo-100/70 underline underline-offset-4 hover:text-crudo-100 sm:right-8"
      >
        Botón de arrepentimiento
      </Link>
    </div>

    {destacados.length > 0 && (
      <section aria-labelledby="titulo-destacados" className={`${container} pb-8 pt-16 sm:pt-20`}>
        <div className="mb-8 flex items-baseline justify-between gap-4">
          <h2 id="titulo-destacados" className="text-[22px] font-semibold">Destacados</h2>
          <Link href="/productos" className="text-[13px] text-crudo-100/70 underline underline-offset-4 hover:text-crudo-100">
            Ver todo el catálogo
          </Link>
        </div>
        <ProductGrid products={destacados} dark />
      </section>
    )}
    </>
  );
}
