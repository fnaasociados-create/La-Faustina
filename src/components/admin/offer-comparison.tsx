import Link from "next/link";
import type { OfferWithContext } from "@/lib/types";
import { formatDate, formatPrice } from "@/lib/format";
import {
  effectiveLeadTime,
  formatPct,
  highlights,
  landedUnitCost,
  marginPct,
  QUALITY_LABEL,
  type Recommendation,
} from "@/lib/suppliers";
import { addOfferToPurchaseOrderAction } from "@/app/admin/actions";
import { Badge } from "@/components/ui/badges";
import { ActionForm, SubmitButton } from "./action-form";

/**
 * Tabla comparativa de ofertas. Para UNA variante muestra "Más barato",
 * "Mejor calidad" y "Conviene" (recomendación ponderada); con `orderable`
 * permite agregar cada oferta al borrador de orden de compra del proveedor.
 */
export function OfferComparison({
  offers,
  price,
  showVariant = false,
  reco,
  orderable = false,
}: {
  offers: OfferWithContext[];
  price: number | null;
  showVariant?: boolean;
  reco?: Recommendation | null;
  orderable?: boolean;
}) {
  // Las etiquetas solo tienen sentido al comparar la MISMA variante entre proveedores.
  const { cheapest, bestQuality } = showVariant ? { cheapest: null, bestQuality: null } : highlights(offers);
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[760px] text-sm">
        <thead className="text-left text-xs text-carbon-500">
          <tr className="border-b border-carbon/10">
            <th className="py-2 pr-3 font-medium">Proveedor</th>
            {showVariant && <th className="py-2 pr-3 font-medium">Producto</th>}
            <th className="py-2 pr-3 text-right font-medium">Costo</th>
            <th className="py-2 pr-3 text-right font-medium" title="Costo + envío del proveedor prorrateado">Puesto</th>
            <th className="py-2 pr-3 text-right font-medium">Margen</th>
            <th className="py-2 pr-3 font-medium">Calidad</th>
            <th className="py-2 pr-3 text-right font-medium">Demora</th>
            {reco && <th className="py-2 pr-3 text-right font-medium">Puntaje</th>}
            <th className="py-2 pr-3 font-medium">Actualizado</th>
            {orderable && <th className="py-2 font-medium">Pedir</th>}
          </tr>
        </thead>
        <tbody className="divide-y divide-carbon/[0.06]">
          {offers.map((o) => {
            const landed = landedUnitCost(o);
            const m = marginPct(price ?? o.variant_price, landed);
            const lead = effectiveLeadTime(o);
            const inactive = !o.active || !o.supplier_active;
            const details = [o.description, o.supplier_sku && `cód. ${o.supplier_sku}`, o.material, o.finish].filter(Boolean).join(" · ");
            return (
              <tr key={o.id} className={`${inactive ? "text-carbon-500" : ""} ${reco?.offerId === o.id ? "bg-campo/[0.05]" : ""}`}>
                <td className="py-2.5 pr-3">
                  <Link href={`/admin/proveedores/${o.supplier_id}`} className="font-medium text-cuero hover:underline">{o.supplier_name}</Link>
                  <span className="ml-2 inline-flex flex-wrap gap-1 align-middle">
                    {reco?.offerId === o.id && <Badge tone="dark">Conviene</Badge>}
                    {o.id === cheapest && <Badge tone="ok">Más barato</Badge>}
                    {o.id === bestQuality && <Badge tone="warn">Mejor calidad</Badge>}
                    {o.claims_count > 0 && <Badge tone="danger">{o.claims_count} reclamo{o.claims_count > 1 ? "s" : ""}</Badge>}
                    {inactive && <Badge>No vigente</Badge>}
                  </span>
                  {details && <span className="block text-xs text-carbon-500">{details}</span>}
                  {o.notes && <span className="block text-xs italic text-carbon-500">“{o.notes}”</span>}
                </td>
                {showVariant && <td className="py-2.5 pr-3">{o.product_name ? `${o.product_name} · ${o.variant_name}` : "Sin vincular"}</td>}
                <td className="py-2.5 pr-3 text-right tabular-nums">
                  {formatPrice(o.cost)}
                  {o.min_qty ? <span className="block text-xs text-carbon-500">mín. {o.min_qty} u.</span> : null}
                </td>
                <td className="py-2.5 pr-3 text-right tabular-nums">{landed !== o.cost ? formatPrice(landed) : "—"}</td>
                <td className={`py-2.5 pr-3 text-right tabular-nums ${m !== null && m < 0.3 ? "text-punzo" : ""}`}>{formatPct(m)}</td>
                <td className="py-2.5 pr-3">{o.quality ? `${o.quality} · ${QUALITY_LABEL[o.quality]}` : "—"}</td>
                <td className="py-2.5 pr-3 text-right tabular-nums">{lead !== null ? `${lead} d` : "—"}</td>
                {reco && <td className="py-2.5 pr-3 text-right tabular-nums">{reco.scores.get(o.id) ?? "—"}</td>}
                <td className="py-2.5 pr-3 text-xs text-carbon-500">{formatDate(o.price_updated_at)}</td>
                {orderable && (
                  <td className="py-2">
                    {!inactive && (
                      <ActionForm action={addOfferToPurchaseOrderAction.bind(null, o.id)} className="flex items-center gap-1.5">
                        <label className="sr-only" htmlFor={`qty-${o.id}`}>Cantidad</label>
                        <input
                          id={`qty-${o.id}`}
                          name="qty"
                          type="number"
                          min={1}
                          defaultValue={Math.max(o.min_qty ?? 1, 1)}
                          className="h-8 w-16 rounded-md border border-carbon/15 bg-white px-2 text-sm"
                        />
                        <SubmitButton variant="small">+ Pedido</SubmitButton>
                      </ActionForm>
                    )}
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
      {reco && (
        <p className="mt-3 rounded-md bg-campo/[0.07] px-3 py-2 text-sm text-carbon-700">
          <strong className="text-carbon">Conviene: {offers.find((o) => o.id === reco.offerId)?.supplier_name}</strong> (puntaje {reco.score}). {reco.reason}
        </p>
      )}
    </div>
  );
}
