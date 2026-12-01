import type { PurchaseOrderStatus } from "@/lib/types";
import { PO_STATUS_LABEL } from "@/lib/purchasing";
import { Badge } from "@/components/ui/badges";

const tone: Record<PurchaseOrderStatus, "neutral" | "ok" | "warn" | "danger" | "dark"> = {
  borrador: "neutral",
  enviada: "warn",
  recibida_parcial: "warn",
  recibida: "ok",
  cancelada: "danger",
};

export function POBadge({ status }: { status: PurchaseOrderStatus }) {
  return <Badge tone={tone[status]}>{PO_STATUS_LABEL[status]}</Badge>;
}
