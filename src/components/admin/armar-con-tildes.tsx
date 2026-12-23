"use client";

import { useState } from "react";
import { markPackedAction, type ActionState } from "@/app/admin/actions";
import { btn } from "@/components/ui/styles";

type Item = { id: string; name: string; qty: number };

/**
 * Armar un pedido desde el celular, sin escáner: se tilda cada producto a medida
 * que entra en la caja y, con todo tildado, se marca como armado.
 */
export function ArmarConTildes({ orderId, items }: { orderId: string; items: Item[] }) {
  const [done, setDone] = useState<Record<string, boolean>>({});
  const [pending, setPending] = useState(false);
  const [state, setState] = useState<ActionState>({});
  const faltan = items.filter((i) => !done[i.id]).length;

  return (
    <div className="mt-3 space-y-3">
      <ul className="divide-y divide-carbon/10 rounded-md border border-carbon/10 bg-white">
        {items.map((i) => (
          <li key={i.id}>
            <label className="flex min-h-12 cursor-pointer items-center gap-3 px-3 py-2">
              <input
                type="checkbox"
                checked={!!done[i.id]}
                onChange={(e) => setDone((d) => ({ ...d, [i.id]: e.target.checked }))}
                className="size-5 accent-cuero"
              />
              <span className={`flex-1 ${done[i.id] ? "text-carbon-500 line-through" : ""}`}>
                <strong className="tabular-nums">{i.qty} ×</strong> {i.name}
              </span>
            </label>
          </li>
        ))}
      </ul>
      <button
        type="button"
        disabled={faltan > 0 || pending}
        className={btn.primary}
        onClick={async () => {
          setPending(true);
          setState(await markPackedAction(orderId));
          setPending(false);
        }}
      >
        {pending ? "Guardando…" : faltan > 0 ? `Faltan ${faltan} por tildar` : "Pedido armado"}
      </button>
      {state.error && <p role="alert" className="rounded-md bg-punzo/10 px-3 py-2 text-sm text-punzo">{state.error}</p>}
    </div>
  );
}
