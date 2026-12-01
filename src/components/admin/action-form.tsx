"use client";

import { createContext, startTransition, useActionState, useContext, useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import type { ActionState } from "@/app/admin/actions";
import { btn } from "@/components/ui/styles";

type Action = (prev: ActionState, fd: FormData) => Promise<ActionState>;

const PendingContext = createContext(false);

/** Formulario del panel con mensaje de resultado (éxito / error). */
export function ActionForm({
  action,
  children,
  className = "",
  resetOnSuccess = false,
}: {
  action: Action;
  children: React.ReactNode;
  className?: string;
  resetOnSuccess?: boolean;
}) {
  const [state, formAction, isPending] = useActionState(action, {});
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok && resetOnSuccess) ref.current?.reset();
  }, [state, resetOnSuccess]);
  // Enviamos con onSubmit (y no con action=) para que React no resetee los campos:
  // si hay un error de validación, lo que escribió la persona se conserva.
  return (
    <form
      ref={ref}
      className={className}
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        startTransition(() => formAction(fd));
      }}
    >
      <PendingContext.Provider value={isPending}>{children}</PendingContext.Provider>
      <Feedback state={state} />
    </form>
  );
}

export function Feedback({ state }: { state: ActionState }) {
  const [visible, setVisible] = useState<ActionState>({});
  const [last, setLast] = useState<number | undefined>();
  if (state.at !== last) {
    setLast(state.at);
    setVisible(state);
  }
  useEffect(() => {
    if (!visible.ok) return;
    const t = setTimeout(() => setVisible({}), 4000);
    return () => clearTimeout(t);
  }, [visible]);
  if (visible.error)
    return <p role="alert" className="mt-3 rounded-md bg-punzo/10 px-3 py-2 text-sm text-punzo">{visible.error}</p>;
  if (visible.ok)
    return <p role="status" className="mt-3 rounded-md bg-campo/10 px-3 py-2 text-sm text-campo">✓ {visible.ok}</p>;
  return null;
}

export function SubmitButton({ children, variant = "primary", className = "" }: { children: React.ReactNode; variant?: keyof typeof btn; className?: string }) {
  const fromContext = useContext(PendingContext);
  const pending = useFormStatus().pending || fromContext;
  return (
    <button type="submit" disabled={pending} className={`${btn[variant]} ${className}`}>
      {pending ? "Guardando…" : children}
    </button>
  );
}

/** Botón de acción destructiva con confirmación en dos pasos. */
export function ConfirmAction({
  action,
  label,
  confirmLabel = "¿Seguro? Confirmar",
  className = btn.danger,
}: {
  action: () => Promise<ActionState>;
  label: string;
  confirmLabel?: string;
  className?: string;
}) {
  const [armed, setArmed] = useState(false);
  const [state, setState] = useState<ActionState>({});
  const [pending, setPending] = useState(false);
  return (
    <span className="inline-flex flex-col items-start gap-1">
      <span className="inline-flex gap-2">
        <button
          type="button"
          disabled={pending}
          className={className}
          onClick={async () => {
            if (!armed) return setArmed(true);
            setPending(true);
            setState(await action());
            setPending(false);
            setArmed(false);
          }}
        >
          {pending ? "Procesando…" : armed ? confirmLabel : label}
        </button>
        {armed && !pending && (
          <button type="button" className={btn.small} onClick={() => setArmed(false)}>Cancelar</button>
        )}
      </span>
      {state.error && <span className="text-xs text-punzo">{state.error}</span>}
    </span>
  );
}
