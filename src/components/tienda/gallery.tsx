"use client";

import { useRef, useState } from "react";
import type { ProductImage as Img } from "@/lib/types";
import { ProductImage } from "./product-image";

/** Galería: deslizable con el dedo en celular, miniaturas en computadora. */
export function Gallery({ images, name }: { images: Img[]; name: string }) {
  const [active, setActive] = useState(0);
  const track = useRef<HTMLDivElement>(null);

  if (!images.length) {
    return (
      <div className="relative aspect-square overflow-hidden bg-negro">
        <ProductImage image={null} name={name} />
      </div>
    );
  }

  const goTo = (i: number) => {
    setActive(i);
    const el = track.current;
    if (el) el.scrollTo({ left: el.clientWidth * i, behavior: "smooth" });
  };

  return (
    <div>
      <div
        ref={track}
        onScroll={(e) => {
          const el = e.currentTarget;
          const i = Math.round(el.scrollLeft / el.clientWidth);
          if (i !== active) setActive(i);
        }}
        className="no-scrollbar flex snap-x snap-mandatory overflow-x-auto bg-negro"
        aria-roledescription="carrusel"
        aria-label={`Fotos de ${name}`}
      >
        {images.map((img, i) => (
          <div key={img.id} className="relative aspect-square w-full shrink-0 snap-center" aria-label={`Foto ${i + 1} de ${images.length}`} role="group">
            <ProductImage image={img} name={name} sizes="(min-width: 1024px) 55vw, 100vw" priority={i === 0} />
          </div>
        ))}
      </div>
      {images.length > 1 && (
        <>
          <div className="mt-4 flex justify-center gap-2 lg:hidden" aria-hidden>
            {images.map((img, i) => (
              <span key={img.id} className={`h-1.5 rounded-full transition-all duration-300 ${i === active ? "w-5 bg-crudo-100" : "w-1.5 bg-white/25"}`} />
            ))}
          </div>
          <div className="mt-4 hidden grid-cols-6 gap-3 lg:grid">
            {images.map((img, i) => (
              <button
                key={img.id}
                type="button"
                onClick={() => goTo(i)}
                aria-label={`Ver foto ${i + 1}`}
                aria-current={i === active}
                className={`relative aspect-square overflow-hidden rounded-[2px] bg-white/[0.07] transition ${i === active ? "ring-2 ring-crudo-100 ring-offset-2 ring-offset-negro" : "opacity-70 hover:opacity-100"}`}
              >
                <ProductImage image={img} name={name} sizes="90px" />
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
