import { getAdminRepo } from "@/lib/data";
import { requireAdmin } from "@/lib/auth";
import type { Category } from "@/lib/types";
import { createCategoryAction, updateCategoryAction } from "@/app/admin/actions";
import { PageHeader } from "@/components/admin/page-header";
import { ActionForm, SubmitButton } from "@/components/admin/action-form";
import { field } from "@/components/ui/styles";

export const metadata = { title: "Categorías" };

function CategoryFields({ c, prefix }: { c?: Category; prefix: string }) {
  return (
    <div className="grid gap-2 sm:grid-cols-[1.2fr_1fr_2fr_0.6fr_auto] sm:items-end">
      <div><label htmlFor={`${prefix}-n`} className="text-xs text-carbon-500">Nombre *</label><input id={`${prefix}-n`} name="name" required defaultValue={c?.name} className={field} /></div>
      <div><label htmlFor={`${prefix}-s`} className="text-xs text-carbon-500">Slug</label><input id={`${prefix}-s`} name="slug" defaultValue={c?.slug} placeholder="automático" className={field} /></div>
      <div><label htmlFor={`${prefix}-d`} className="text-xs text-carbon-500">Descripción</label><input id={`${prefix}-d`} name="description" defaultValue={c?.description} className={field} /></div>
      <div><label htmlFor={`${prefix}-o`} className="text-xs text-carbon-500">Orden</label><input id={`${prefix}-o`} name="sort_order" type="number" min={0} defaultValue={c?.sort_order ?? 0} className={field} /></div>
      <label className="flex items-center gap-1.5 pb-2 text-xs"><input type="checkbox" name="active" defaultChecked={c?.active ?? true} className="accent-cuero" /> Visible</label>
    </div>
  );
}

export default async function CategoriasPage() {
  await requireAdmin();
  const categories = await (await getAdminRepo()).listCategories();
  return (
    <>
      <PageHeader title="Categorías" description="Ocultar una categoría oculta también sus productos en la tienda." />
      <div className="space-y-3">
        {categories.map((c) => (
          <div key={c.id} className="rounded-lg border border-carbon/10 bg-white p-4">
            <ActionForm action={updateCategoryAction.bind(null, c.id)}>
              <CategoryFields c={c} prefix={c.id} />
              <div className="mt-2"><SubmitButton variant="small">Guardar</SubmitButton></div>
            </ActionForm>
          </div>
        ))}
      </div>
      <div className="mt-6 rounded-lg border border-cuero/30 bg-white p-4">
        <h2 className="mb-2 font-display font-semibold text-xl">Nueva categoría</h2>
        <ActionForm action={createCategoryAction} resetOnSuccess>
          <CategoryFields prefix="new" />
          <div className="mt-2"><SubmitButton variant="secondary">+ Crear categoría</SubmitButton></div>
        </ActionForm>
      </div>
    </>
  );
}
