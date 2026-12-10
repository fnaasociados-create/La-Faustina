import Link from "next/link";
import { notFound } from "next/navigation";
import { getAdminRepo } from "@/lib/data";
import { requireAdmin } from "@/lib/auth";
import { formatDateTime, formatPrice } from "@/lib/format";
import {
  createClaimAction,
  addSupplierProductAction,
  deleteOfferAction,
  updateProductSupplierAction,
  deleteSupplierAction,
  deleteSupplierImageAction,
  resolveClaimAction,
  updateSupplierAction,
  uploadSupplierImageAction,
} from "@/app/admin/actions";
import Image from "next/image";
import { ImageUploader } from "@/components/admin/image-uploader";
import { Badge } from "@/components/ui/badges";
import { field } from "@/components/ui/styles";
import { centsToInput } from "@/lib/format";
import { PageHeader } from "@/components/admin/page-header";
import { ActionForm, ConfirmAction, SubmitButton } from "@/components/admin/action-form";
import { SupplierFields } from "@/components/admin/supplier-fields";
import { SupplierProductFields } from "@/components/admin/supplier-product-form";
import { OfferInputs } from "@/components/admin/product-suppliers";
import { btn } from "@/components/ui/styles";

export const metadata = { title: "Proveedor" };

export default async function ProveedorPage({ params, searchParams }: PageProps<"/admin/proveedores/[id]">) {
  await requireAdmin();
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const repo = await getAdminRepo();
  const [supplier, products, categories] = await Promise.all([repo.getSupplier(id), repo.listProducts(), repo.listCategories()]);
  if (!supplier) notFound();
  // Nuestros productos agrupados por categoría, para elegir "qué es para nosotros".
  const byCat = new Map<string, { id: string; label: string }[]>();
  for (const p of products) {
    const key = p.category_name ?? "Sin categoría";
    for (const v of p.variants) byCat.set(key, [...(byCat.get(key) ?? []), { id: v.id, label: p.variants.length > 1 ? `${p.name} · ${v.name}` : p.name }]);
  }
  const productGroups = [...byCat.entries()].sort(([a], [b]) => a.localeCompare(b, "es")).map(([category, options]) => ({ category, options }));
  const offerName = new Map(supplier.offers.map((o) => [o.id, o.description || (o.product_name ? `${o.product_name} · ${o.variant_name}` : "Sin vincular")]));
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
            {wa && <a href={`https://wa.me/${wa.startsWith("54") ? wa : `549${wa}`}`} target="_blank" rel="noreferrer" className={btn.primary}>Escribir por WhatsApp ↗</a>}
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
        <details className="rounded-lg border border-cuero/30 bg-crudo-100 p-5" open={supplier.offers.length === 0}>
          <summary className="cursor-pointer text-xl font-semibold">+ Agregar producto de este proveedor</summary>
          <p className="mb-4 text-sm text-carbon-500">Cómo lo llama él y qué es para nosotros. Si todavía no lo tenemos, lo creás acá mismo (con su categoría).</p>
          <ActionForm action={addSupplierProductAction.bind(null, supplier.id)} resetOnSuccess key={supplier.offers.length} className="space-y-3">
            <SupplierProductFields groups={productGroups} categories={categories.map((c) => ({ id: c.id, name: c.name }))} />
            <SubmitButton>+ Agregar</SubmitButton>
          </ActionForm>
        </details>

        <section className="rounded-lg border border-carbon/10 bg-white p-5">
          <h2 className="mb-4 text-xl font-semibold">Lo que nos vende</h2>
          {supplier.offers.length === 0 ? (
            <p className="text-sm text-carbon-500">Todavía no cargaste productos de este proveedor.</p>
          ) : (
            <ul className="divide-y divide-carbon/5">
              {supplier.offers.map((o) => {
                const gain = o.variant_price !== null ? o.variant_price - o.cost : null;
                return (
                  <li key={o.id} className="py-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="font-medium">
                          {o.description || "—"} <span className="text-carbon-500">→</span>{" "}
                          {o.product_id ? (
                            <Link href={`/admin/productos/${o.product_id}`} className="text-cuero hover:underline">
                              {o.product_name}{o.variant_name && o.variant_name !== "Único" ? ` · ${o.variant_name}` : ""}
                            </Link>
                          ) : (
                            <span className="text-punzo">sin vincular</span>
                          )}
                        </p>
                        <p className="text-xs text-carbon-500">
                          {o.quality ? "★".repeat(o.quality) + "☆".repeat(5 - o.quality) : "Sin calificar"} · {o.active ? "Tiene stock" : "Sin stock"}
                          {o.notes ? ` · ${o.notes}` : ""}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-semibold tabular-nums">{formatPrice(o.cost)}</p>
                        {gain !== null && (
                          <p className={`text-xs tabular-nums ${gain < 0 ? "text-punzo" : "text-campo"}`}>
                            Vendemos a {formatPrice(o.variant_price!)} · ganamos {formatPrice(gain)}
                          </p>
                        )}
                      </div>
                    </div>
                    <details className="mt-1">
                      <summary className="cursor-pointer text-xs text-cuero">Editar</summary>
                      <ActionForm action={updateProductSupplierAction.bind(null, o.id, supplier.id)} className="mt-2 space-y-2">
                        <div>
                          <label htmlFor={`${o.id}-var`} className="text-xs text-carbon-500">Para nosotros es</label>
                          <select id={`${o.id}-var`} name="variant_id" defaultValue={o.variant_id ?? ""} className={field}>
                            {productGroups.map((g) => (
                              <optgroup key={g.category} label={g.category}>
                                {g.options.map((op) => <option key={op.id} value={op.id}>{op.label}</option>)}
                              </optgroup>
                            ))}
                          </select>
                        </div>
                        <OfferInputs idPrefix={o.id} offer={o} />
                        <div className="flex flex-wrap gap-2">
                          <SubmitButton variant="small">Guardar</SubmitButton>
                          <ConfirmAction action={deleteOfferAction.bind(null, o.id)} label="Quitar" className={btn.small} />
                        </div>
                      </ActionForm>
                    </details>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <details className="rounded-lg border border-carbon/10 bg-white p-5">
          <summary className="cursor-pointer text-lg font-semibold">Fotos y muestras</summary>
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
        </details>


        <details className="rounded-lg border border-carbon/10 bg-white p-5">
          <summary className="cursor-pointer text-lg font-semibold">Reclamos de calidad</summary>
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
        </details>

        <details className="rounded-lg border border-carbon/10 bg-white p-5">
          <summary className="cursor-pointer text-lg font-semibold">Editar datos del proveedor</summary>
          <ActionForm action={updateSupplierAction.bind(null, supplier.id)} className="space-y-4">
            <SupplierFields s={supplier} />
            <SubmitButton>Guardar cambios</SubmitButton>
          </ActionForm>
        </details>

        {supplier.history.length > 0 && (
          <details className="rounded-lg border border-carbon/10 bg-white p-5">
            <summary className="cursor-pointer text-lg font-semibold">Historial de costos</summary>
            <ul className="divide-y divide-carbon/[0.06] text-sm">
              {supplier.history.map((h) => (
                <li key={h.id} className="flex flex-wrap justify-between gap-2 py-2">
                  <span>{offerName.get(h.offer_id) ?? "Oferta"}</span>
                  <span className="tabular-nums">{formatPrice(h.cost)} <span className="text-xs text-carbon-500">· {formatDateTime(h.recorded_at)}{h.actor_email ? ` · ${h.actor_email}` : ""}</span></span>
                </li>
              ))}
            </ul>
          </details>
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
