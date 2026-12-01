"use client";

import { useActionState } from "react";
import { loginAction } from "@/app/admin/actions";
import { btn, field, label } from "@/components/ui/styles";

export function LoginForm() {
  const [state, action, pending] = useActionState(loginAction, {});
  return (
    <form action={action} className="space-y-4">
      <div>
        <label htmlFor="email" className={label}>Email</label>
        <input id="email" name="email" type="email" autoComplete="username" required defaultValue={state.email} className={field} />
      </div>
      <div>
        <label htmlFor="password" className={label}>Contraseña</label>
        <input id="password" name="password" type="password" autoComplete="current-password" required className={field} />
      </div>
      {state.error && <p role="alert" className="rounded-md bg-punzo/10 p-3 text-sm text-punzo">{state.error}</p>}
      <button disabled={pending} className={`${btn.primary} w-full`}>{pending ? "Ingresando…" : "Ingresar"}</button>
    </form>
  );
}
