import { getCurrentAdmin } from "@/lib/auth";
import { getAdminRepo } from "@/lib/data";
import { centsToInput } from "@/lib/format";
import { csvCell, effectiveLeadTime, marginPct } from "@/lib/suppliers";

/** Exporta la comparación de proveedores (separador ; para Excel en español). */
export async function GET(request: Request) {
  if (!(await getCurrentAdmin())) return new Response("No autorizado", { status: 401 });
  const categoria = new URL(request.url).searchParams.get("categoria") || undefined;
  const offers = await (await getAdminRepo()).listOffers(categoria ? { categoryId: categoria } : {});
  const header = ["Producto", "Variante", "Nuestro precio", "Proveedor", "Costo", "Margen %", "Calidad (1-5)", "Demora (días)", "Mínimo", "Código proveedor", "Descripción", "Actualizado", "Vigente"];
  const lines = offers
    .sort((a, b) => (a.product_name ?? "~").localeCompare(b.product_name ?? "~", "es") || a.cost - b.cost)
    .map((o) => {
      const m = marginPct(o.variant_price, o.cost);
      return [
        o.product_name ?? "Sin vincular",
        o.variant_name ?? "",
        o.variant_price !== null ? centsToInput(o.variant_price) : "",
        o.supplier_name,
        centsToInput(o.cost),
        m !== null ? (m * 100).toFixed(1).replace(".", ",") : "",
        o.quality ?? "",
        effectiveLeadTime(o) ?? "",
        o.min_qty ?? "",
        o.supplier_sku ?? "",
        o.description,
        o.price_updated_at,
        o.active && o.supplier_active ? "Sí" : "No",
      ].map(csvCell).join(";");
    });
  const body = "﻿" + [header.map(csvCell).join(";"), ...lines].join("\r\n");
  return new Response(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="comparacion-proveedores-${new Date().toISOString().slice(0, 10)}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
