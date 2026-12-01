import type { Category, Product } from "@/lib/types";
import type { ActionState } from "@/app/admin/actions";
import { ActionForm, SubmitButton } from "./action-form";
import { field, label } from "@/components/ui/styles";

export function ProductForm({
  action,
  categories,
  product,
  submitText,
}: {
  action: (prev: ActionState, fd: FormData) => Promise<ActionState>;
  categories: Category[];
  product?: Product;
  submitText: string;
}) {
  return (
    <ActionForm action={action} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label htmlFor="name" className={label}>Nombre *</label>
          <input id="name" name="name" required defaultValue={product?.name} className={field} placeholder="Ej.: Mate de calabaza con virola de alpaca" />
        </div>
        <div>
          <label htmlFor="category_id" className={label}>Categoría</label>
          <select id="category_id" name="category_id" defaultValue={product?.category_id ?? ""} className={field}>
            <option value="">Sin categoría</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}{c.active ? "" : " (oculta)"}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="slug" className={label}>URL (slug)</label>
          <input id="slug" name="slug" defaultValue={product?.slug} className={field} placeholder="Se genera desde el nombre" />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="description" className={label}>Descripción</label>
          <textarea id="description" name="description" rows={6} defaultValue={product?.description} className={field} placeholder="Materiales, medidas, terminaciones, cuidados…" />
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
      <SubmitButton>{submitText}</SubmitButton>
    </ActionForm>
  );
}
