"use client";

import { useState } from "react";
import { field } from "@/components/ui/styles";

type Option = { id: string; label: string };
type Group = { category: string; options: Option[] };

/** "Cómo lo llama el proveedor" → "qué es para nosotros" (existente o nuevo, con categoría). */
export function SupplierProductFields({ groups, categories }: { groups: Group[]; categories: { id: string; name: string }[] }) {
  const [mode, setMode] = useState<"existente" | "nuevo">(groups.length ? "existente" : "nuevo");
  const [cat, setCat] = useState("");
  return (
    <div className="space-y-3">
      <input type="hidden" name="link_mode" value={mode} />
      <div>
        <label htmlFor="sp-their" className="text-xs text-carbon-500">¿Cómo lo llama el proveedor? *</label>
        <input id="sp-their" name="their_name" required maxLength={300} placeholder="Ej.: Mate coco" className={field} />
      </div>

      <fieldset className="rounded-md border border-carbon/10 p-3">
        <legend className="px-1 text-xs font-semibold text-carbon-700">¿Qué es para nosotros?</legend>
        <div className="mb-2 flex flex-wrap gap-4 text-sm">
          <label className="flex items-center gap-1.5">
            <input type="radio" checked={mode === "existente"} onChange={() => setMode("existente")} disabled={!groups.length} className="accent-cuero" />
            Un producto que ya tenemos
          </label>
          <label className="flex items-center gap-1.5">
            <input type="radio" checked={mode === "nuevo"} onChange={() => setMode("nuevo")} className="accent-cuero" />
            Un producto nuevo
          </label>
        </div>

        {mode === "existente" ? (
          <select name="variant_id" required className={field} defaultValue="">
            <option value="" disabled>Elegí el producto…</option>
            {groups.map((g) => (
              <optgroup key={g.category} label={g.category}>
                {g.options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
              </optgroup>
            ))}
          </select>
        ) : (
          <div className="grid gap-2 sm:grid-cols-3">
            <div>
              <label htmlFor="sp-our" className="text-xs text-carbon-500">Cómo lo vendemos *</label>
              <input id="sp-our" name="our_name" required maxLength={140} placeholder="Ej.: Mate criollo" className={field} />
            </div>
            <div>
              <label htmlFor="sp-cat" className="text-xs text-carbon-500">Categoría</label>
              <select id="sp-cat" name="category_id" value={cat} onChange={(e) => setCat(e.target.value)} className={field}>
                <option value="">Sin categoría</option>
                {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                <option value="__nueva">+ Crear categoría nueva…</option>
              </select>
              {cat === "__nueva" && (
                <input name="new_category" required maxLength={80} placeholder="Nombre de la categoría" aria-label="Categoría nueva" className={`${field} mt-1`} />
              )}
            </div>
            <div>
              <label htmlFor="sp-price" className="text-xs text-carbon-500">Precio de venta $ *</label>
              <input id="sp-price" name="our_price" required inputMode="decimal" placeholder="25000" className={field} />
            </div>
            <p className="text-xs text-carbon-500 sm:col-span-3">Se crea oculto en la tienda: después le subís la foto y lo publicás.</p>
          </div>
        )}
      </fieldset>

      <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <div>
          <label htmlFor="sp-cost" className="text-xs text-carbon-500">Nos lo vende a $ *</label>
          <input id="sp-cost" name="cost" required inputMode="decimal" placeholder="8000" className={field} />
        </div>
        <div>
          <label htmlFor="sp-q" className="text-xs text-carbon-500">Calidad</label>
          <select id="sp-q" name="quality" defaultValue="" className={field}>
            <option value="">Sin calificar</option>
            <option value="5">★★★★★ Excelente</option>
            <option value="4">★★★★ Muy buena</option>
            <option value="3">★★★ Buena</option>
            <option value="2">★★ Regular</option>
            <option value="1">★ Mala</option>
          </select>
        </div>
        <label className="flex items-center gap-1.5 pb-2 text-sm">
          <input type="checkbox" name="active" defaultChecked className="accent-cuero" /> Tiene stock
        </label>
      </div>
      <div>
        <label htmlFor="sp-notes" className="text-xs text-carbon-500">Notas</label>
        <textarea id="sp-notes" name="notes" rows={2} maxLength={1000} placeholder="Terminación, demora, mínimo de compra…" className={field} />
      </div>
    </div>
  );
}
