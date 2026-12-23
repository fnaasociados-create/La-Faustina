import { removeComboItemAction, setComboItemAction } from "@/app/admin/actions";
import { ActionForm, ConfirmAction, SubmitButton } from "./action-form";
import type { ComboItem } from "@/lib/types";
import { btn, field, label } from "@/components/ui/styles";
import { formatPrice } from "@/lib/format";
import { PickerField } from "./picker-field";
import type { PickerItem } from "./product-picker";

/**
 * Piezas de un combo. Si el producto tiene piezas, es un combo: su stock es
 * cuántos se pueden armar con lo que hay de cada pieza, y al venderse
 * descuenta el stock de cada una.
 */
export function ComboPieces({
  comboVariantId,
  items,
  options,
  price,
}: {
  comboVariantId: string;
  items: ComboItem[];
  /** Productos que se pueden sumar (sin el propio combo). */
  options: PickerItem[];
  /** Precio del combo, el que ponen ustedes. */
  price: number;
}) {
  const isCombo = items.length > 0;
  const suma = items.reduce((s, it) => s + it.quantity * it.price, 0);
  const ahorro = suma > 0 ? Math.round(((suma - price) / suma) * 100) : 0;
  return (
    <details open={isCombo} className="rounded-lg border border-carbon/10 bg-white p-5">
      <summary className="cursor-pointer font-display font-semibold text-lg">
        {isCombo ? `Combo: ${items.length === 1 ? "1 pieza" : `${items.length} piezas`}` : "¿Es un combo? (ej.: mate + bombilla + yerbera)"}
      </summary>
      <p className="mb-4 mt-2 text-sm text-carbon-500">
        Elegí lo que va adentro. El stock del combo sale de sus piezas y, al venderlo, se descuenta cada una.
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
              <span className="tabular-nums text-carbon-500">{formatPrice(it.price * it.quantity)}</span>
              <span className={it.stock < it.quantity ? "text-punzo" : "text-carbon-500"}>Hay {it.stock}</span>
              <ConfirmAction action={removeComboItemAction.bind(null, it.id, comboVariantId)} label="Quitar" className={btn.small} />
            </li>
          ))}
        </ul>
      )}

      {isCombo && (
        <div className="mb-4 rounded-md bg-crudo-100 p-3 text-sm">
          <p>
            Suma de las piezas: <strong className="tabular-nums line-through decoration-carbon/50">{formatPrice(suma)}</strong>
            <span className="text-carbon-500"> (se muestra tachado en la tienda, se actualiza solo)</span>
          </p>
          <p className="mt-1">
            Precio del combo: <strong className="tabular-nums">{formatPrice(price)}</strong>
            {suma > price ? <span className="text-campo"> · {ahorro}% menos</span> : <span className="text-punzo"> · no es más barato que las piezas sueltas, así que no se muestra tachado</span>}
          </p>
          <p className="mt-1 text-xs text-carbon-500">El precio del combo lo cambian arriba, en Producto.</p>
        </div>
      )}

      <ActionForm action={setComboItemAction.bind(null, comboVariantId)} resetOnSuccess className="flex flex-wrap items-end gap-2">
        <div className="min-w-56 flex-1">
          <label htmlFor="combo_item" className={label}>Pieza que va en el combo</label>
          <PickerField id="combo_item" name="item_variant_id" options={options} placeholder="Buscar la pieza…" />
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
