import type { Order } from "@/lib/types";

export type NextStep = "pagar-transferencia" | "pagar-mp" | "armar" | "despachar" | "entregar" | "listo" | "cancelado";

/** Qué falta hacer con un pedido, en una palabra. */
export function nextStep(o: Pick<Order, "status" | "payment_status" | "payment_method" | "packed_at">): NextStep {
  if (o.status === "cancelado") return "cancelado";
  if (o.status === "entregado") return "listo";
  if (o.status === "enviado") return "entregar";
  if (o.payment_status !== "pagado") return o.payment_method === "transferencia" ? "pagar-transferencia" : "pagar-mp";
  if (!o.packed_at) return "armar";
  return "despachar";
}

export const STEP_LABEL: Record<NextStep, string> = {
  "pagar-transferencia": "Verificar transferencia",
  "pagar-mp": "Esperando pago MP",
  armar: "Armar",
  despachar: "Despachar",
  entregar: "En camino",
  listo: "Entregado",
  cancelado: "Cancelado",
};

export const STEP_TONE: Record<NextStep, string> = {
  "pagar-transferencia": "bg-alazan/15 text-cuero",
  "pagar-mp": "bg-crudo-200 text-carbon-700",
  armar: "bg-cuero text-crudo",
  despachar: "bg-cuero text-crudo",
  entregar: "bg-campo/15 text-campo",
  listo: "bg-campo/15 text-campo",
  cancelado: "bg-carbon/10 text-carbon-500",
};

/** Vistas rápidas de la lista de pedidos. */
export const VIEWS = [
  { id: "", label: "Todos" },
  { id: "pago", label: "Verificar pago", steps: ["pagar-transferencia"] },
  { id: "armar", label: "Para armar", steps: ["armar"] },
  { id: "despachar", label: "Para despachar", steps: ["despachar"] },
  { id: "camino", label: "En camino", steps: ["entregar"] },
  { id: "cerrados", label: "Entregados y cancelados", steps: ["listo", "cancelado"] },
] as { id: string; label: string; steps?: NextStep[] }[];

const horaFmt = new Intl.DateTimeFormat("es-AR", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "America/Argentina/Buenos_Aires" });

/**
 * Plazo de pago de un pedido impago: se cancela solo HORAS_PARA_PAGAR horas
 * después de creado (el sistema revisa cada 15 minutos). Null si ya no corre.
 */
export function plazoDePago(
  o: Pick<Order, "status" | "payment_status" | "created_at">,
  horas: number,
  now = Date.now(),
): { vence: string; minutos: number; texto: string; urgente: boolean } | null {
  if (o.status !== "nuevo" || o.payment_status !== "pendiente") return null;
  const venceMs = new Date(o.created_at).getTime() + horas * 3_600_000;
  const minutos = Math.max(0, Math.floor((venceMs - now) / 60_000));
  const h = Math.floor(minutos / 60);
  const m = minutos % 60;
  const texto = minutos === 0 ? "Se cancela en minutos" : h > 0 ? `Quedan ${h} h ${String(m).padStart(2, "0")} min` : `Quedan ${m} min`;
  return { vence: horaFmt.format(new Date(venceMs)), minutos, texto, urgente: minutos < 120 };
}
