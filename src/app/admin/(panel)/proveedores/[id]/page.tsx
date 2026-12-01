import Link from "next/link";
import { notFound } from "next/navigation";
import { getAdminRepo } from "@/lib/data";
import { requireAdmin } from "@/lib/auth";
import { formatDateTime, formatPrice } from "@/lib/format";
import { variantGroups } from "@/lib/admin-options";
import {
  createClaimAction,
  createOfferAction,
  createPurchaseOrderAction,
  deleteOfferAction,
  deleteSupplierAction,
  deleteSupplierImageAction,
  resolveClaimAction,
  updateOfferAction,
  updateSupplierAction,
  uploadSupplierImageAction,
} from "@/app/admin/actions";
import Image from "next/image";
import { ImageUploader } from "@/components/admin/image-uploader";
import { POTable } from "@/components/admin/po-table";
import { Badge } from "@/components/ui/badges";
import { field } from "@/components/ui/styles";
import { centsToInput } from "@/lib/format";
import { PageHeader } from "@/components/admin/page-header";
import { ActionForm, ConfirmAction, SubmitButton } from "@/components/admin/action-form";
import { SupplierFields } from "@/components/admin/supplier-fields";
import { OfferFields } from "@/components/admin/offer-fields";
import { OfferComparison } from "@/components/admin/offer-comparison";
import { btn } from "@/components/ui/styles";

export const metadata = { title: "Proveedor" };

export default async function ProveedorPage({ params, searchParams }: PageProps<"/admin/proveedores/[id]">) {
  await requireAdmin();
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const repo = await getAdminRepo();
  const [supplier, groups] = await Promise.all([repo.getSupplier(id), variantGroups(repo)]);
  if (!supplier) notFound();
  const offerName = new Map(supplier.offers.map((o) => [o.id, o.product_name ? `${o.product_name} · ${o.variant_name}` : o.description || "Sin vincular"]));
  const wa = supplier.whatsapp.replace(/\D/g, "");

  return (
    <>
      <Link href="/admin/proveedores" className="text-sm text-cuero hover:underline">← Proveedores</Link>
      <PageHeader
        title={supplier.name}
        description={[supplier.city, supplier.province].filter(Boolean).join(", ") || undefined}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Badge>{supplier.kind[0].toUpperCase() + supplier.kind.slice(1)}</Badge>
            {wa && <a href={`https://wa.me/${wa}`} target="_blank" rel="noreferrer" className={btn.small}>Escribir por WhatsApp ↗</a>}
            <ActionForm action={createPurchaseOrderAction}>
              <input type="hidden" name="supplier_id" value={supplier.id} />
              <SubmitButton variant="small">+ Orden de compra</SubmitButton>
            </ActionForm>
          </div>
        }
      />
      {(supplier.shipping_cost !== null || supplier.commercial_terms || supplier.warranty || supplier.payment_terms) && (
        <dl className="mb-6 grid gap-3 rounded-lg border border-carbon/10 bg-white p-4 text-sm sm:grid-cols-2">
          {supplier.payment_terms && <div><dt className="text-xs text-carbon-500">Forma de pago</dt><dd>{supplier.payment_terms}</dd></div>}
          {supplier.shipping_cost !== null && <div><dt className="text-xs text-carbon-500">Envío por pedido</dt><dd>{formatPrice(supplier.shipping_cost)}{centsToInput(supplier.shipping_cost) === "0" ? " (gratis)" : ""}</dd></div>}
          {supplier.commercial_terms && <div><dt className="text-xs text-carbon-500">Condiciones comerciales</dt><dd className="whitespace-pre-line">{supplier.commercial_terms}</dd></div>}
          {supplier.warranty && <div><dt className="text-xs text-carbon-500">Garantía y cambios</dt><dd className="whitespace-pre-line">{supplier.warranty}</dd></div>}
        </dl>
      )}
      {sp.creado && <p className="mb-4 rounded-md bg-campo/10 px-3 py-2 text-sm text-campo">✓ Proveedor creado. Ahora cargá los productos que te ofrece y sus costos.</p>}

      <div className="space-y-6">
        <section className="rounded-lg border border-carbon/10 bg-white p-5">
          <h2 className="mb-1 text-xl font-semibold">Productos que ofrece</h2>
          <p className="mb-4 text-sm text-carbon-500">El margen se calcula contra nuestro precio de venta actual. En rojo, márgenes menores al 30 %.</p>
          {supplier.offers.length ? <OfferComparison offers={supplier.offers} price={null} showVariant orderable /> : <p className="text-sm text-carbon-500">Todavía no cargaste productos de este proveedor.</p>}
        </section>

        {supplier.offers.length > 0 && (
          <section className="rounded-lg border border-carbon/10 bg-white p-5">
            <h2 className="mb-4 text-xl font-semibold">Editar ofertas</h2>
            <div className="space-y-3">
              {supplier.offers.map((o) => (
                <details key={o.id} className="rounded-md border border-carbon/10 p-3">
                  <summary className="cursor-pointer text-sm font-medium">
                    {offerName.get(o.id)} · <span className="tabular-nums">{formatPrice(o.cost)}</span>
                  </summary>
                  <ActionForm action={updateOfferAction.bind(null, o.id)} className="mt-3">
                    <OfferFields offer={o} idPrefix={o.id} supplierId={supplier.id} variantGroups={groups} />
                    <div className="mt-3 flex flex-wrap gap-2">
                      <SubmitButton variant="small">Guardar</SubmitButton>
                      <ConfirmAction action={deleteOfferAction.bind(null, o.id)} label="Eliminar" className={btn.small} />
                    </div>
                  </ActionForm>
                </details>
              ))}
            </div>
          </section>
        )}

        <section className="rounded-lg border border-carbon/10 bg-white p-5">
          <h2 className="mb-1 text-xl font-semibold">Fotos y muestras</h2>
          <p className="mb-4 text-sm text-carbon-500">Fotos de las muestras para comparar terminaciones. Privadas: solo las ven los socios.</p>
          {supplier.images.length > 0 && (
            <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {supplier.images.map((img) => (
                <figure key={img.id} className="space-y-1">
                  <div className="relative aspect-square overflow-hidden rounded-md bg-crudo-200">
                    {img.url && <Image src={img.url} alt={img.caption || supplier.name} fill sizes="200px" unoptimized className="object-cover" />}
                  </div>
                  <figcaption className="text-xs text-carbon-500">
                    {img.caption || "Sin descripción"}
                    {img.offer_id && offerName.get(img.offer_id) ? ` · ${offerName.get(img.offer_id)}` : ""}
                  </figcaption>
                  <ConfirmAction action={deleteSupplierImageAction.bind(null, img.id)} label="Quitar" className={btn.small} />
                </figure>
              ))}
            </div>
          )}
          <ImageUploader action={uploadSupplierImageAction.bind(null, supplier.id)} />
        </section>

        <section className="rounded-lg border border-carbon/10 bg-white p-5">
          <h2 className="mb-3 text-xl font-semibold">Órdenes de compra</h2>
          <POTable orders={supplier.purchase_orders} showSupplier={false} />
        </section>

        <section className="rounded-lg border border-carbon/10 bg-white p-5">
          <h2 className="mb-1 text-xl font-semibold">Reclamos de calidad</h2>
          <p className="mb-4 text-sm text-carbon-500">Los reclamos bajan el puntaje de recomendación de las ofertas de este proveedor.</p>
          {supplier.claims.length > 0 && (
            <ul className="mb-4 divide-y divide-carbon/[0.06]">
              {supplier.claims.map((c) => (
                <li key={c.id} className="py-3 text-sm">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p>
                      <Badge tone={c.status === "abierto" ? "danger" : "ok"}>{c.status === "abierto" ? "Abierto" : "Resuelto"}</Badge>{" "}
                      {c.reason} · {c.qty} u.{c.offer_id && offerName.get(c.offer_id) ? ` · ${offerName.get(c.offer_id)}` : ""}
                    </p>
                    <span className="text-xs text-carbon-500">{formatDateTime(c.created_at)}{c.actor_email ? ` · ${c.actor_email}` : ""}</span>
                  </div>
                  {c.status === "resuelto" ? (
                    <p className="mt-1 text-carbon-500">Resolución: {c.resolution}</p>
                  ) : (
                    <ActionForm action={resolveClaimAction.bind(null, c.id)} className="mt-2 flex flex-wrap gap-2">
                      <input name="resolution" placeholder="Cómo se resolvió (cambio, nota de crédito, etc.)" className={`${field} max-w-md`} />
                      <SubmitButton variant="small">Marcar resuelto</SubmitButton>
                    </ActionForm>
                  )}
                </li>
              ))}
            </ul>
          )}
          <details className="rounded-md border border-carbon/10 p-3">
            <summary className="cursor-pointer text-sm font-medium">+ Registrar reclamo</summary>
            <ActionForm action={createClaimAction} resetOnSuccess className="mt-3 grid gap-2 sm:grid-cols-[2fr_1fr_0.6fr]">
              <input type="hidden" name="supplier_id" value={supplier.id} />
              <input name="reason" required placeholder="Qué pasó (ej.: virolas flojas, cuero manchado)" className={field} aria-label="Motivo" />
              <select name="offer_id" className={field} aria-label="Producto" defaultValue="">
                <option value="">Producto (opcional)</option>
                {supplier.offers.map((o) => <option key={o.id} value={o.id}>{offerName.get(o.id)}</option>)}
              </select>
              <input name="qty" type="number" min={1} defaultValue={1} className={field} aria-label="Cantidad" />
              <div className="sm:col-span-3"><SubmitButton variant="secondary">Registrar</SubmitButton></div>
            </ActionForm>
          </details>
        </section>

        <section className="rounded-lg border border-cuero/30 bg-crudo-100 p-5">
          <h2 className="mb-4 text-xl font-semibold">Agregar producto de este proveedor</h2>
          <ActionForm action={createOfferAction} resetOnSuccess>
            <OfferFields idPrefix="new" supplierId={supplier.id} variantGroups={groups} />
            <div className="mt-3"><SubmitButton variant="secondary">+ Agregar</SubmitButton></div>
          </ActionForm>
        </section>

        <section className="rounded-lg border border-carbon/10 bg-white p-5">
          <h2 className="mb-4 text-xl font-semibold">Datos del proveedor</h2>
          <ActionForm action={updateSupplierAction.bind(null, supplier.id)} className="space-y-4">
            <SupplierFields s={supplier} />
            <SubmitButton>Guardar cambios</SubmitButton>
          </ActionForm>
        </section>

        {supplier.history.length > 0 && (
          <section className="rounded-lg border border-carbon/10 bg-white p-5">
            <h2 className="mb-3 text-xl font-semibold">Historial de costos</h2>
            <ul className="divide-y divide-carbon/[0.06] text-sm">
              {supplier.history.map((h) => (
                <li key={h.id} className="flex flex-wrap justify-between gap-2 py-2">
                  <span>{offerName.get(h.offer_id) ?? "Oferta"}</span>
                  <span className="tabular-nums">{formatPrice(h.cost)} <span className="text-xs text-carbon-500">· {formatDateTime(h.recorded_at)}{h.actor_email ? ` · ${h.actor_email}` : ""}</span></span>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="rounded-lg border border-punzo/30 bg-white p-5">
          <h2 className="text-xl font-semibold">Eliminar proveedor</h2>
          <p className="mb-3 mt-1 text-sm text-carbon-700">Para dejar de usarlo sin perder el historial, destildá “Proveedor activo”. Eliminar borra también sus ofertas e historial.</p>
          <ConfirmAction action={deleteSupplierAction.bind(null, supplier.id)} label="Eliminar proveedor" confirmLabel="Sí, eliminar definitivamente" />
        </section>
      </div>
    </>
  );
}
