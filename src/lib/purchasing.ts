import { site } from "@/config/site";
import { formatPrice } from "@/lib/format";
import type { PurchaseOrderDetail, PurchaseOrderStatus } from "@/lib/types";

export const PO_STATUS_LABEL: Record<PurchaseOrderStatus, string> = {
  borrador: "Borrador",
  enviada: "Enviada",
  recibida_parcial: "Recibida parcial",
  recibida: "Recibida",
  cancelada: "Cancelada",
};

export function formatPONumber(n: number) {
  return `OC-${String(n).padStart(4, "0")}`;
}

/** Texto del pedido para mandarle al proveedor por WhatsApp. */
export function purchaseOrderMessage(po: PurchaseOrderDetail): string {
  const lines = po.items.map((i) => {
    const name = i.description || [i.product_name, i.variant_name].filter(Boolean).join(" · ");
    return `• ${i.qty_ordered} × ${name}${i.supplier_sku ? ` (cód. ${i.supplier_sku})` : ""} — ${formatPrice(i.unit_cost)} c/u`;
  });
  return [
    `Hola, ¿cómo andan? Les paso el pedido de ${site.name} (${formatPONumber(po.number)}):`,
    "",
    ...lines,
    "",
    `Total estimado: ${formatPrice(po.total - (po.shipping_cost ?? 0))}${po.shipping_cost ? ` + envío ${formatPrice(po.shipping_cost)}` : ""}`,
    po.notes ? `Notas: ${po.notes}` : "",
    "¿Me confirman disponibilidad, precio y fecha de entrega? ¡Gracias!",
  ]
    .filter((l, i, arr) => l !== "" || arr[i - 1] !== "")
    .join("\n");
}

/** Enlace wa.me con el pedido precargado (el envío lo confirma la persona en WhatsApp). */
export function whatsappLink(phone: string, text: string): string | null {
  let digits = phone.replace(/\D/g, "");
  if (!digits) return null;
  if (!digits.startsWith("54")) digits = `54${digits.replace(/^0/, "")}`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}
