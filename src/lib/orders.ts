import type { OrderStatus, PaymentStatus } from "@/lib/types";
import { StoreError } from "@/lib/data/types";

/**
 * Reglas de cambio de estado (las mismas están en la función SQL
 * admin_update_order_status / admin_set_payment_status).
 *
 * - Un pedido cancelado es definitivo (su stock ya fue devuelto).
 * - Cancelar devuelve el stock reservado.
 * - No se puede marcar como pagado un pedido cancelado.
 */
export function assertStatusChange(from: OrderStatus, to: OrderStatus) {
  if (from === to) throw new StoreError("INVALID_TRANSITION", "El pedido ya tiene ese estado.");
  if (from === "cancelado") {
    throw new StoreError("INVALID_TRANSITION", "Un pedido cancelado no puede cambiar de estado.");
  }
}

export function assertPaymentChange(orderStatus: OrderStatus, from: PaymentStatus, to: PaymentStatus) {
  if (from === to) throw new StoreError("INVALID_TRANSITION", "El pago ya tiene ese estado.");
  if (orderStatus === "cancelado" && to === "pagado") {
    throw new StoreError("INVALID_TRANSITION", "No se puede marcar como pagado un pedido cancelado.");
  }
}

/** Traduce los códigos de error que devuelve Postgres (RAISE EXCEPTION 'CODIGO: detalle'). */
export function storeErrorFromDb(message: string): StoreError | null {
  const m = /^(VARIANT_UNAVAILABLE|INSUFFICIENT_STOCK|INVALID_ORDER|INVALID_TRANSITION|NOT_FOUND|FORBIDDEN)(?::\s*(.*))?$/.exec(
    message.trim(),
  );
  if (!m) return null;
  const code = m[1] as StoreError["code"];
  const detail = m[2] ?? "";
  const messages: Record<string, string> = {
    VARIANT_UNAVAILABLE: "Uno de los productos del carrito ya no está disponible.",
    INSUFFICIENT_STOCK: detail
      ? `No hay stock suficiente de: ${detail}.`
      : "No hay stock suficiente para uno de los productos.",
    INVALID_ORDER: detail || "Los datos del pedido no son válidos.",
    INVALID_TRANSITION: detail || "Ese cambio de estado no está permitido.",
    NOT_FOUND: "No se encontró el registro.",
    FORBIDDEN: "No tenés permiso para realizar esta acción.",
  };
  return new StoreError(code, messages[code]);
}
