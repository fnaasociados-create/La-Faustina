"use client";

import { useState } from "react";
import { field } from "@/components/ui/styles";
import { formatPrice, parsePriceToCents, centsToInput } from "@/lib/format";

export type ProductOption = {
  id: string;
  label: string;
  price: number;
  cost: number | null;
  /** Proveedor del que sale ese costo (su último precio), si lo hay. */
  costFrom?: string;
};
export type ProductGroup = { category: string; options: ProductOption[] };

/**
 * Un ítem de compra conectado a la tienda: elegís un producto nuestro (o lo
 * creás acá con su categoría), el proveedor, cantidad y costo.
 */
export function CompraItemFields({
  idPrefix,
  groups,
  categories,
  item,
}: {
  idPrefix: string;
  groups: ProductGroup[];
  categories: { id: string; name: string }[];
  item?: { variant_id: string | null; qty: number; unit_cost: number; extras: { label: string; amount: number }[] };
}) {
  const all = groups.flatMap((g) => g.options);
  const [mode, setMode] = useState<"existente" | "nuevo">(all.length ? "existente" : "nuevo");
  const [variantId, setVariantId] = useState(item?.variant_id ?? "");
  const [cat, setCat] = useState("");
  const [newPrice, setNewPrice] = useState("");
  const [cost, setCost] = useState(item ? centsToInput(item.unit_cost) : "");
  const [qty, setQty] = useState(String(item?.qty ?? 1));
  const [extras, setExtras] = useState(() => {
    const base = (item?.extras ?? []).map((e) => ({ label: e.label, amount: centsToInput(e.amount) }));
    while (base.length < 3) base.push({ label: "", amount: "" });
    return base;
  });
  const extraUnit = extras.reduce((s, e) => s + (parsePriceToCents(e.amount) ?? 0), 0);

  const selected = all.find((o) => o.id === variantId);
  const price = mode === "existente" ? (selected?.price ?? null) : parsePriceToCents(newPrice);
  const c = parsePriceToCents(cost);
  const q = Number(qty) || 0;
  const unitTotal = c !== null ? c + extraUnit : null;
  const gain = price !== null && unitTotal !== null ? price - unitTotal : null;

  return (
    <div className="space-y-3">
      <input type="hidden" name="link_mode" value={mode} />
      <fieldset className="rounded-md border border-carbon/10 p-3">
        <legend className="px-1 text-xs font-semibold text-carbon-700">¿Qué producto es?</legend>
        {!item && (
          <div className="mb-2 flex flex-wrap gap-4 text-sm">
            <label className="flex items-center gap-1.5">
              <input type="radio" checked={mode === "existente"} onChange={() => setMode("existente")} disabled={!all.length} className="accent-cuero" />
              Uno que ya tenemos
            </label>
            <label className="flex items-center gap-1.5">
              <input type="radio" checked={mode === "nuevo"} onChange={() => setMode("nuevo")} className="accent-cuero" />
              Producto nuevo
            </label>
          </div>
        )}
        {mode === "existente" ? (
          <>
            <select
              name="variant_id"
              required
              value={variantId}
              onChange={(e) => {
                setVariantId(e.target.value);
                const o = all.find((x) => x.id === e.target.value);
                if (o?.cost !== null && o?.cost !== undefined && !cost) setCost(centsToInput(o.cost));
              }}
              aria-label="Producto"
              className={field}
            >
              <option value="" disabled>Elegí el producto…</option>
              {groups.map((g) => (
                <optgroup key={g.category} label={g.category}>
                  {g.options.map((o) => <option key={o.id} value={o.id}>{o.label} — se vende a {formatPrice(o.price)}</option>)}
                </optgroup>
              ))}
            </select>
            {selected?.costFrom && selected.cost !== null && (
              <p className="mt-1 text-xs text-carbon-500">Última vez {selected.costFrom} nos lo vendió a {formatPrice(selected.cost)}.</p>
            )}
            {item && !item.variant_id && <p className="mt-1 text-xs text-punzo">Este ítem no estaba conectado a un producto: elegilo para que se sume al stock.</p>}
          </>
        ) : (
          <div className="grid gap-2 sm:grid-cols-3">
            <div>
              <label htmlFor={`${idPrefix}-our`} className="text-xs text-carbon-500">Cómo lo vendemos *</label>
              <input id={`${idPrefix}-our`} name="our_name" required maxLength={140} placeholder="Ej.: Mate criollo" className={field} />
            </div>
            <div>
              <label htmlFor={`${idPrefix}-cat`} className="text-xs text-carbon-500">Categoría</label>
              <select id={`${idPrefix}-cat`} name="category_id" value={cat} onChange={(e) => setCat(e.target.value)} className={field}>
                <option value="">Sin categoría</option>
                {categories.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                <option value="__nueva">+ Crear categoría nueva…</option>
              </select>
              {cat === "__nueva" && <input name="new_category" required maxLength={80} placeholder="Nombre de la categoría" aria-label="Categoría nueva" className={`${field} mt-1`} />}
            </div>
            <div>
              <label htmlFor={`${idPrefix}-price`} className="text-xs text-carbon-500">Precio de venta $ *</label>
              <input id={`${idPrefix}-price`} name="our_price" required inputMode="decimal" value={newPrice} onChange={(e) => setNewPrice(e.target.value)} placeholder="25000" className={field} />
            </div>
            <p className="text-xs text-carbon-500 sm:col-span-3">Se crea en Productos (oculto en la tienda hasta que le subas foto y lo publiques).</p>
          </div>
        )}
      </fieldset>

      <div className="grid gap-2 sm:grid-cols-[0.6fr_1fr_1.4fr] sm:items-end">
        <div>
          <label htmlFor={`${idPrefix}-qty`} className="text-xs text-carbon-500">Cantidad *</label>
          <input id={`${idPrefix}-qty`} name="qty" required type="number" min={1} step={1} value={qty} onChange={(e) => setQty(e.target.value)} className={field} />
        </div>
        <div>
          <label htmlFor={`${idPrefix}-cost`} className="text-xs text-carbon-500">Nos cuesta c/u $ *</label>
          <input id={`${idPrefix}-cost`} name="cost" required inputMode="decimal" value={cost} onChange={(e) => setCost(e.target.value)} placeholder="10000" className={field} />
        </div>
        <p className="pb-2 text-xs text-carbon-500">
          {unitTotal !== null && q > 0 ? <>Gastamos <strong className="text-carbon-700">{formatPrice(unitTotal * q)}</strong></> : "Poné cantidad y costo."}
          {gain !== null && unitTotal ? (
            <> · ganamos <strong className={gain < 0 ? "text-punzo" : "text-campo"}>{formatPrice(gain)}</strong> c/u ({String(Math.round((gain / unitTotal) * 1000) / 10).replace(".", ",")} %)</>
          ) : null}
        </p>
      </div>

      <details className="rounded-md border border-carbon/10 p-3" open={extras.some((e) => e.label || e.amount)}>
        <summary className="cursor-pointer text-sm text-carbon-700">+ Gasto extra de este producto, por unidad (ej.: grabado)</summary>
        <div className="mt-2 space-y-2">
          {extras.map((e, n) => (
            <div key={n} className="grid grid-cols-[1fr_0.7fr] gap-2">
              <input
                name={`extra_label_${n + 1}`}
                value={e.label}
                onChange={(ev) => setExtras((xs) => xs.map((x, k) => (k === n ? { ...x, label: ev.target.value } : x)))}
                placeholder={n === 0 ? "Grabado" : "Otro gasto (opcional)"}
                aria-label="Gasto extra"
                maxLength={60}
                className={field}
              />
              <input
                name={`extra_amount_${n + 1}`}
                value={e.amount}
                onChange={(ev) => setExtras((xs) => xs.map((x, k) => (k === n ? { ...x, amount: ev.target.value } : x)))}
                placeholder="$ por unidad"
                aria-label="Monto por unidad"
                inputMode="decimal"
                className={field}
              />
            </div>
          ))}
          <p className="text-xs text-carbon-500">Se ve aparte en el producto y se suma a su costo cuando llega el pedido.</p>
        </div>
      </details>
    </div>
  );
}
