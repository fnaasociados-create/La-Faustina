import { formatPrice } from "@/lib/format";

/**
 * Aviso de envío gratis en el carrito: cuánto falta para llegar, o que ya lo tiene.
 * `min` es el monto de Configuración en centavos (null si no hay envío gratis).
 * Vale solo para envío por correo; el retiro en Brandsen no tiene costo.
 */
export function EnvioGratisAviso({ min, subtotal, className = "" }: { min: number | null; subtotal: number; className?: string }) {
  if (min === null || subtotal <= 0) return null;
  const falta = min - subtotal;
  return (
    <p className={`text-[13px] ${falta <= 0 ? "text-crudo-100" : "text-crudo-100/70"} ${className}`}>
      {falta <= 0
        ? "Tu compra tiene envío gratis."
        : <>Te faltan <span className="tabular-nums">{formatPrice(falta)}</span> para el envío gratis.</>}
    </p>
  );
}
