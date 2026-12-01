import Image from "next/image";
import Link from "next/link";
import { container } from "@/components/ui/styles";
import { VerArticulos } from "@/components/tienda/ver-articulos";
import { SelloCircular } from "@/components/marca/sellos";
import { MARCA_ID } from "@/components/ui/logo";

/**
 * Inicio: una sola pantalla, sin desplazamiento. Solo la foto de campo con el título.
 * Para recorrer la tienda se usa el menú del encabezado.
 * (La clase `solo-portada` oculta el pie y el scroll en esta página: ver globals.css.)
 */
export default function Home() {
  return (
    <div className="solo-portada relative isolate h-[calc(100svh-4rem)] min-h-[480px] overflow-hidden bg-cuero-900">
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
  );
}
