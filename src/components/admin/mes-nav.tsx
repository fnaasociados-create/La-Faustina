import Link from "next/link";
import type { Mes } from "@/lib/caja";

/** Cambiar de mes: ← Noviembre de 2026 · Diciembre de 2026 · Enero →. */
export function MesNav({ mes, base }: { mes: Mes; base: string }) {
  return (
    <div className="flex items-center gap-3 text-sm">
      <Link href={`${base}?mes=${mes.prev}`} className="text-cuero hover:underline" aria-label="Mes anterior">←</Link>
      <span className="font-semibold">{mes.label}</span>
      <Link href={`${base}?mes=${mes.next}`} className="text-cuero hover:underline" aria-label="Mes siguiente">→</Link>
    </div>
  );
}

/** Aviso cuando falta correr la migración en Supabase. */
export function FaltaMigracion({ message }: { message: string }) {
  return <div className="rounded-lg border border-suela/40 bg-suela/10 p-4 text-sm">{message}</div>;
}
