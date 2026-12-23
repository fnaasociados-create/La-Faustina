import { CompraSupplierFields } from "./compra-supplier-fields";
import { field } from "@/components/ui/styles";

/**
 * Al crear un producto: a quién se lo compramos (opcional). El precio de ese
 * proveedor es el "Nos cuesta" de arriba. Todo esto es privado.
 */
export function NewProductSupplier({ known }: { known: { name: string; phone: string }[] }) {
  return (
    <details className="rounded-md border border-cuero/30 bg-crudo-100 p-3">
      <summary className="cursor-pointer text-sm font-semibold">¿A quién se lo compramos? (opcional, privado)</summary>
      <p className="mt-2 text-xs text-carbon-500">Su precio es el &quot;Nos cuesta&quot; de arriba. Después podés sumar más proveedores del mismo producto.</p>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <CompraSupplierFields idPrefix="np" known={known} />
      </div>
      <div className="mt-2 grid gap-2 sm:grid-cols-[1fr_auto] sm:items-end">
        <div>
          <label htmlFor="np-their" className="text-xs text-carbon-500">¿Cómo lo llama el proveedor?</label>
          <input id="np-their" name="their_name" maxLength={300} placeholder="Opcional" className={field} />
        </div>
        <div>
          <label htmlFor="np-q" className="text-xs text-carbon-500">Calidad</label>
          <select id="np-q" name="quality" defaultValue="" className={field}>
            <option value="">Sin calificar</option>
            <option value="5">★★★★★ Excelente</option>
            <option value="4">★★★★ Muy buena</option>
            <option value="3">★★★ Buena</option>
            <option value="2">★★ Regular</option>
            <option value="1">★ Mala</option>
          </select>
        </div>
      </div>
      <div className="mt-2">
        <label htmlFor="np-notes" className="text-xs text-carbon-500">Notas internas: calidad, terminación, demora, si conviene o no (no se ven en la tienda)</label>
        <textarea id="np-notes" name="offer_notes" rows={2} maxLength={1000} className={field} />
      </div>
      <label className="mt-2 flex items-center gap-1.5 text-sm">
        <input type="checkbox" name="offer_active" defaultChecked className="accent-cuero" /> El proveedor tiene stock
      </label>
    </details>
  );
}
