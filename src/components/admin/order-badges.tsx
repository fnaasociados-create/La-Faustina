import { Badge } from "@/components/ui/badges";
import { ORDER_STATUS_LABEL, PAYMENT_STATUS_LABEL } from "@/lib/format";
import type { OrderStatus, PaymentStatus } from "@/lib/types";

const statusTone: Record<OrderStatus, "neutral" | "ok" | "warn" | "danger" | "dark"> = {
  nuevo: "dark",
  confirmado: "warn",
  preparando: "warn",
  enviado: "neutral",
  entregado: "ok",
  cancelado: "danger",
};

export function StatusBadge({ status }: { status: OrderStatus }) {
  return <Badge tone={statusTone[status]}>{ORDER_STATUS_LABEL[status]}</Badge>;
}

export function PaymentBadge({ status }: { status: PaymentStatus }) {
  return <Badge tone={status === "pagado" ? "ok" : status === "reembolsado" ? "neutral" : "warn"}>{PAYMENT_STATUS_LABEL[status]}</Badge>;
}
