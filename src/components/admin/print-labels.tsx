"use client";

import { useState } from "react";
import { markLabelsPrintedAction } from "@/app/admin/actions";
import { btn } from "@/components/ui/styles";

/** Imprime y marca las etiquetas como impresas (para que no vuelvan a salir en la cola). */
export function PrintLabelsButton({ ids }: { ids: string[] }) {
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button
        type="button"
        className={btn.primary}
        onClick={async () => {
          window.print();
          const res = await markLabelsPrintedAction(ids);
          setMsg(res.ok ?? res.error ?? null);
        }}
      >
        Imprimir {ids.length} etiqueta{ids.length === 1 ? "" : "s"}
      </button>
      {msg && <span className="text-sm text-campo" role="status">{msg}</span>}
    </div>
  );
}
