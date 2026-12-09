import Link from "next/link";
import { site } from "@/config/site";
import { Sello } from "@/components/marca/sellos";

/** Marca de La Faustina: arco con la F y la L de pie largo. Se cambia acá. */
export const MARCA_ID = "lf" as const;

/** Imagotipo: sello de hacienda + nombre. */
export function Logo({ className = "", light = false, size = "md", titulo = false }: { className?: string; light?: boolean; size?: "md" | "lg"; /** Solo el título de arriba lleva la tipografía Cinzel. */ titulo?: boolean }) {
  return (
    <Link href="/" className={`inline-flex items-center gap-2.5 ${light ? "text-crudo-100" : "text-carbon"} ${className}`} aria-label={`${site.name}, inicio`}>
      <span className={light ? "text-crudo-100" : "text-cuero-800"}>
        <Sello id={MARCA_ID} size={size === "lg" ? 52 : 34} stroke={11} />
      </span>
      <span className={`${titulo ? "font-marca tracking-[0.02em]" : "font-display tracking-[-0.01em]"} font-semibold leading-none ${size === "lg" ? "text-[30px]" : "text-[22px]"}`}>{site.name}</span>
    </Link>
  );
}
