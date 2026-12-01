import Link from "next/link";
import { getAdminRepo } from "@/lib/data";
import { requireAdmin } from "@/lib/auth";
import { variantBarcode } from "@/lib/packing";
import { Barcode } from "@/components/admin/barcode";
import { PrintButton } from "@/components/admin/print-button";
import { btn } from "@/components/ui/styles";

export const metadata = { title: "Etiquetas de productos" };

/** Hojas de 10×15 cm con 10 etiquetas de producto (2×5) para pegar en cada pieza o en el estante. */
export default async function CodigosPage({ searchParams }: PageProps<"/admin/deposito/codigos">) {
  await requireAdmin();
  const sp = await searchParams;
  const onlyStock = sp.todos !== "1";
  const products = await (await getAdminRepo()).listProducts();
  const labels = products.flatMap((p) =>
    p.variants.filter((v) => !onlyStock || v.stock > 0).flatMap((v) => Array.from({ length: Math.max(1, sp.porStock === "1" ? v.stock : 1) }, () => ({ p, v }))),
  );
  const pages: (typeof labels)[] = [];
  for (let i = 0; i < labels.length; i += 10) pages.push(labels.slice(i, i + 10));
  const withoutSku = products.flatMap((p) => p.variants.filter((v) => !v.sku).map((v) => `${p.name} · ${v.name}`));

  return (
    <div className="print-area">
      <style>{`
        @page { size: 100mm 150mm; margin: 0; }
        .sheet { width: 100mm; height: 150mm; display: grid; grid-template-columns: 1fr 1fr; grid-template-rows: repeat(5, 1fr); gap: 1mm; padding: 2mm; box-sizing: border-box; background: #fff; }
        @media screen { .sheet { margin: 0 auto 6mm; box-shadow: 0 1px 8px rgba(0,0,0,.15); } }
        @media print { body * { visibility: hidden; } .print-area, .print-area * { visibility: visible; } .print-area { position: absolute; inset: 0; } .no-print { display: none !important; } .sheet { break-after: page; } }
      `}</style>
      <div className="no-print mb-6 space-y-3">
        <Link href="/admin/deposito" className="text-sm text-cuero hover:underline">← Depósito</Link>
        <h1 className="text-2xl font-semibold">Etiquetas de productos</h1>
        <p className="text-sm text-carbon-500">
          Cada producto lleva su código (el SKU). Pegalas en la pieza o en su estante: con eso se verifica el armado de cada pedido.
        </p>
        <div className="flex flex-wrap gap-2 text-sm">
          <Link href="/admin/deposito/codigos" className={`rounded-[2px] px-3 py-1 ${onlyStock && sp.porStock !== "1" ? "bg-cuero text-crudo" : "bg-white"}`}>Una por producto con stock</Link>
          <Link href="/admin/deposito/codigos?porStock=1" className={`rounded-[2px] px-3 py-1 ${sp.porStock === "1" ? "bg-cuero text-crudo" : "bg-white"}`}>Una por cada unidad en stock</Link>
          <Link href="/admin/deposito/codigos?todos=1" className={`rounded-[2px] px-3 py-1 ${!onlyStock ? "bg-cuero text-crudo" : "bg-white"}`}>Todos los productos</Link>
        </div>
        {withoutSku.length > 0 && (
          <p className="rounded-[2px] bg-tierra/70 p-3 text-sm text-cuero-800">
            {withoutSku.length} variantes no tienen SKU y usan un código automático (V-…). Recomendado: cargarles un SKU propio.
          </p>
        )}
        <PrintButton className={btn.primary} label={`Imprimir ${pages.length} hoja${pages.length === 1 ? "" : "s"} (${labels.length} etiquetas)`} />
      </div>
      {pages.map((page, i) => (
        <div key={i} className="sheet">
          {page.map(({ p, v }, j) => (
            <div key={`${v.id}-${j}`} className="flex flex-col justify-between overflow-hidden border border-dashed border-black/30 p-[1.5mm] text-black">
              <p className="truncate text-[2.6mm] font-bold leading-tight">{p.name}</p>
              <p className="truncate text-[2.3mm] leading-tight">{v.name}</p>
              <div className="h-[11mm]"><Barcode value={variantBarcode(v)} className="h-full w-full" height={34} /></div>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
