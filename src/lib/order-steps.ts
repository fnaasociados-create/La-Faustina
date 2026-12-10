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
  "pagar-transferencia": "bg-amber-100 text-amber-900",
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
  { id: "pago", label: "💰 Verificar pago", steps: ["pagar-transferencia"] },
  { id: "armar", label: "📦 Para armar", steps: ["armar"] },
  { id: "despachar", label: "🚚 Para despachar", steps: ["despachar"] },
  { id: "camino", label: "En camino", steps: ["entregar"] },
  { id: "cerrados", label: "Entregados y cancelados", steps: ["listo", "cancelado"] },
] as { id: string; label: string; steps?: NextStep[] }[];
