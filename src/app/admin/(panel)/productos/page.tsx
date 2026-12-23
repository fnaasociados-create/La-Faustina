import Image from "next/image";
import Link from "next/link";
import { getAdminRepo } from "@/lib/data";
import { requireAdmin } from "@/lib/auth";
import { formatPrice } from "@/lib/format";
import { bulkStockAction, deleteDemoProductsAction } from "@/app/admin/actions";
import { PublishToggle } from "@/components/admin/publish-toggle";
import { ListPriceCells } from "@/components/admin/list-price-cells";
import { PageHeader } from "@/components/admin/page-header";
import { ActionForm, SubmitButton } from "@/components/admin/action-form";
import { Badge, DemoBadge } from "@/components/ui/badges";
import { btn, field } from "@/components/ui/styles";
import type { VariantCost } from "@/lib/data/types";

export const metadata = { title: "Productos" };

type Repo = Awaited<ReturnType<typeof getAdminRepo>>;
type Products = Awaited<ReturnType<Repo["listProducts"]>>;
type Offers = Awaited<ReturnType<Repo["listOffers"]>>;

const pct = (n: number) => `${(Math.round(n * 10) / 10).toString().replace(".", ",")} %`;

/**
 * Productos en una sola pantalla, con dos formas de verlos:
 * Fotos (como en la tienda, con ganancia y stock) y Precios y stock (para cambiar varios juntos).
 */
export default async function ProductosAdminPage({ searchParams }: PageProps<"/admin/productos">) {
  await requireAdmin();
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q : "";
  const vista = sp.vista === "lista" ? "lista" : "fotos";
  const repo = await getAdminRepo();
  const products = await repo.listProducts(q);
  const costs = await repo.getVariantCosts(products.flatMap((p) => p.variants.map((v) => v.id)));
  const offers = vista === "fotos" ? await repo.listOffers().catch(() => []) : [];
  const demoCount = products.filter((p) => p.is_demo).length;
  const href = (v: string) => `/admin/productos?vista=${v}${q ? `&q=${encodeURIComponent(q)}` : ""}`;

  return (
    <>
      <PageHeader
        title="Productos"
        description={`${products.length} producto${products.length === 1 ? "" : "s"}${q ? " con esa búsqueda" : ""}`}
        actions={<Link href="/admin/productos/nuevo" className={btn.primary}>+ Nuevo producto</Link>}
      />
      {sp.eliminado && <p className="mb-4 rounded-md bg-campo/10 px-3 py-2 text-sm text-campo">Producto eliminado.</p>}

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <form className="flex min-w-0 flex-1 gap-2">
          <input type="hidden" name="vista" value={vista} />
          <input name="q" type="search" defaultValue={q} placeholder="Buscar producto" aria-label="Buscar producto" className={field} />
          <button className={btn.secondary}>Buscar</button>
        </form>
        <nav aria-label="Cómo verlos" className="flex rounded-[5px] border border-carbon/20 p-0.5 text-sm">
          {[
            ["fotos", "Fotos"],
            ["lista", "Precios y stock"],
          ].map(([v, l]) => (
            <Link
              key={v}
              href={href(v)}
              aria-current={vista === v ? "page" : undefined}
              className={`rounded-[4px] px-3 py-2 ${vista === v ? "bg-cuero font-semibold text-crudo-100" : "text-carbon-700"}`}
            >
              {l}
            </Link>
          ))}
        </nav>
      </div>

      {products.length === 0 ? (
        <p className="text-carbon-500">{q ? "No hay productos con ese nombre." : "Todavía no hay productos."}</p>
      ) : vista === "fotos" ? (
        <Fotos products={products} costs={costs} offers={offers} />
      ) : (
        <Lista products={products} costs={costs} />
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

/** Para cambiar precio y stock de varios productos y guardar una sola vez. */
function Lista({ products, costs }: { products: Products; costs: Record<string, VariantCost> }) {
  return (
    <ActionForm action={bulkStockAction} className="space-y-3">
      <p className="text-sm text-carbon-500">Cambiá el %, el precio o el stock y tocá Guardar. Para fotos, descripción o proveedores, tocá el nombre.</p>
      <ul className="space-y-2">
        {products.map((p) => (
          <li key={p.id} className="rounded-lg border border-carbon/10 bg-white p-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <span className="min-w-0">
                <Link href={`/admin/productos/${p.id}`} className="font-medium text-cuero hover:underline">{p.name}</Link>{" "}
                {p.is_demo && <DemoBadge />}
                <span className="block text-xs text-carbon-500">{p.category_name ?? "Sin categoría"}</span>
              </span>
              <span className="flex items-center gap-1">
                {p.featured && <Badge tone="warn">Destacado</Badge>}
                <PublishToggle productId={p.id} active={p.active} />
              </span>
            </div>
            {p.variants.length === 0 ? (
              <Link href={`/admin/productos/${p.id}`} className="mt-2 inline-block text-xs text-punzo hover:underline">Cargar precio</Link>
            ) : (
              p.variants.map((v) => {
                const c = costs[v.id];
                return (
                  <div key={v.id} className="mt-2 flex flex-wrap items-end gap-x-4 gap-y-2 border-t border-carbon/10 pt-2">
                    {p.variants.length > 1 && <span className="w-full text-xs font-semibold text-carbon-700">{v.name}</span>}
                    <input type="hidden" name="variant_id" value={v.id} />
                    <input type="hidden" name={`orig_${v.id}`} value={`${v.price}|${v.stock}`} />
                    <div>
                      <span className="block text-[11px] uppercase tracking-wide text-carbon-500">Costo</span>
                      <span className="flex h-10 items-center whitespace-nowrap text-sm tabular-nums text-carbon-700">{c ? formatPrice(c.cost) : "—"}</span>
                    </div>
                    <ListPriceCells variantId={v.id} name={p.name} price={v.price} cost={c?.cost ?? null} />
                    <div>
                      <label htmlFor={`stock_${v.id}`} className="block text-[11px] uppercase tracking-wide text-carbon-500">Stock</label>
                      <input
                        id={`stock_${v.id}`}
                        name={`stock_${v.id}`}
                        type="number"
                        inputMode="numeric"
                        min={0}
                        step={1}
                        defaultValue={v.stock}
                        className={`h-10 w-20 rounded-[2px] border bg-white px-2 text-sm tabular-nums ${v.stock === 0 ? "border-punzo/50 text-punzo" : "border-carbon/20"}`}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </li>
        ))}
      </ul>
      <div className="sticky bottom-16 z-20 rounded-lg border border-carbon/10 bg-white/95 p-3 backdrop-blur lg:bottom-0">
        <SubmitButton className="w-full sm:w-auto">Guardar precios y stock</SubmitButton>
      </div>
    </ActionForm>
  );
}

/** Como se ven en la tienda, con lo que solo ven ustedes: costo, ganancia y stock. */
function Fotos({ products, costs, offers }: { products: Products; costs: Record<string, VariantCost>; offers: Offers }) {
  let stockUnits = 0;
  let stockSale = 0;
  let stockCost = 0;
  let stockGain = 0;
  let sinCosto = 0;
  for (const p of products) {
    for (const v of p.variants.filter((x) => x.active)) {
      stockUnits += v.stock;
      stockSale += v.stock * v.price;
      const c = costs[v.id];
      if (c) {
        stockCost += v.stock * c.cost;
        stockGain += v.stock * (v.price - c.cost);
      } else if (v.stock > 0) sinCosto++;
    }
  }

  return (
    <>
      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Unidades en stock" value={String(stockUnits)} />
        <Stat label="A precio de venta" value={formatPrice(stockSale)} />
        <Stat label="A costo" value={formatPrice(stockCost)} />
        <Stat label="Ganancia si se vende todo" value={formatPrice(stockGain)} accent />
      </div>
      {sinCosto > 0 && (
        <p className="mb-4 rounded-md bg-crudo-200/70 px-3 py-2 text-sm text-carbon-700">
          {sinCosto} producto{sinCosto === 1 ? "" : "s"} con stock no tiene{sinCosto === 1 ? "" : "n"} costo cargado: la ganancia no los cuenta.
        </p>
      )}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
        {products.map((p) => {
          const img = p.images[0];
          const vars = p.variants;
          const stock = vars.filter((v) => v.active).reduce((s, v) => s + v.stock, 0);
          const prices = vars.map((v) => v.price);
          const min = prices.length ? Math.min(...prices) : 0;
          const max = prices.length ? Math.max(...prices) : 0;
          const mine = offers.filter((o) => o.product_id === p.id);
          const withStock = mine.filter((o) => o.active);
          const best = withStock.length ? Math.min(...withStock.map((o) => o.cost)) : null;
          return (
            <Link key={p.id} href={`/admin/productos/${p.id}`} className="group overflow-hidden rounded-lg border border-carbon/10 bg-white transition hover:shadow-md">
              <div className="relative aspect-square bg-crudo-200">
                {img ? (
                  <Image src={img.url} alt={img.alt || p.name} fill sizes="(max-width: 768px) 50vw, 300px" unoptimized className="object-cover transition group-hover:scale-[1.02]" />
                ) : (
                  <span className="absolute inset-0 grid place-items-center text-xs text-carbon-500">Sin foto</span>
                )}
                {!p.active && <span className="absolute left-2 top-2 rounded bg-carbon/80 px-1.5 py-0.5 text-[10px] font-bold uppercase text-crudo">Oculto</span>}
                <span className={`absolute right-2 top-2 rounded px-1.5 py-0.5 text-[11px] font-bold ${stock === 0 ? "bg-punzo text-white" : stock <= 2 ? "bg-cuero text-crudo-100" : "bg-white/90 text-carbon"}`}>
                  {stock === 0 ? "Sin stock" : `Stock: ${stock}`}
                </span>
              </div>
              <div className="space-y-2 p-3">
                <div className="flex items-start justify-between gap-2">
                  <h2 className="text-sm font-semibold leading-tight">{p.name}</h2>
                  <span className="shrink-0 text-sm font-semibold tabular-nums">{min === max ? formatPrice(min) : `${formatPrice(min)}+`}</span>
                </div>
                <div className="space-y-1 rounded-md bg-crudo-100 p-2 text-xs">
                  {vars.length === 0 && <p className="text-carbon-500">Sin precio cargado</p>}
                  {vars.map((v) => {
                    const c = costs[v.id];
                    const gain = c ? v.price - c.cost : null;
                    return (
                      <div key={v.id} className="flex flex-wrap items-baseline justify-between gap-x-2">
                        {vars.length > 1 && <span className="font-medium">{v.name} <span className="text-carbon-500">({v.stock})</span></span>}
                        {c && gain !== null ? (
                          <span className="tabular-nums">
                            <span className="text-carbon-500">Costo {formatPrice(c.cost)} · </span>
                            <strong className={gain < 0 ? "text-punzo" : "text-campo"}>
                              +{formatPrice(gain)}{c.cost > 0 ? ` (${pct((gain / c.cost) * 100)})` : ""}
                            </strong>
                          </span>
                        ) : (
                          <span className="text-carbon-500">Sin costo cargado</span>
                        )}
                      </div>
                    );
                  })}
                  {mine.length > 0 && (
                    <p className="border-t border-carbon/10 pt-1 text-carbon-500">
                      {mine.length} proveedor{mine.length === 1 ? "" : "es"}
                      {best !== null ? <> · más barato con stock <strong className="text-carbon-700">{formatPrice(best)}</strong></> : " · ninguno con stock"}
                    </p>
                  )}
                </div>
              </div>
            </Link>
          );
        })}
      </div>
    </>
  );
}

function Stat({ label, value, accent = false }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className="rounded-lg border border-carbon/10 bg-white p-4">
      <p className="text-xs uppercase tracking-wide text-carbon-500">{label}</p>
      <p className={`mt-1 text-xl font-semibold tabular-nums ${accent ? "text-campo" : ""}`}>{value}</p>
    </div>
  );
}
