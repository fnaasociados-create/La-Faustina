import Link from "next/link";
import { getAdminRepo } from "@/lib/data";
import { requireAdmin } from "@/lib/auth";
import { formatPrice } from "@/lib/format";
import { PageHeader } from "@/components/admin/page-header";
import type { OfferWithContext } from "@/lib/types";

export const metadata = { title: "Comparar precios" };

const stars = (n: number | null) => (n ? "★".repeat(n) + "☆".repeat(5 - n) : "—");
const pct = (gain: number, cost: number) => (cost > 0 ? `${String(Math.round((gain / cost) * 1000) / 10).replace(".", ",")} %` : "—");

/**
 * Comparación simple: el mismo producto de varios proveedores. Dice quién lo
 * vende más barato y quién tiene mejor calidad (según la que cargaron), y cuánto
 * ganan con cada uno al precio de venta fijo.
 */
export default async function CompararPage() {
  await requireAdmin();
  const repo = await getAdminRepo();
  const [allOffers, categories] = await Promise.all([repo.listOffers(), repo.listCategories()]);
  const offers = allOffers.filter((o) => o.variant_id && o.product_id);
  const catName = new Map(categories.map((c) => [c.id, c.name]));

  // Agrupar por producto + talle.
  const groups = new Map<string, OfferWithContext[]>();
  for (const o of offers) {
    const key = o.variant_id!;
    groups.set(key, [...(groups.get(key) ?? []), o]);
  }
  const list = [...groups.values()].sort((a, b) => (a[0].product_name ?? "").localeCompare(b[0].product_name ?? "", "es"));
  // Agrupado por categoría.
  const byCategory = new Map<string, OfferWithContext[][]>();
  for (const rows of list) {
    const key = (rows[0].category_id && catName.get(rows[0].category_id)) || "Sin categoría";
    byCategory.set(key, [...(byCategory.get(key) ?? []), rows]);
  }
  const cats = [...byCategory.entries()].sort(([a], [b]) => (a === "Sin categoría" ? 1 : b === "Sin categoría" ? -1 : a.localeCompare(b, "es")));

  return (
    <>
      <PageHeader
        title="Comparar precios"
        description="El mismo producto de distintos proveedores: quién lo vende más barato y quién tiene mejor calidad. El precio de venta queda fijo."
      />

      {list.length === 0 ? (
        <p className="text-carbon-500">
          Todavía no cargaste proveedores. Entrá a un producto y, en <strong>¿A quién se lo compramos?</strong>, agregá cada proveedor con su precio y calidad.
        </p>
      ) : (
        <div className="space-y-10">
          {cats.map(([category, catRows]) => (
          <div key={category}>
          <h2 className="mb-3 border-b border-carbon/10 pb-1 font-display text-2xl font-semibold">{category}</h2>
          <div className="space-y-5">
          {catRows.map((rows) => {
            const first = rows[0];
            const price = first.variant_price ?? 0;
            const sorted = [...rows].sort((a, b) => Number(b.active) - Number(a.active) || a.cost - b.cost);
            const withStock = sorted.filter((o) => o.active);
            const cheapest = withStock[0];
            const dearest = withStock.at(-1);
            const bestQ = [...withStock].sort((a, b) => (b.quality ?? 0) - (a.quality ?? 0) || a.cost - b.cost)[0];
            const name = `${first.product_name}${first.variant_name && first.variant_name !== "Único" ? ` · ${first.variant_name}` : ""}`;
            return (
              <section key={first.variant_id} className="overflow-hidden rounded-lg border border-carbon/10 bg-white">
                <header className="flex flex-wrap items-baseline justify-between gap-2 bg-crudo-200/60 px-4 py-3">
                  <Link href={`/admin/productos/${first.product_id}`} className="font-semibold hover:underline">{name}</Link>
                  <span className="text-sm">Lo vendemos a <strong className="tabular-nums">{formatPrice(price)}</strong></span>
                </header>

                <div className="space-y-1 px-4 py-3 text-sm">
                  {withStock.length === 0 ? (
                    <p className="font-medium text-punzo">Ningún proveedor tiene stock ahora.</p>
                  ) : (
                    <>
                      {withStock.length > 1 && cheapest && dearest && cheapest.cost < dearest.cost ? (
                        <p>💲 <strong>{cheapest.supplier_name}</strong> tiene mejor precio: {formatPrice(dearest.cost - cheapest.cost)} menos que {dearest.supplier_name}.</p>
                      ) : withStock.length > 1 ? (
                        <p>💲 Todos con stock lo venden al mismo precio.</p>
                      ) : (
                        <p>💲 Solo <strong>{cheapest!.supplier_name}</strong> tiene stock.</p>
                      )}
                      {withStock.length > 1 && bestQ?.quality ? (
                        <p>⭐ <strong>{bestQ.supplier_name}</strong> es el de mejor calidad ({stars(bestQ.quality)}).</p>
                      ) : null}
                      {withStock.length > 1 && cheapest && bestQ && cheapest.id === bestQ.id && bestQ.quality ? (
                        <p className="font-semibold text-campo">✓ {cheapest.supplier_name} es el más barato y el de mejor calidad.</p>
                      ) : null}
                    </>
                  )}
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="text-left text-xs uppercase tracking-wide text-carbon-500">
                      <tr className="border-t border-carbon/10">
                        <th className="px-4 py-2">Proveedor</th>
                        <th className="px-4 py-2">Nos lo vende a</th>
                        <th className="px-4 py-2">Calidad</th>
                        <th className="px-4 py-2">Ganamos (a {formatPrice(price)})</th>
                        <th className="px-4 py-2">Stock</th>
                      </tr>
                    </thead>
                    <tbody>
                      {sorted.map((o) => {
                        const gain = price - o.cost;
                        return (
                          <tr key={o.id} className={`border-t border-carbon/5 ${o.active ? "" : "text-carbon-500"}`}>
                            <td className="px-4 py-2 font-medium">
                              {o.supplier_name}
                              {o.description && <span className="block text-xs font-normal text-carbon-700">Lo llama: {o.description}</span>}
                              {o.notes && <span className="block text-xs font-normal text-carbon-500">{o.notes}</span>}
                            </td>
                            <td className={`px-4 py-2 tabular-nums ${o.id === cheapest?.id ? "font-semibold text-campo" : ""}`}>{formatPrice(o.cost)}</td>
                            <td className="px-4 py-2 text-cuero">{stars(o.quality)}</td>
                            <td className={`px-4 py-2 tabular-nums ${gain < 0 ? "text-punzo" : ""}`}>{formatPrice(gain)} <span className="text-xs text-carbon-500">({pct(gain, o.cost)})</span></td>
                            <td className="px-4 py-2">{o.active ? "Sí" : <span className="text-punzo">No</span>}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>
            );
          })}
          </div>
          </div>
          ))}
        </div>
      )}
    </>
  );
}
