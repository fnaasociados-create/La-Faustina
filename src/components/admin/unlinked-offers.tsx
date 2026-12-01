import type { OfferWithContext } from "@/lib/types";
import { formatPrice } from "@/lib/format";
import { suggestMatches } from "@/lib/suppliers";
import { draftProductFromOfferAction, linkOfferAction } from "@/app/admin/actions";
import { ConfirmAction } from "./action-form";
import { btn } from "@/components/ui/styles";

/**
 * Ofertas que todavía no están vinculadas a un producto nuestro.
 * Sugiere coincidencias por nombre ("es el mismo producto aunque lo llamen distinto")
 * o permite crear el producto como borrador oculto para poder compararlo y comprarlo.
 */
export function UnlinkedOffers({ offers, variants }: { offers: OfferWithContext[]; variants: { id: string; product: string; variant: string }[] }) {
  return (
    <ul className="divide-y divide-carbon/[0.06]">
      {offers.map((o) => {
        const matches = suggestMatches(`${o.description} ${o.supplier_sku ?? ""}`, variants);
        return (
          <li key={o.id} className="py-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="text-sm">
                <span className="font-medium">{o.description || "Sin descripción"}</span>
                <span className="text-carbon-500"> · {o.supplier_name} · {formatPrice(o.cost)}</span>
              </p>
              <ConfirmAction
                action={draftProductFromOfferAction.bind(null, o.id)}
                label="Crear producto borrador"
                confirmLabel="Crear (oculto en la tienda)"
                className={btn.small}
              />
            </div>
            {matches.length > 0 ? (
              <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-carbon-500">
                <span>¿Es el mismo que…?</span>
                {matches.map((m) => (
                  <ConfirmAction
                    key={m.variantId}
                    action={linkOfferAction.bind(null, o.id, m.variantId)}
                    label={`${m.label} (${Math.round(m.score * 100)} %)`}
                    confirmLabel={`Sí, vincular a ${m.label}`}
                    className={btn.small}
                  />
                ))}
              </div>
            ) : (
              <p className="mt-1 text-xs text-carbon-500">No encontramos un producto parecido en el catálogo.</p>
            )}
          </li>
        );
      })}
    </ul>
  );
}
