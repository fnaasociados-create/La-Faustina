import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getAdminRepo } from "@/lib/data";
import { requireAdmin } from "@/lib/auth";
import {
  createVariantAction, deleteImageAction, deleteProductAction, deleteVariantAction,
  updateProductAction, updateVariantAction, uploadImageAction,
} from "@/app/admin/actions";
import { PageHeader } from "@/components/admin/page-header";
import { ProductForm } from "@/components/admin/product-form";
import { ProductSuppliers } from "@/components/admin/product-suppliers";
import { ComboPieces } from "@/components/admin/combo-pieces";
import { variantGroups } from "@/lib/admin-options";
import type { VariantGroup } from "@/components/admin/offer-fields";
import type { ComboItem } from "@/lib/types";
import { VariantFields } from "@/components/admin/variant-fields";
import { ActionForm, ConfirmAction, SubmitButton } from "@/components/admin/action-form";
import { ImageUploader } from "@/components/admin/image-uploader";
import { DemoBadge } from "@/components/ui/badges";
import { btn, field } from "@/components/ui/styles";
import { adjustStockAction } from "@/app/admin/actions";

export const metadata = { title: "Editar producto" };

export default async function EditarProductoPage({ params, searchParams }: PageProps<"/admin/productos/[id]">) {
  await requireAdmin();
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const repo = await getAdminRepo();
  const [product, categories, offers, suppliers] = await Promise.all([
    repo.getProduct(id),
    repo.listCategories(),
    repo.listOffers({ productId: id }),
    repo.listSuppliers(),
  ]);
  if (!product) notFound();
  const simple = product.variants.length <= 1;
  const costs = await repo.getVariantCosts(product.variants.map((v) => v.id));
  const compras = await repo.listCompras().catch(() => []);
  // Combos: solo productos sin talles. Un combo no puede llevarse a sí mismo.
  const single = simple ? product.variants[0] : undefined;
  const [comboItems, comboGroups]: [ComboItem[], VariantGroup[]] = single
    ? await Promise.all([
        repo.listComboItems(single.id),
        variantGroups(repo).then((gs) => gs.filter((g) => !g.variants.some((v) => v.id === single.id))),
      ])
    : [[], []];
  const isCombo = comboItems.length > 0;

  const fotos = (
    <section className="rounded-lg border border-carbon/10 bg-white p-5">
      <h2 className="mb-4 font-display font-semibold text-xl">Fotos</h2>
      {product.images.length > 0 ? (
        <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {product.images.map((img, i) => (
            <figure key={img.id} className="space-y-2">
              <div className="relative aspect-square overflow-hidden rounded-md border border-carbon/10 bg-crudo-200">
                <Image src={img.url} alt={img.alt || product.name} fill sizes="200px" unoptimized className="object-cover" />
                {i === 0 && <span className="absolute left-1 top-1 rounded bg-cuero px-1.5 py-0.5 text-[10px] font-bold uppercase text-crudo">Principal</span>}
              </div>
              <ConfirmAction action={deleteImageAction.bind(null, img.id)} label="Quitar" className={btn.small} />
            </figure>
          ))}
        </div>
      ) : (
        <p className="mb-4 text-sm text-carbon-500">Todavía no tiene fotos. La primera que subas es la principal.</p>
      )}
      <ImageUploader action={uploadImageAction.bind(null, product.id)} />
    </section>
  );

  return (
    <>
      <Link href="/admin/productos" className="text-sm text-cuero hover:underline">← Productos</Link>
      <PageHeader
        title={product.name}
        description={product.is_demo ? "Producto ficticio de demostración." : undefined}
        actions={
          <div className="flex items-center gap-3">
            {product.is_demo && <DemoBadge />}
            {product.active && <Link href={`/producto/${product.slug}`} target="_blank" className={btn.small}>Ver en tienda ↗</Link>}
          </div>
        }
      />
      {sp.creado && (
        <p className="mb-4 rounded-md bg-campo/10 px-3 py-2 text-sm text-campo">✓ Producto creado. Sumale las fotos acá abajo (podés sacarlas con el celular).</p>
      )}

      <div className="space-y-6">
        {sp.creado && fotos}
        <section className="rounded-lg border border-carbon/10 bg-white p-5">
          <h2 className="mb-4 font-display font-semibold text-xl">Producto</h2>
          <ProductForm
            action={updateProductAction.bind(null, product.id)}
            categories={categories}
            product={product}
            variant={simple ? product.variants[0] : undefined}
            cost={simple && product.variants[0] ? costs[product.variants[0].id] : null}
            withPrice={simple}
            isCombo={isCombo}
            submitText="Guardar cambios"
          />
        </section>

        {!sp.creado && fotos}

        <ProductSuppliers variants={product.variants} offers={offers} suppliers={suppliers} costs={costs} compras={compras} />

        {single && <ComboPieces comboVariantId={single.id} items={comboItems} groups={comboGroups} />}

        {simple && !isCombo ? (
          <details className="rounded-lg border border-carbon/10 bg-white p-5">
            <summary className="cursor-pointer font-display font-semibold text-lg">¿Viene en talles o colores? (ej.: remera M y L)</summary>
            <p className="mb-3 mt-2 text-sm text-carbon-500">Solo para cosas como ropa. Si es una pieza única (un cuchillo, un mate), no hace falta. Para modelos distintos, mejor creá otro producto.</p>
            <ActionForm action={createVariantAction.bind(null, product.id)} resetOnSuccess>
              {product.variants[0] && (
                <>
                  <input type="hidden" name="first_variant_id" value={product.variants[0].id} />
                  <div className="mb-3 max-w-xs">
                    <label htmlFor="first_name" className="text-xs text-carbon-500">Talle / color del que ya cargaste *</label>
                    <input id="first_name" name="first_name" required placeholder="Ej.: L" className={field} />
                  </div>
                </>
              )}
              <p className="mb-1 text-xs font-semibold text-carbon-700">Nuevo talle / color</p>
              <VariantFields idPrefix="new" defaultPrice={product.variants[0]?.price} cost={product.variants[0] ? costs[product.variants[0].id] : null} />
              <div className="mt-3"><SubmitButton variant="secondary">+ Agregar talle / color</SubmitButton></div>
            </ActionForm>
          </details>
        ) : !simple ? (
          <section className="rounded-lg border border-carbon/10 bg-white p-5">
            <h2 className="font-display font-semibold text-xl">Talles / colores</h2>
            <p className="mb-4 text-sm text-carbon-500">Cada uno con su precio y stock.</p>
            <div className="space-y-3">
              {product.variants.map((v) => (
                <div key={v.id} className={`rounded-md border p-3 ${v.active ? "border-carbon/10" : "border-dashed border-carbon/20 bg-crudo-100"}`}>
                  <ActionForm action={updateVariantAction.bind(null, v.id)}>
                    <VariantFields variant={v} idPrefix={v.id} cost={costs[v.id]} />
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <SubmitButton variant="small">Guardar</SubmitButton>
                      <ConfirmAction action={deleteVariantAction.bind(null, v.id)} label="Eliminar" className={btn.small} />
                      <Link href={`/admin/movimientos?variante=${v.id}`} className="ml-auto text-xs text-cuero hover:underline">Ver movimientos</Link>
                    </div>
                  </ActionForm>
                </div>
              ))}
            </div>
            <details className="mt-4 rounded-md border border-cuero/30 bg-crudo-100 p-3">
              <summary className="cursor-pointer text-sm font-semibold">+ Agregar otro talle / color</summary>
              <ActionForm action={createVariantAction.bind(null, product.id)} resetOnSuccess className="mt-3">
                <VariantFields idPrefix="new" defaultPrice={product.variants[0]?.price} cost={product.variants[0] ? costs[product.variants[0].id] : null} />
                <div className="mt-2"><SubmitButton variant="secondary">Agregar</SubmitButton></div>
              </ActionForm>
            </details>
          </section>
        ) : null}

        {simple && product.variants[0] && !isCombo && (
          <details className="rounded-lg border border-carbon/10 bg-white p-5">
            <summary className="cursor-pointer text-sm text-carbon-700">Ajustar stock con motivo (rotura, pérdida, conteo…)</summary>
            <ActionForm action={adjustStockAction.bind(null, product.variants[0].id)} resetOnSuccess className="mt-3 flex flex-wrap items-end gap-2">
              <input name="qty" type="number" placeholder="-1 o +3" aria-label="Cantidad a sumar o restar" className="h-9 w-24 rounded-md border border-carbon/15 bg-white px-2 text-sm" />
              <input name="note" placeholder="Motivo (obligatorio)" aria-label="Motivo" className="h-9 min-w-48 flex-1 rounded-md border border-carbon/15 bg-white px-2 text-sm" />
              <SubmitButton variant="small">Registrar ajuste</SubmitButton>
            </ActionForm>
          </details>
        )}


        <section className="rounded-lg border border-punzo/30 bg-white p-5">
          <h2 className="font-display font-semibold text-xl">Eliminar producto</h2>
          <p className="mb-3 mt-1 text-sm text-carbon-700">Para dejar de venderlo sin perderlo, destildá “Publicado”. Eliminar es definitivo (los pedidos anteriores conservan sus datos).</p>
          <ConfirmAction action={deleteProductAction.bind(null, product.id)} label="Eliminar producto" confirmLabel="Sí, eliminar definitivamente" />
        </section>
      </div>
    </>
  );
}
