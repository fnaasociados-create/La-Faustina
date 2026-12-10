import Link from "next/link";
import { getAdminRepo } from "@/lib/data";
import { requireAdmin } from "@/lib/auth";
import { centsToInput, formatPrice } from "@/lib/format";
import { bulkStockAction, deleteDemoProductsAction } from "@/app/admin/actions";
import { PublishToggle } from "@/components/admin/publish-toggle";
import { PageHeader } from "@/components/admin/page-header";
import { ActionForm, SubmitButton } from "@/components/admin/action-form";
import { Badge, DemoBadge } from "@/components/ui/badges";
import { btn, field } from "@/components/ui/styles";

export const metadata = { title: "Productos" };

export default async function ProductosAdminPage({ searchParams }: PageProps<"/admin/productos">) {
  await requireAdmin();
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q : "";
  const repo = await getAdminRepo();
  const products = await repo.listProducts(q);
  const costs = await repo.getVariantCosts(products.flatMap((p) => p.variants.map((v) => v.id)));
  const demoCount = products.filter((p) => p.is_demo).length;

  return (
    <>
      <PageHeader
        title="Productos"
        description={`${products.length} productos`}
        actions={<Link href="/admin/productos/nuevo" className={btn.primary}>+ Nuevo producto</Link>}
      />
      {sp.eliminado && <p className="mb-4 rounded-md bg-campo/10 px-3 py-2 text-sm text-campo">✓ Producto eliminado.</p>}
      <form className="mb-4 flex gap-2">
        <input name="q" defaultValue={q} placeholder="Buscar producto" aria-label="Buscar producto" className={field} />
        <button className={btn.secondary}>Buscar</button>
      </form>

      {products.length === 0 ? (
        <p className="text-carbon-500">{q ? "No hay productos con ese nombre." : "Todavía no hay productos."}</p>
      ) : (
        <ActionForm action={bulkStockAction} className="space-y-3">
          <p className="text-sm text-carbon-500">Cambiá precio o stock acá mismo y tocá <strong>Guardar</strong>. Tocá <strong>Publicado / Oculto</strong> para mostrarlo u ocultarlo en la tienda. Para fotos, descripción o proveedores, tocá el nombre.</p>
          <div className="overflow-x-auto rounded-lg border border-carbon/10 bg-white">
            <table className="w-full min-w-[760px] text-sm">
              <thead className="bg-crudo-200/60 text-left text-xs uppercase tracking-wide text-carbon-500">
                <tr>
                  <th className="px-4 py-3">Producto</th>
                  <th className="px-4 py-3">Costo</th>
                  <th className="px-4 py-3">Precio $</th>
                  <th className="px-4 py-3">Ganancia</th>
                  <th className="px-4 py-3">Stock</th>
                  <th className="px-4 py-3">En la tienda</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-carbon/10">
                {products.flatMap((p) =>
                  (p.variants.length ? p.variants : [null]).map((v, idx) => {
                    const c = v ? costs[v.id] : undefined;
                    const gain = v && c ? v.price - c.cost : null;
                    return (
                      <tr key={v?.id ?? p.id} className={idx > 0 ? "bg-crudo-100/40" : "hover:bg-crudo-100"}>
                        <td className="px-4 py-2">
                          {idx === 0 ? (
                            <>
                              <Link href={`/admin/productos/${p.id}`} className="font-medium text-cuero hover:underline">{p.name}</Link>{" "}
                              {p.is_demo && <DemoBadge />}
                              <span className="block text-xs text-carbon-500">{p.category_name ?? "Sin categoría"}{v && p.variants.length > 1 ? ` · ${v.name}` : ""}</span>
                            </>
                          ) : (
                            <span className="pl-3 text-xs text-carbon-700">↳ {v?.name}</span>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-4 py-2 tabular-nums text-carbon-700">{c ? formatPrice(c.cost) : "—"}</td>
                        <td className="px-4 py-2">
                          {v ? (
                            <>
                              <input type="hidden" name="variant_id" value={v.id} />
                              <input type="hidden" name={`orig_${v.id}`} value={`${v.price}|${v.stock}`} />
                              <input name={`price_${v.id}`} defaultValue={centsToInput(v.price)} inputMode="decimal" aria-label={`Precio de ${p.name}`} className="h-9 w-28 rounded-md border border-carbon/15 bg-white px-2 text-sm tabular-nums" />
                            </>
                          ) : (
                            <Link href={`/admin/productos/${p.id}`} className="text-xs text-punzo hover:underline">Cargar precio</Link>
                          )}
                        </td>
                        <td className="px-4 py-2 tabular-nums">
                          {gain !== null && c ? (
                            <span className={gain < 0 ? "text-punzo" : "text-campo"}>
                              {formatPrice(gain)}{c.cost > 0 ? <span className="text-xs text-carbon-500"> ({String(Math.round((gain / c.cost) * 1000) / 10).replace(".", ",")} %)</span> : null}
                            </span>
                          ) : "—"}
                        </td>
                        <td className="px-4 py-2">
                          {v && <input name={`stock_${v.id}`} type="number" min={0} step={1} defaultValue={v.stock} aria-label={`Stock de ${p.name}`} className={`h-9 w-20 rounded-md border px-2 text-sm tabular-nums ${v.stock === 0 ? "border-punzo/50 text-punzo" : "border-carbon/15"}`} />}
                        </td>
                        <td className="space-x-1 px-4 py-2">
                          {idx === 0 && (
                            <PublishToggle productId={p.id} active={p.active} />
                          )}
                          {idx === 0 && p.featured && <Badge tone="warn">Destacado</Badge>}
                        </td>
                      </tr>
                    );
                  }),
                )}
              </tbody>
            </table>
          </div>
          <SubmitButton>Guardar precios y stock</SubmitButton>
        </ActionForm>
      )}

      {demoCount > 0 && (
        <section className="mt-10 rounded-lg border border-punzo/30 bg-white p-5">
          <h2 className="font-display font-semibold text-xl">Eliminar productos DEMO</h2>
          <p className="mt-1 text-sm text-carbon-700">
            Hay {demoCount} productos ficticios de prueba. Cuando carguen el catálogo real, bórrenlos todos juntos.
            Los pedidos de prueba se conservan (con el nombre del producto copiado).
          </p>
          <ActionForm action={deleteDemoProductsAction} className="mt-4 flex flex-wrap items-start gap-2">
            <input name="confirm" placeholder="Escribí ELIMINAR" className={`${field} max-w-48`} />
            <SubmitButton variant="danger">Eliminar productos DEMO</SubmitButton>
          </ActionForm>
        </section>
      )}
    </>
  );
}
