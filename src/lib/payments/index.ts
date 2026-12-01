/**
 * Medios de pago.
 *
 * - Mercado Pago (Checkout Pro): el cliente paga en Mercado Pago y el pedido se marca como
 *   pagado solo, cuando la API de Mercado Pago confirma el pago (webhook o regreso a la tienda).
 *   Ver ./mercadopago.ts y src/app/api/webhooks/mercadopago/route.ts.
 * - Transferencia: el cliente transfiere, manda el comprobante por WhatsApp y un socio marca
 *   el pago como "pagado" a mano desde el panel, después de verificar la acreditación.
 */
import type { PaymentMethod } from "@/lib/types";

export const PAYMENT_LABEL: Record<PaymentMethod, string> = {
  mercadopago: "Mercado Pago",
  transferencia: "Transferencia bancaria",
};

export const PAYMENT_HINT: Record<PaymentMethod, string> = {
  mercadopago: "Tarjeta de crédito o débito, o dinero en tu cuenta de Mercado Pago.",
  transferencia: "Te mostramos los datos y nos mandás el comprobante por WhatsApp.",
};
