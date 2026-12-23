import type { ReactNode } from "react";
import type { Category, Product, Variant } from "@/lib/types";
import type { ActionState } from "@/app/admin/actions";
import { ActionForm, SubmitButton } from "./action-form";
import { field, label } from "@/components/ui/styles";
import { centsToInput } from "@/lib/format";
import type { VariantCost } from "@/lib/data/types";
import { PriceCalc } from "./price-calc";

const kgToInput = (g: number | null | undefined) => (g ? String(g / 1000).replace(".", ",") : "");

/**
 * Formulario único del producto: nombre, precio, stock y descripción en un solo
 * lugar y un solo botón. Si el producto tiene talles/colores (más de una
 * variante), el precio y el stock se cargan en cada talle y acá no se muestran.
 */
export function ProductForm({
  action,
  categories,
  product,
  variant,
  cost,
  withPrice = true,
  isCombo = false,
  extra,
  photos,
  submitText,
}: {
  action: (prev: ActionState, fd: FormData) => Promise<ActionState>;
  categories: Category[];
  product?: Product;
  /** Variante única del producto simple (vacía si es nuevo). */
  variant?: Variant;
  /** Costo privado y % de la variante única. */
  cost?: VariantCost | null;
  withPrice?: boolean;
  /** Si es un combo, el stock se calcula con sus piezas y no se edita acá. */
  isCombo?: boolean;
  /** Campos extra antes del botón (ej.: el proveedor al crear un producto). */
  extra?: ReactNode;
  /** Fotos dentro del formulario (al crear un producto). */
  photos?: ReactNode;
  submitText: string;
}) {
  return (
    <ActionForm action={action} className="space-y-4">
      {variant && <input type="hidden" name="variant_id" value={variant.id} />}
      {variant && <input type="hidden" name="variant_name" value={variant.name} />}
      {photos}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label htmlFor="name" className={label}>Nombre *</label>
          <input id="name" name="name" required defaultValue={product?.name} className={field} placeholder="Ej.: Mate de calabaza galleta negro" />
        </div>

        {withPrice && (
          <>
            <div className="sm:col-span-2">
              <PriceCalc idPrefix="p" price={variant?.price} cost={cost?.cost} margin={cost?.margin_pct ?? null} />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="stock" className={label}>{isCombo ? "Stock (se calcula con las piezas)" : "Stock (cuántos tenés) *"}</label>
              <input id="stock" name="stock" required type="number" min={0} step={1} defaultValue={variant?.stock ?? 1} readOnly={isCombo} className={`${field} max-w-40`} />
              {isCombo && <p className="mt-1 text-xs text-carbon-500">Combos que se pueden armar hoy con lo que hay de cada pieza.</p>}
            </div>
          </>
        )}

        <div className="sm:col-span-2">
          <label htmlFor="category_id" className={label}>Categoría</label>
          <select id="category_id" name="category_id" defaultValue={product?.category_id ?? ""} className={field}>
            <option value="">Sin categoría</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}{c.active ? "" : " (oculta)"}</option>)}
          </select>
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="description" className={label}>Descripción</label>
          <textarea id="description" name="description" rows={5} defaultValue={product?.description} className={field} placeholder="Materiales, medidas, terminaciones, cuidados…" />
        </div>
      </div>

      <div className="flex flex-wrap gap-6 text-sm">
        <label className="flex items-center gap-2">
          <input type="checkbox" name="active" defaultChecked={product?.active ?? true} className="accent-cuero" /> Publicado en la tienda
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" name="featured" defaultChecked={product?.featured ?? false} className="accent-cuero" /> Destacado en el inicio
        </label>
      </div>

      <details className="rounded-md border border-carbon/10 p-3">
        <summary className="cursor-pointer text-sm text-carbon-700">{isCombo ? "Más opciones (peso para el envío, URL)" : "Más opciones (precio tachado, peso para el envío, URL)"}</summary>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {withPrice && !isCombo && (
            <div className="sm:col-span-2">
              <label htmlFor="compare_at_price" className={label}>Precio anterior $ (se muestra tachado, para ofertas)</label>
              <input id="compare_at_price" name="compare_at_price" inputMode="decimal" defaultValue={centsToInput(variant?.compare_at_price)} placeholder="Opcional" className={field} />
            </div>
          )}
          {withPrice && (
            <div className="sm:col-span-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
              <div>
                <label htmlFor="weight_kg" className="text-xs text-carbon-500">Peso embalado (kg)</label>
                <input id="weight_kg" name="weight_kg" inputMode="decimal" defaultValue={kgToInput(variant?.weight_g)} placeholder="0,45" className={field} />
              </div>
              <div>
                <label htmlFor="length_cm" className="text-xs text-carbon-500">Largo (cm)</label>
                <input id="length_cm" name="length_cm" type="number" min={1} max={200} defaultValue={variant?.length_cm ?? ""} placeholder="20" className={field} />
              </div>
              <div>
                <label htmlFor="width_cm" className="text-xs text-carbon-500">Ancho (cm)</label>
                <input id="width_cm" name="width_cm" type="number" min={1} max={200} defaultValue={variant?.width_cm ?? ""} placeholder="15" className={field} />
              </div>
              <div>
                <label htmlFor="height_cm" className="text-xs text-carbon-500">Alto (cm)</label>
                <input id="height_cm" name="height_cm" type="number" min={1} max={200} defaultValue={variant?.height_cm ?? ""} placeholder="12" className={field} />
              </div>
              <p className="col-span-full text-xs text-carbon-500">Si lo dejás vacío, el envío se calcula como 0,8 kg y una caja de 25×20×12 cm.</p>
            </div>
          )}
          <div className="sm:col-span-2">
            <label htmlFor="slug" className={label}>URL (slug)</label>
            <input id="slug" name="slug" defaultValue={product?.slug} className={field} placeholder="Se genera sola desde el nombre" />
          </div>
          {withPrice && <input type="hidden" name="sku" defaultValue={variant?.sku ?? ""} />}
        </div>
      </details>

      {extra}

      <SubmitButton>{submitText}</SubmitButton>
    </ActionForm>
  );
}
