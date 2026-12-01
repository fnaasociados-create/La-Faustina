import Image from "next/image";
import type { ProductImage as Img } from "@/lib/types";

/**
 * Imagen de producto. Sin foto, muestra un fondo crudo con un texto discreto
 * (no se usan imágenes inventadas).
 */
export function ProductImage({
  image,
  name,
  sizes = "(min-width: 1024px) 25vw, 50vw",
  priority = false,
  className = "",
}: {
  image: Pick<Img, "url" | "alt"> | null;
  name: string;
  sizes?: string;
  priority?: boolean;
  className?: string;
}) {
  if (image) {
    return (
      <Image
        src={image.url}
        alt={image.alt || name}
        fill
        sizes={sizes}
        priority={priority}
        unoptimized
        className={`object-cover ${className}`}
      />
    );
  }
  return (
    <div className="@container absolute inset-0 flex items-end justify-center bg-negro pb-5">
      <span className="hidden text-xs text-crudo-100/40 @[9rem]:inline">Foto próximamente</span>
    </div>
  );
}
