"use client";

import { useActionState } from "react";
import { mfaVerifyAction } from "@/app/admin/actions";
import { btn, field, label } from "@/components/ui/styles";

export function MfaForm({ factorId, submitLabel }: { factorId?: string; submitLabel: string }) {
  const [state, action, pending] = useActionState(mfaVerifyAction, {});
  return (
    <form action={action} className="space-y-4">
      {factorId && <input type="hidden" name="factor_id" value={factorId} />}
      <div>
        <label htmlFor="code" className={label}>Código de 6 números</label>
        <input
          id="code" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,7}" maxLength={7} required autoFocus
          className={`${field} text-center text-2xl tracking-[0.4em] tabular-nums`} placeholder="000000"
        />
      </div>
      {state.error && <p role="alert" className="rounded-md bg-punzo/10 p-3 text-sm text-punzo">{state.error}</p>}
      <button disabled={pending} className={`${btn.primary} w-full`}>{pending ? "Verificando…" : submitLabel}</button>
    </form>
  );
}
