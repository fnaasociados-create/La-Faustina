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
import { VariantFields } from "@/components/admin/variant-fields";
import { ActionForm, ConfirmAction, SubmitButton } from "@/components/admin/action-form";
import { ImageUploader } from "@/components/admin/image-uploader";
import { DemoBadge } from "@/components/ui/badges";
import { btn } from "@/components/ui/styles";
import { OfferComparison } from "@/components/admin/offer-comparison";
import { OfferFields } from "@/components/admin/offer-fields";
import { adjustStockAction, createOfferAction } from "@/app/admin/actions";
import { groupByVariant, parseWeights, recommend } from "@/lib/suppliers";
import { formatPrice } from "@/lib/format";

export const metadata = { title: "Editar producto" };

export default async function EditarProductoPage({ params, searchParams }: PageProps<"/admin/productos/[id]">) {
  await requireAdmin();
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const repo = await getAdminRepo();
  const [product, categories, offers, suppliers, settings] = await Promise.all([
    repo.getProduct(id),
    repo.listCategories(),
    repo.listOffers({ productId: id }),
    repo.listSuppliers(),
    repo.getSettings(),
  ]);
  const weights = parseWeights(settings.reco_weights);
  if (!product) notFound();
  const offersByVariant = groupByVariant(offers);
  const supplierOptions = suppliers.filter((s) => s.active).map((s) => ({ id: s.id, name: s.name }));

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
        <p className="mb-4 rounded-md bg-campo/10 px-3 py-2 text-sm text-campo">✓ Producto creado. Ahora cargá al menos una variante con precio y stock.</p>
      )}

      <div className="space-y-6">
        <section className="rounded-lg border border-carbon/10 bg-white p-5">
          <h2 className="mb-4 font-display font-semibold text-xl">Datos del producto</h2>
          <ProductForm action={updateProductAction.bind(null, product.id)} categories={categories} product={product} submitText="Guardar cambios" />
        </section>

        <section className="rounded-lg border border-carbon/10 bg-white p-5">
          <h2 className="font-display font-semibold text-xl">Variantes, precios y stock</h2>
          <p className="mb-4 text-sm text-carbon-500">Cada variante tiene su propio precio y stock (ej.: tamaños, colores o talles). Si el producto es único, cargá una sola variante llamada “Único”.</p>
          {product.variants.length === 0 && (
            <p className="mb-4 rounded-md bg-suela/15 p-3 text-sm text-cuero-800">Este producto todavía no tiene variantes: no se puede comprar.</p>
          )}
          <div className="space-y-3">
            {product.variants.map((v) => (
              <div key={v.id} className={`rounded-md border p-3 ${v.active ? "border-carbon/10" : "border-dashed border-carbon/20 bg-crudo-100"}`}>
                <ActionForm action={updateVariantAction.bind(null, v.id)}>
                  <VariantFields variant={v} idPrefix={v.id} />
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <SubmitButton variant="small">Guardar variante</SubmitButton>
                    <ConfirmAction action={deleteVariantAction.bind(null, v.id)} label="Eliminar" className={btn.small} />
                    <Link href={`/admin/movimientos?variante=${v.id}`} className="ml-auto text-xs text-cuero hover:underline">Ver movimientos</Link>
                  </div>
                </ActionForm>
                <details className="mt-2">
                  <summary className="cursor-pointer text-xs text-carbon-500">Ajustar stock con motivo (rotura, pérdida, conteo…)</summary>
                  <ActionForm action={adjustStockAction.bind(null, v.id)} resetOnSuccess className="mt-2 flex flex-wrap items-end gap-2">
                    <input name="qty" type="number" placeholder="-1 o +3" aria-label="Cantidad a sumar o restar" className="h-9 w-24 rounded-md border border-carbon/15 bg-white px-2 text-sm" />
                    <input name="note" placeholder="Motivo (obligatorio)" aria-label="Motivo" className="h-9 min-w-48 flex-1 rounded-md border border-carbon/15 bg-white px-2 text-sm" />
                    <SubmitButton variant="small">Registrar ajuste</SubmitButton>
                  </ActionForm>
                </details>
              </div>
            ))}
          </div>
          <div className="mt-5 rounded-md border border-cuero/30 bg-crudo-100 p-3">
            <p className="mb-2 text-sm font-semibold">Agregar variante</p>
            <ActionForm action={createVariantAction.bind(null, product.id)} resetOnSuccess>
              <VariantFields idPrefix="new" />
              <div className="mt-2"><SubmitButton variant="secondary">+ Agregar variante</SubmitButton></div>
            </ActionForm>
          </div>
        </section>

        <section className="rounded-lg border border-carbon/10 bg-white p-5">
          <h2 className="text-xl font-semibold">Proveedores y costos</h2>
          <p className="mb-4 text-sm text-carbon-500">Comparación de quién nos vende cada variante. Información privada, no se muestra en la tienda.</p>
          {product.variants.length === 0 && <p className="text-sm text-carbon-500">Primero cargá una variante.</p>}
          <div className="space-y-6">
            {product.variants.map((v) => {
              const list = offersByVariant.get(v.id) ?? [];
              return (
                <div key={v.id}>
                  <p className="mb-2 text-sm font-medium">{v.name} <span className="font-normal text-carbon-500">· precio de venta {formatPrice(v.price)}</span></p>
                  {list.length ? <OfferComparison offers={list} price={v.price} reco={recommend(list, weights)} orderable /> : <p className="text-sm text-carbon-500">Sin proveedores cargados.</p>}
                </div>
              );
            })}
          </div>
          {product.variants.length > 0 && (
            <details className="mt-5 rounded-md border border-cuero/30 bg-crudo-100 p-3">
              <summary className="cursor-pointer text-sm font-semibold">+ Agregar oferta de un proveedor</summary>
              {supplierOptions.length ? (
                <ActionForm action={createOfferAction} resetOnSuccess className="mt-3">
                  <OfferFields
                    idPrefix="prod-offer"
                    suppliers={supplierOptions}
                    variantGroups={[{ product: product.name, variants: product.variants.map((v) => ({ id: v.id, name: v.name })) }]}
                    variantId={product.variants[0].id}
                  />
                  <div className="mt-3"><SubmitButton variant="secondary">Agregar oferta</SubmitButton></div>
                </ActionForm>
              ) : (
                <p className="mt-2 text-sm text-carbon-500">Primero cargá un proveedor en <Link href="/admin/proveedores" className="text-cuero underline">Proveedores</Link>.</p>
              )}
            </details>
          )}
        </section>

        <section className="rounded-lg border border-carbon/10 bg-white p-5">
          <h2 className="mb-4 font-display font-semibold text-xl">Imágenes</h2>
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
            <p className="mb-4 text-sm text-carbon-500">Sin imágenes. La tienda muestra un marcador “Foto próximamente”.</p>
          )}
          <ImageUploader action={uploadImageAction.bind(null, product.id)} />
        </section>

        <section className="rounded-lg border border-punzo/30 bg-white p-5">
          <h2 className="font-display font-semibold text-xl">Eliminar producto</h2>
          <p className="mb-3 mt-1 text-sm text-carbon-700">Para dejar de venderlo sin perderlo, destildá “Publicado”. Eliminar es definitivo (los pedidos anteriores conservan sus datos).</p>
          <ConfirmAction action={deleteProductAction.bind(null, product.id)} label="Eliminar producto" confirmLabel="Sí, eliminar definitivamente" />
        </section>
      </div>
    </>
  );
}
