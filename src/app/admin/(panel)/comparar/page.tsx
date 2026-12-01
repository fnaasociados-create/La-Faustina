import Link from "next/link";
import { getAdminRepo } from "@/lib/data";
import { requireAdmin } from "@/lib/auth";
import { formatPrice } from "@/lib/format";
import { groupByVariant, parseWeights, recommend } from "@/lib/suppliers";
import { UnlinkedOffers } from "@/components/admin/unlinked-offers";
import { PageHeader } from "@/components/admin/page-header";
import { OfferComparison } from "@/components/admin/offer-comparison";
import { btn, field } from "@/components/ui/styles";

export const metadata = { title: "Comparar precios" };

export default async function CompararPage({ searchParams }: PageProps<"/admin/comparar">) {
  await requireAdmin();
  const sp = await searchParams;
  const categoria = typeof sp.categoria === "string" ? sp.categoria : "";
  const repo = await getAdminRepo();
  const [categories, products, offers, settings] = await Promise.all([
    repo.listCategories(),
    repo.listProducts(),
    repo.listOffers(categoria ? { categoryId: categoria } : {}),
    repo.getSettings(),
  ]);
  const weights = parseWeights(settings.reco_weights);
  const variantOptions = products.flatMap((p) => p.variants.map((v) => ({ id: v.id, product: p.name, variant: v.name })));
  const byVariant = groupByVariant(offers);
  const rows = products
    .filter((p) => !categoria || p.category_id === categoria)
    .flatMap((p) => p.variants.map((v) => ({ p, v, offers: byVariant.get(v.id) ?? [] })))
    .filter((r) => r.offers.length);
  const unlinked = byVariant.get("sin-vincular") ?? [];
  const withoutSupplier = products
    .filter((p) => !categoria || p.category_id === categoria)
    .flatMap((p) => p.variants.filter((v) => !byVariant.has(v.id)).map((v) => `${p.name} · ${v.name}`));

  return (
    <>
      <PageHeader
        title="Comparar precios"
        description="Por cada producto: todas las ofertas, cuál conviene (no solo por precio) y botón para sumarlo al pedido del proveedor."
        actions={
          <div className="flex gap-2">
            <Link href="/admin/proveedores" className={btn.small}>Proveedores</Link>
            <Link href="/admin/compras" className={btn.small}>Órdenes de compra</Link>
            <a href={`/admin/comparar/csv${categoria ? `?categoria=${categoria}` : ""}`} className={btn.small}>Descargar CSV</a>
          </div>
        }
      />
      <form className="mb-6 flex flex-wrap gap-2">
        <select name="categoria" defaultValue={categoria} className={`${field} max-w-xs`} aria-label="Categoría">
          <option value="">Todas las categorías</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <button className="rounded-md bg-cuero px-4 text-sm font-semibold text-crudo">Filtrar</button>
      </form>

      <div className="space-y-4">
        {rows.map(({ p, v, offers }) => (
          <section key={v.id} className="rounded-lg border border-carbon/10 bg-white p-5">
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-lg font-semibold">
                <Link href={`/admin/productos/${p.id}`} className="hover:text-cuero">{p.name}</Link>
                <span className="font-normal text-carbon-500"> · {v.name}</span>
              </h2>
              <span className="text-sm text-carbon-500">Nuestro precio: <span className="font-semibold text-carbon tabular-nums">{formatPrice(v.price)}</span></span>
            </div>
            <OfferComparison offers={offers} price={v.price} reco={recommend(offers, weights)} orderable />
          </section>
        ))}
        {!rows.length && <p className="rounded-lg border border-dashed border-carbon/20 bg-white p-8 text-center text-sm text-carbon-500">No hay ofertas cargadas para estos productos.</p>}

        {unlinked.length > 0 && !categoria && (
          <section className="rounded-lg border border-carbon/10 bg-white p-5">
            <h2 className="mb-1 text-lg font-semibold">Ofertas sin vincular</h2>
            <p className="mb-3 text-sm text-carbon-500">
              Productos que ofrecen los proveedores y todavía no están vinculados a nuestro catálogo. Si es el mismo producto con otro nombre,
              vinculalo; si es nuevo, creá un producto borrador (queda oculto en la tienda hasta que lo publiques).
            </p>
            <UnlinkedOffers offers={unlinked} variants={variantOptions} />
          </section>
        )}

        {withoutSupplier.length > 0 && (
          <details className="rounded-lg border border-carbon/10 bg-white p-5">
            <summary className="cursor-pointer text-sm font-medium">{withoutSupplier.length} variantes sin ningún proveedor cargado</summary>
            <ul className="mt-3 columns-1 text-sm text-carbon-700 sm:columns-2">
              {withoutSupplier.map((n) => <li key={n}>{n}</li>)}
            </ul>
          </details>
        )}
      </div>
    </>
  );
}
