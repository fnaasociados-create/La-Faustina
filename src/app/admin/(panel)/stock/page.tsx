import Link from "next/link";
import { getAdminRepo } from "@/lib/data";
import { requireAdmin } from "@/lib/auth";
import { centsToInput } from "@/lib/format";
import { bulkStockAction } from "@/app/admin/actions";
import { PageHeader } from "@/components/admin/page-header";
import { ActionForm, SubmitButton } from "@/components/admin/action-form";
import { field } from "@/components/ui/styles";

export const metadata = { title: "Stock y precios" };

export default async function StockPage({ searchParams }: PageProps<"/admin/stock">) {
  await requireAdmin();
  const sp = await searchParams;
  const onlyOut = sp.filtro === "sin-stock";
  const products = await (await getAdminRepo()).listProducts();
  const rows = products.flatMap((p) =>
    p.variants.filter((v) => !onlyOut || v.stock <= 0).map((v) => ({ p, v })),
  );

  return (
    <>
      <PageHeader title="Stock y precios" description="Editá varios precios y stocks a la vez. Solo se guardan las filas que cambiaron." />
      <div className="mb-4 flex gap-2 text-sm">
        <Link href="/admin/stock" className={`rounded-full px-3 py-1 ${!onlyOut ? "bg-cuero text-crudo" : "bg-white"}`}>Todas</Link>
        <Link href="/admin/stock?filtro=sin-stock" className={`rounded-full px-3 py-1 ${onlyOut ? "bg-cuero text-crudo" : "bg-white"}`}>Sin stock</Link>
      </div>
      <ActionForm action={bulkStockAction}>
        <div className="overflow-x-auto rounded-lg border border-carbon/10 bg-white">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="bg-crudo-200/60 text-left text-xs uppercase tracking-wide text-carbon-500">
              <tr>
                <th className="px-4 py-3">Producto / variante</th>
                <th className="px-4 py-3">SKU</th>
                <th className="w-40 px-4 py-3">Precio $</th>
                <th className="w-28 px-4 py-3">Stock</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-carbon/10">
              {rows.map(({ p, v }) => (
                <tr key={v.id} className={!p.active || !v.active ? "text-carbon-500" : ""}>
                  <td className="px-4 py-2">
                    <Link href={`/admin/productos/${p.id}`} className="hover:text-cuero">{p.name}</Link>
                    <span className="text-carbon-500"> · {v.name}</span>
                    {(!p.active || !v.active) && <span className="ml-1 text-xs">(oculto)</span>}
                    <input type="hidden" name="variant_id" value={v.id} />
                    <input type="hidden" name={`orig_${v.id}`} value={`${v.price}|${v.stock}`} />
                  </td>
                  <td className="px-4 py-2 font-mono text-xs">{v.sku ?? "—"}</td>
                  <td className="px-4 py-2">
                    <input name={`price_${v.id}`} defaultValue={centsToInput(v.price)} inputMode="decimal" aria-label={`Precio ${p.name} ${v.name}`} className={`${field} py-1.5`} />
                  </td>
                  <td className="px-4 py-2">
                    <input name={`stock_${v.id}`} type="number" min={0} step={1} defaultValue={v.stock} aria-label={`Stock ${p.name} ${v.name}`} className={`${field} py-1.5 ${v.stock <= 0 ? "border-punzo/50" : ""}`} />
                  </td>
                </tr>
              ))}
              {!rows.length && (
                <tr><td colSpan={4} className="px-4 py-8 text-center text-carbon-500">No hay variantes para mostrar.</td></tr>
              )}
            </tbody>
          </table>
        </div>
        {rows.length > 0 && <div className="sticky bottom-0 mt-4 bg-crudo-100/90 py-3 backdrop-blur"><SubmitButton>Guardar cambios</SubmitButton></div>}
      </ActionForm>
    </>
  );
}
