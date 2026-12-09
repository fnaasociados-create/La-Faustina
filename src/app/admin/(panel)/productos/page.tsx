import Link from "next/link";
import { getAdminRepo } from "@/lib/data";
import { requireAdmin } from "@/lib/auth";
import { formatPrice } from "@/lib/format";
import { deleteDemoProductsAction } from "@/app/admin/actions";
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
        <input name="q" defaultValue={q} placeholder="Buscar por nombre" className={field} />
        <button className="rounded-md bg-cuero px-4 text-sm font-semibold text-crudo">Buscar</button>
      </form>
      <div className="overflow-x-auto rounded-lg border border-carbon/10 bg-white">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="bg-crudo-200/60 text-left text-xs uppercase tracking-wide text-carbon-500">
            <tr>
              <th className="px-4 py-3">Producto</th>
              <th className="px-4 py-3">Categoría</th>
              <th className="px-4 py-3">Costo</th>
              <th className="px-4 py-3">Ganancia</th>
              <th className="px-4 py-3">Precio</th>
              <th className="px-4 py-3 text-right">Stock total</th>
              <th className="px-4 py-3">Estado</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-carbon/10">
            {products.map((p) => {
              const prices = p.variants.map((v) => v.price);
              const first = p.variants[0];
              const stock = p.variants.filter((v) => v.active).reduce((s, v) => s + v.stock, 0);
              return (
                <tr key={p.id} className="hover:bg-crudo-100">
                  <td className="px-4 py-3">
                    <Link href={`/admin/productos/${p.id}`} className="font-medium text-cuero hover:underline">{p.name}</Link>{" "}
                    {p.is_demo && <DemoBadge />}
                    <span className="block text-xs text-carbon-500">{p.variants.length} variante{p.variants.length === 1 ? "" : "s"}</span>
                  </td>
                  <td className="px-4 py-3 text-carbon-700">{p.category_name ?? "—"}</td>
                  <td className="px-4 py-3 tabular-nums text-carbon-700">{first && costs[first.id] ? formatPrice(costs[first.id].cost) : "—"}</td>
                  <td className="px-4 py-3 tabular-nums text-carbon-700">
                    {first && costs[first.id] ? (
                      <>
                        {costs[first.id].margin_pct !== null ? `${String(costs[first.id].margin_pct).replace(".", ",")} %` : ""}
                        <span className="block text-xs text-campo">{formatPrice(first.price - costs[first.id].cost)}</span>
                      </>
                    ) : "—"}
                  </td>
                  <td className="px-4 py-3 tabular-nums font-semibold">
                    {prices.length ? (Math.min(...prices) === Math.max(...prices) ? formatPrice(prices[0]) : `${formatPrice(Math.min(...prices))} – ${formatPrice(Math.max(...prices))}`) : "—"}
                  </td>
                  <td className={`px-4 py-3 text-right tabular-nums ${stock === 0 ? "font-semibold text-punzo" : ""}`}>{stock}</td>
                  <td className="space-x-1 px-4 py-3">
                    {p.active ? <Badge tone="ok">Publicado</Badge> : <Badge>Oculto</Badge>}
                    {p.featured && <Badge tone="warn">Destacado</Badge>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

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
