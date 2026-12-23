import { removeComboItemAction, setComboItemAction } from "@/app/admin/actions";
import { ActionForm, ConfirmAction, SubmitButton } from "./action-form";
import type { VariantGroup } from "./offer-fields";
import type { ComboItem } from "@/lib/types";
import { btn, field, label } from "@/components/ui/styles";

/**
 * Piezas de un combo. Si el producto tiene piezas, es un combo: su stock es
 * cuántos se pueden armar con lo que hay de cada pieza, y al venderse
 * descuenta el stock de cada una.
 */
export function ComboPieces({
  comboVariantId,
  items,
  groups,
}: {
  comboVariantId: string;
  items: ComboItem[];
  /** Productos que se pueden sumar (sin el propio combo). */
  groups: VariantGroup[];
}) {
  const isCombo = items.length > 0;
  return (
    <details open={isCombo} className="rounded-lg border border-carbon/10 bg-white p-5">
      <summary className="cursor-pointer font-display font-semibold text-lg">
        {isCombo ? `Combo: ${items.length === 1 ? "1 pieza" : `${items.length} piezas`}` : "¿Es un combo? (ej.: mate + bombilla + yerbera)"}
      </summary>
      <p className="mb-4 mt-2 text-sm text-carbon-500">
        Elegí los productos que van adentro. El stock del combo se calcula solo con el stock de cada pieza, y cuando se vende
        un combo se descuenta cada pieza. Si se cancela el pedido, vuelven.
      </p>

      {isCombo && (
        <ul className="mb-4 divide-y divide-carbon/10 rounded-md border border-carbon/10">
          {items.map((it) => (
            <li key={it.id} className="flex flex-wrap items-center gap-3 px-3 py-2 text-sm">
              <span className="font-semibold">{it.quantity} ×</span>
              <span className="flex-1">
                {it.product_name}
                {it.variant_name && it.variant_name !== "Único" ? ` · ${it.variant_name}` : ""}
              </span>
              <span className={it.stock < it.quantity ? "text-punzo" : "text-carbon-500"}>Hay {it.stock}</span>
              <ConfirmAction action={removeComboItemAction.bind(null, it.id)} label="Quitar" className={btn.small} />
            </li>
          ))}
        </ul>
      )}

      <ActionForm action={setComboItemAction.bind(null, comboVariantId)} resetOnSuccess className="flex flex-wrap items-end gap-2">
        <div className="min-w-56 flex-1">
          <label htmlFor="combo_item" className={label}>Producto que va en el combo</label>
          <select id="combo_item" name="item_variant_id" required defaultValue="" className={field}>
            <option value="" disabled>Elegí un producto…</option>
            {groups.map((g) => (
              <optgroup key={g.product} label={g.product}>
                {g.variants.map((v) => (
                  <option key={v.id} value={v.id}>{g.variants.length > 1 ? `${g.product} · ${v.name}` : g.product}</option>
                ))}
              </optgroup>
            ))}
          </select>
        </div>
        <div className="w-24">
          <label htmlFor="combo_qty" className={label}>Cantidad</label>
          <input id="combo_qty" name="quantity" type="number" min={1} max={20} step={1} defaultValue={1} className={field} />
        </div>
        <SubmitButton variant="secondary">{isCombo ? "+ Sumar pieza" : "Hacerlo combo"}</SubmitButton>
      </ActionForm>
    </details>
  );
}
