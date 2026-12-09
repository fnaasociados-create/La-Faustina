import Image from "next/image";
import Link from "next/link";
import { getAdminRepo } from "@/lib/data";
import { requireAdmin } from "@/lib/auth";
import { formatPrice } from "@/lib/format";
import { PageHeader } from "@/components/admin/page-header";
import { btn } from "@/components/ui/styles";

export const metadata = { title: "Vitrina" };

const pct = (n: number) => `${(Math.round(n * 10) / 10).toString().replace(".", ",")} %`;

/**
 * Los productos como se ven en la tienda (foto, nombre, precio), más lo que
 * solo ven los socios: costo, ganancia y stock.
 */
export default async function VitrinaPage() {
  await requireAdmin();
  const repo = await getAdminRepo();
  const products = await repo.listProducts();
  const costs = await repo.getVariantCosts(products.flatMap((p) => p.variants.map((v) => v.id)));
  const offers = await repo.listOffers().catch(() => []);

  // Totales del stock actual (solo variantes a la venta).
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
      }
      else if (v.stock > 0) sinCosto++;
    }
  }

  return (
    <>
      <PageHeader
        title="Vitrina"
        description="Tus productos como se ven en la tienda, con la ganancia y el stock. Esto lo ven solo ustedes."
        actions={<Link href="/admin/productos/nuevo" className={btn.primary}>+ Nuevo producto</Link>}
      />

      <div className="mb-6 grid gap-3 sm:grid-cols-4">
        <Stat label="Unidades en stock" value={String(stockUnits)} />
        <Stat label="Stock a precio de venta" value={formatPrice(stockSale)} />
        <Stat label="Stock a costo (los que tienen costo)" value={formatPrice(stockCost)} />
        <Stat label="Ganancia si se vende todo" value={formatPrice(stockGain)} accent />
      </div>
      {sinCosto > 0 && (
        <p className="mb-4 rounded-md bg-crudo-200/70 px-3 py-2 text-sm text-carbon-700">
          {sinCosto} producto{sinCosto === 1 ? "" : "s"} con stock no tiene{sinCosto === 1 ? "" : "n"} costo cargado: la ganancia total no los cuenta.
        </p>
      )}

      {products.length === 0 ? (
        <p className="text-carbon-500">Todavía no cargaste productos.</p>
      ) : (
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">
          {products.map((p) => {
            const img = p.images[0];
            const vars = p.variants;
            const stock = vars.filter((v) => v.active).reduce((s, v) => s + v.stock, 0);
            const prices = vars.map((v) => v.price);
            const min = prices.length ? Math.min(...prices) : 0;
            const max = prices.length ? Math.max(...prices) : 0;
            return (
              <Link key={p.id} href={`/admin/productos/${p.id}`} className="group overflow-hidden rounded-lg border border-carbon/10 bg-white transition hover:shadow-md">
                <div className="relative aspect-square bg-crudo-200">
                  {img ? (
                    <Image src={img.url} alt={img.alt || p.name} fill sizes="300px" unoptimized className="object-cover transition group-hover:scale-[1.02]" />
                  ) : (
                    <span className="absolute inset-0 grid place-items-center text-xs text-carbon-500">Sin foto</span>
                  )}
                  {!p.active && <span className="absolute left-2 top-2 rounded bg-carbon/80 px-1.5 py-0.5 text-[10px] font-bold uppercase text-crudo">Oculto</span>}
                  <span className={`absolute right-2 top-2 rounded px-1.5 py-0.5 text-[11px] font-bold ${stock === 0 ? "bg-punzo text-white" : stock <= 2 ? "bg-amber-500 text-white" : "bg-white/90 text-carbon"}`}>
                    {stock === 0 ? "Sin stock" : `Stock: ${stock}`}
                  </span>
                </div>
                <div className="space-y-2 p-3">
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="text-sm font-semibold uppercase leading-tight">{p.name}</h2>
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
                          {c ? (
                            <span className="tabular-nums">
                              <span className="text-carbon-500">Costo {formatPrice(c.cost)} · </span>
                              <strong className={gain! < 0 ? "text-punzo" : "text-campo"}>
                                +{formatPrice(gain!)}{c.cost > 0 ? ` (${pct((gain! / c.cost) * 100)})` : ""}
                              </strong>
                            </span>
                          ) : (
                            <span className="text-carbon-500">Sin costo cargado</span>
                          )}
                        </div>
                      );
                    })}
                    {(() => {
                      const mine = offers.filter((o) => o.product_id === p.id);
                      if (!mine.length) return null;
                      const withStock = mine.filter((o) => o.active);
                      const best = withStock.length ? Math.min(...withStock.map((o) => o.cost)) : null;
                      return (
                        <p className="border-t border-carbon/10 pt-1 text-carbon-500">
                          {mine.length} proveedor{mine.length === 1 ? "" : "es"}
                          {best !== null ? <> · más barato con stock <strong className="text-carbon-700">{formatPrice(best)}</strong></> : " · ninguno con stock"}
                        </p>
                      );
                    })()}
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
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
