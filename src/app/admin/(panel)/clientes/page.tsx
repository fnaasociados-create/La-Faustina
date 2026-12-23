import Link from "next/link";
import { getAdminRepo } from "@/lib/data";
import { requireAdmin } from "@/lib/auth";
import { formatDate, formatOrderNumber, formatPrice, whatsappLink } from "@/lib/format";
import { CHANNEL_LABEL } from "@/lib/caja";
import { agruparClientes, buscarClientes } from "@/lib/clientes";
import { PageHeader } from "@/components/admin/page-header";
import { btn, field } from "@/components/ui/styles";

export const metadata = { title: "Clientes" };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

/** Cada cliente con lo que compró por la web y en persona. */
export default async function ClientesPage({ searchParams }: Props) {
  await requireAdmin();
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.slice(0, 60) : "";
  const todos = agruparClientes(await (await getAdminRepo()).clientesData());
  const lista = buscarClientes(todos, q);

  return (
    <>
      <PageHeader
        title="Clientes"
        description="Quién les compró, cuánto y cuándo, juntando la web y las ventas en persona. Para que salga acá, cargá el nombre o el teléfono en la venta rápida."
      />
      <form className="mb-4 flex gap-2">
        <input name="q" defaultValue={q} placeholder="Buscar por nombre o teléfono" aria-label="Buscar cliente" className={field} />
        <button className={btn.secondary}>Buscar</button>
      </form>
      <p className="mb-3 text-sm text-carbon-500">{lista.length} cliente{lista.length === 1 ? "" : "s"}</p>
      <ul className="space-y-2">
        {lista.slice(0, 300).map((c) => {
          const wa = c.phone ? whatsappLink(c.phone, `Hola ${c.name.split(" ")[0]}!`) : null;
          return (
            <li key={c.key} className="rounded-lg border border-carbon/10 bg-white">
              <details>
                <summary className="flex cursor-pointer list-none flex-wrap items-baseline justify-between gap-x-3 gap-y-1 p-4">
                  <span className="min-w-0">
                    <span className="block font-semibold">{c.name || c.phone}</span>
                    <span className="text-sm text-carbon-500">
                      {c.compras.length} compra{c.compras.length === 1 ? "" : "s"} · última el {formatDate(c.ultima)} ·{" "}
                      {c.canales.map((k) => (k === "web" ? "Web" : CHANNEL_LABEL[k])).join(", ")}
                    </span>
                  </span>
                  <span className="font-semibold tabular-nums">{formatPrice(c.total)}</span>
                </summary>
                <div className="border-t border-carbon/10 px-4 pb-4 pt-3 text-sm">
                  <p className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-carbon-700">
                    {c.phone && <span>{c.phone}</span>}
                    {c.email && <span>{c.email}</span>}
                    {wa && <a href={wa} target="_blank" rel="noopener noreferrer" className="font-semibold text-cuero hover:underline">Escribir por WhatsApp ↗</a>}
                  </p>
                  <ul className="divide-y divide-carbon/10">
                    {c.compras.map((x) => (
                      <li key={x.id} className="flex justify-between gap-3 py-1.5">
                        <Link href={x.tipo === "web" ? `/admin/pedidos/${x.id}` : `/admin/ventas?mes=${x.dia.slice(0, 7)}&tipo=local`} className="hover:text-cuero">
                          {formatDate(x.dia)} · {x.tipo === "web" ? `Web ${formatOrderNumber(x.numero)}` : `${CHANNEL_LABEL[x.canal as keyof typeof CHANNEL_LABEL]} #${x.numero}`}
                        </Link>
                        <span className="tabular-nums">{formatPrice(x.total)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </details>
            </li>
          );
        })}
        {!lista.length && (
          <li className="rounded-lg border border-dashed border-carbon/20 bg-white p-8 text-center text-sm text-carbon-500">
            {q ? "No hay clientes con esa búsqueda." : "Todavía no hay clientes."}
          </li>
        )}
      </ul>
    </>
  );
}
