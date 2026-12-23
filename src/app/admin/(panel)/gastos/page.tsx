import { getAdminRepo } from "@/lib/data";
import { requireAdmin } from "@/lib/auth";
import { StoreError } from "@/lib/data/types";
import { formatDate, formatPrice } from "@/lib/format";
import { FALTA_MIGRACION, METHOD_LABEL, diaAR, mesDe } from "@/lib/caja";
import { CAJA_METHODS, type Gasto } from "@/lib/types";
import { PageHeader } from "@/components/admin/page-header";
import { ActionForm, ConfirmAction, SubmitButton } from "@/components/admin/action-form";
import { FaltaMigracion, MesNav } from "@/components/admin/mes-nav";
import { btn, field, label } from "@/components/ui/styles";
import { createGastoAction, deleteGastoAction } from "@/app/admin/actions";

export const metadata = { title: "Gastos" };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function GastosPage({ searchParams }: Props) {
  await requireAdmin();
  const sp = await searchParams;
  const mes = mesDe(typeof sp.mes === "string" ? sp.mes : null);
  let gastos: Gasto[] = [];
  let falta: string | null = null;
  try {
    gastos = await (await getAdminRepo()).listGastos(mes.from, mes.to);
  } catch (err) {
    if (err instanceof StoreError && err.message === FALTA_MIGRACION) falta = err.message;
    else throw err;
  }
  const total = gastos.reduce((s, g) => s + g.amount, 0);
  const today = diaAR(new Date());

  return (
    <>
      <PageHeader title="Gastos" description="Lo que se paga con plata de La Faustina (bolsas, embalaje, nafta…). Se resta en la caja." />
      {falta ? (
        <FaltaMigracion message={falta} />
      ) : (
        <>
          <ActionForm action={createGastoAction} resetOnSuccess className="rounded-lg border border-carbon/10 bg-white p-4 sm:p-5">
            <div className="grid gap-3 sm:grid-cols-[9rem_1fr_9rem_11rem_auto] sm:items-end">
              <div>
                <label className={label} htmlFor="gasto-fecha">Fecha</label>
                <input id="gasto-fecha" type="date" name="spent_on" defaultValue={today} max={today} className={field} />
              </div>
              <div>
                <label className={label} htmlFor="gasto-detalle">Detalle</label>
                <input id="gasto-detalle" name="detail" required maxLength={160} placeholder="Ej.: bolsas" className={field} />
              </div>
              <div>
                <label className={label} htmlFor="gasto-monto">Monto</label>
                <input id="gasto-monto" name="amount" required inputMode="decimal" placeholder="20900" className={field} />
              </div>
              <div>
                <label className={label} htmlFor="gasto-medio">Cómo se pagó</label>
                <select id="gasto-medio" name="payment_method" defaultValue="efectivo" className={field}>
                  {CAJA_METHODS.map((m) => <option key={m} value={m}>{METHOD_LABEL[m]}</option>)}
                </select>
              </div>
              <SubmitButton>Agregar</SubmitButton>
            </div>
          </ActionForm>

          <div className="mb-3 mt-10 flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-2xl font-semibold">Gastos del mes: {formatPrice(total)}</h2>
            <MesNav mes={mes} base="/admin/gastos" />
          </div>
          <ul className="divide-y divide-carbon/10 rounded-lg border border-carbon/10 bg-white">
            {gastos.map((g) => (
              <li key={g.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-4 py-3">
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">{g.detail}</span>
                  <span className="text-xs text-carbon-500">
                    {formatDate(g.spent_on)} · {METHOD_LABEL[g.payment_method]}{g.actor_email ? ` · ${g.actor_email}` : ""}
                  </span>
                </span>
                <span className="font-semibold tabular-nums">{formatPrice(g.amount)}</span>
                <ConfirmAction action={deleteGastoAction.bind(null, g.id)} label="Borrar" confirmLabel="¿Borrar?" className={btn.small} />
              </li>
            ))}
            {!gastos.length && <li className="px-4 py-8 text-center text-sm text-carbon-500">Sin gastos en {mes.label.toLowerCase()}.</li>}
          </ul>
        </>
      )}
    </>
  );
}
