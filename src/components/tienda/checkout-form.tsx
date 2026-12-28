"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { placeOrderAction, quoteShippingAction, type CheckoutState, type ShippingQuoteState } from "@/app/(tienda)/actions";
import { PAYMENT_HINT, PAYMENT_LABEL } from "@/lib/payments";
import type { PaymentMethod } from "@/lib/types";
import { PROVINCES } from "@/config/site";
import { formatPrice } from "@/lib/format";
import { btn, field, labelTienda } from "@/components/ui/styles";
import { useFreshCart } from "./use-fresh-cart";
import { loadDraft, saveDraft, type CheckoutDraft } from "@/lib/checkout-draft";

// El borrador se lee una sola vez por carga de página (el servidor no lo ve).
let draftCache: CheckoutDraft | null | undefined;
const readDraft = () => (draftCache === undefined ? (draftCache = loadDraft()) : draftCache);
const noSubscribe = () => () => {};

function Field({
  name, text, state, initial, type = "text", required = false, autoComplete, className = "", hint, inputMode,
}: {
  name: string; text: string; state: CheckoutState; initial: Record<string, string>; type?: string; required?: boolean; autoComplete?: string;
  className?: string; hint?: string; inputMode?: React.HTMLAttributes<HTMLInputElement>["inputMode"];
}) {
  // El error se oculta apenas la persona corrige el campo; reaparece si vuelve a fallar al enviar.
  const [editedAfter, setEditedAfter] = useState<CheckoutState | null>(null);
  const error = editedAfter === state ? undefined : state.fieldErrors?.[name];
  return (
    <div className={className}>
      <label htmlFor={name} className={labelTienda}>
        {text} {required && <span className="text-punzo" aria-hidden>*</span>}
      </label>
      <input
        id={name}
        name={name}
        type={type}
        required={required}
        autoComplete={autoComplete}
        inputMode={inputMode}
        defaultValue={initial[name] ?? ""}
        onChange={() => error && setEditedAfter(state)}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${name}-error` : undefined}
        className={field}
      />
      {hint && !error && <p className="mt-1.5 text-[13px] text-crudo-100/60">{hint}</p>}
      {error && <p id={`${name}-error`} className="mt-1.5 text-[13px] text-punzo">{error}</p>}
    </div>
  );
}

export function CheckoutForm({
  pickupAddress, pickupHours, freeShippingMin, paymentMethods,
}: {
  pickupAddress: string; pickupHours: string;
  /** Envío gratis desde este subtotal (centavos), o null. */
  freeShippingMin: number | null;
  paymentMethods: PaymentMethod[];
}) {
  const { lines, subtotal, loading, hasIssues } = useFreshCart();
  const [state, formAction, pending] = useActionState(placeOrderAction, {});
  // Borrador guardado en el teléfono: el navegador de Instagram recarga la página al volver a la app.
  const draft = useSyncExternalStore(noSubscribe, readDraft, () => null);
  const initial: Record<string, string> = state.values ?? draft ?? {};
  const [methodChoice, setMethod] = useState<string | null>(state.values?.shipping_method ?? null);
  const method = methodChoice ?? (draft?.shipping_method === "retiro" ? "retiro" : "correo");
  const [paymentChoice, setPayment] = useState<string | null>(state.values?.payment_method ?? null);
  const draftPayment = draft?.payment_method && (paymentMethods as string[]).includes(draft.payment_method) ? draft.payment_method : null;
  const payment = paymentChoice ?? draftPayment ?? paymentMethods[0] ?? "transferencia";
  const [quote, setQuote] = useState<ShippingQuoteState | null>(null);
  const [quoting, setQuoting] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const itemsKey = lines.map((l) => `${l.variant_id}:${l.quantity}`).join(",");

  // Cotiza el envío cuando hay código postal y provincia (y cada vez que cambia el carrito).
  const requestQuote = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      const form = formRef.current;
      if (!form) return;
      const cp = (form.elements.namedItem("address_postal_code") as HTMLInputElement | null)?.value.trim() ?? "";
      const prov = (form.elements.namedItem("address_province") as HTMLSelectElement | null)?.value ?? "";
      if (!/^([A-Za-z]\d{4}[A-Za-z]{3}|\d{4})$/.test(cp) || !prov || !lines.length) {
        setQuote(null);
        return;
      }
      setQuoting(true);
      try {
        setQuote(await quoteShippingAction(lines.map((l) => ({ variant_id: l.variant_id, quantity: l.quantity })), cp, prov));
      } catch {
        setQuote({ ok: false, error: "No pudimos calcular el envío. Lo vas a ver al confirmar." });
      } finally {
        setQuoting(false);
      }
    }, 500);
  };
  const storeDraft = () => {
    const form = formRef.current;
    if (!form) return;
    const values: Record<string, unknown> = {};
    for (const [k, v] of new FormData(form).entries()) if (typeof v === "string") values[k] = v;
    saveDraft(values);
  };
  useEffect(() => {
    const onHide = () => document.visibilityState === "hidden" && storeDraft();
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", storeDraft);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", storeDraft);
      storeDraft();
      draftCache = undefined; // al volver al checkout se lee el borrador más nuevo
    };
  }, []);

  useEffect(() => {
    if (method === "correo") requestQuote();
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [method, itemsKey, draft]);

  if (!loading && !lines.length) {
    return (
      <div className="rounded-[3px] bg-white/[0.05] px-6 py-20 text-center">
        <p className="text-2xl font-semibold">Tu carrito está vacío</p>
        <Link href="/productos" className={`${btn.claro} mt-8`}>Ver catálogo</Link>
      </div>
    );
  }

  const items = JSON.stringify(lines.map((l) => ({ variant_id: l.variant_id, quantity: l.quantity })));
  const isPickup = method === "retiro";
  const isFree = freeShippingMin !== null && subtotal >= freeShippingMin;
  const shippingCost = isPickup || isFree ? 0 : quote?.ok ? quote.cost : null;
  const total = subtotal + (shippingCost ?? 0);
  const shippingText = isPickup
    ? "Sin costo"
    : isFree
      ? "Gratis"
      : quoting
        ? "Calculando…"
        : quote?.ok
          ? `${formatPrice(quote.cost)}${quote.estimated ? " *" : ""}`
          : "Ingresá tu código postal";

  const summaryItems = (
    <ul className="divide-y divide-crudo-100/[0.08] text-[15px]">
      {lines.map((l) => (
        <li key={l.variant_id} className="flex justify-between gap-3 py-3">
          <span>
            {l.product_name} <span className="text-crudo-100/60">· {l.variant_name} × {l.quantity}</span>
            {l.issue && <span className="block text-xs text-punzo">{l.issue}</span>}
          </span>
          <span className="shrink-0 tabular-nums">{formatPrice(l.price * l.quantity)}</span>
        </li>
      ))}
    </ul>
  );
  const totals = (
    <dl className="space-y-2 border-t border-crudo-100/[0.08] pt-4 text-[15px]">
      <div className="flex justify-between"><dt className="text-crudo-100/60">Subtotal</dt><dd className="tabular-nums">{formatPrice(subtotal)}</dd></div>
      <div className="flex justify-between"><dt className="text-crudo-100/60">Envío</dt><dd className="tabular-nums">{shippingText}</dd></div>
      <div className="flex justify-between pt-2 text-xl font-semibold">
        <dt>Total{!isPickup && shippingCost === null && <span className="text-sm font-normal text-crudo-100/60"> + envío</span>}</dt>
        <dd className="tabular-nums">{formatPrice(total)}</dd>
      </div>
      {!isPickup && freeShippingMin !== null && !isFree && (
        <p className="pt-1 text-[13px] text-crudo-100/60">Te faltan {formatPrice(freeShippingMin - subtotal)} para el envío gratis.</p>
      )}
      {!isPickup && !isFree && quote?.ok && quote.estimated && (
        <p className="pt-1 text-[13px] text-crudo-100/60">* Costo estimado según la tarifa del Correo.</p>
      )}
    </dl>
  );

  const step = "border-t border-crudo-100/[0.08] pt-8";
  const stepTitle = "mb-6 flex items-baseline gap-3 text-3xl";
  const stepNumber = "rotulo text-crudo-100/55";

  return (
    <form
      key={draft ? "con-borrador" : "nuevo"}
      ref={formRef}
      action={formAction}
      onChange={storeDraft}
      className="grid gap-12 lg:grid-cols-[1fr_380px] lg:gap-16"
      noValidate
    >
      <input type="hidden" name="items" value={items} />

      {/* Resumen plegable (celular) */}
      <details className="group rounded-[3px] bg-white/[0.05] lg:hidden">
        <summary className="flex cursor-pointer list-none items-center justify-between p-4 text-[15px]">
          <span className="font-medium">Ver resumen ({lines.reduce((n, l) => n + l.quantity, 0)})</span>
          <span className="font-semibold tabular-nums">{formatPrice(total)}</span>
        </summary>
        <div className="px-4 pb-4">{summaryItems}{totals}</div>
      </details>

      <div className="space-y-12">
        <section className={step}>
          <h2 className={stepTitle}><span className={stepNumber}>1</span>Tus datos</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field name="customer_name" text="Nombre y apellido" state={state} initial={initial} required autoComplete="name" className="sm:col-span-2" />
            <Field name="customer_email" text="Email" type="email" state={state} initial={initial} required autoComplete="email" />
            <Field name="customer_phone" text="Teléfono o WhatsApp" type="tel" state={state} initial={initial} required autoComplete="tel" inputMode="tel" />
            <Field name="customer_dni" text="DNI o CUIT (opcional)" state={state} initial={initial} inputMode="numeric" hint="Útil para el envío y la factura." />
          </div>
        </section>

        <section className={step}>
          <h2 className={stepTitle}><span className={stepNumber}>2</span>Entrega</h2>
          <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Método de entrega">
            {[
              ["correo", "Envío a domicilio", freeShippingMin !== null ? `Por Correo Argentino a todo el país. Gratis desde ${formatPrice(freeShippingMin)}.` : "Por Correo Argentino a todo el país."],
              ["retiro", "Retiro en Brandsen", "Sin costo. Coordinamos día y horario."],
            ].map(([value, title, desc]) => (
              <label
                key={value}
                className={`flex cursor-pointer gap-3 rounded-[3px] border bg-white/[0.04] p-5 transition duration-200 ${method === value ? "border-crudo-100 ring-1 ring-crudo-100" : "border-crudo-100/15 hover:border-crudo-100/40"}`}
              >
                <input type="radio" name="shipping_method" value={value} checked={method === value} onChange={() => setMethod(value)} className="mt-1 accent-crudo-100" />
                <span>
                  <span className="block font-medium">{title}</span>
                  <span className="mt-0.5 block text-sm text-crudo-100/60">{desc}</span>
                </span>
              </label>
            ))}
          </div>

          {isPickup ? (
            <p className="mt-4 text-[15px] text-crudo-100/60">
              {pickupAddress ? <>Retirás en <span className="text-crudo-100">{pickupAddress}</span>{pickupHours && <> · {pickupHours}</>}</> : "Te enviamos la dirección exacta de retiro en Brandsen al confirmar el pedido."}
            </p>
          ) : (
            <div className="mt-6 grid animate-fade-in gap-4 sm:grid-cols-6" onChange={(e) => {
              const name = (e.target as HTMLInputElement).name;
              if (name === "address_postal_code" || name === "address_province") requestQuote();
            }}>
              <Field name="address_street" text="Calle" state={state} initial={initial} required autoComplete="address-line1" className="sm:col-span-4" />
              <Field name="address_number" text="Altura" state={state} initial={initial} required className="sm:col-span-2" />
              <Field name="address_apartment" text="Piso / Depto. (opcional)" state={state} initial={initial} autoComplete="address-line2" className="sm:col-span-2" />
              <Field name="address_city" text="Localidad" state={state} initial={initial} required autoComplete="address-level2" className="sm:col-span-4" />
              <div className="sm:col-span-4">
                <label htmlFor="address_province" className={labelTienda}>Provincia <span className="text-punzo" aria-hidden>*</span></label>
                <select
                  id="address_province"
                  name="address_province"
                  defaultValue={initial.address_province ?? ""}
                  aria-invalid={Boolean(state.fieldErrors?.address_province)}
                  className={field}
                >
                  <option value="">Elegí una provincia</option>
                  {PROVINCES.map((p) => <option key={p} value={p}>{p}</option>)}
                </select>
                {state.fieldErrors?.address_province && <p className="mt-1.5 text-[13px] text-punzo">{state.fieldErrors.address_province}</p>}
              </div>
              <Field name="address_postal_code" text="Código postal" state={state} initial={initial} required autoComplete="postal-code" className="sm:col-span-2" />
            </div>
          )}
        </section>

        <section className={step}>
          <h2 className={stepTitle}><span className={stepNumber}>3</span>Pago</h2>
          <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Medio de pago">
            {paymentMethods.map((value) => (
              <label
                key={value}
                className={`flex cursor-pointer gap-3 rounded-[3px] border bg-white/[0.04] p-5 transition duration-200 ${payment === value ? "border-crudo-100 ring-1 ring-crudo-100" : "border-crudo-100/15 hover:border-crudo-100/40"}`}
              >
                <input type="radio" name="payment_method" value={value} checked={payment === value} onChange={() => setPayment(value)} className="mt-1 accent-crudo-100" />
                <span>
                  <span className="block font-medium">{PAYMENT_LABEL[value]}</span>
                  <span className="mt-0.5 block text-sm text-crudo-100/60">{PAYMENT_HINT[value]}</span>
                </span>
              </label>
            ))}
          </div>
          {state.fieldErrors?.payment_method && <p className="mt-1.5 text-[13px] text-punzo">{state.fieldErrors.payment_method}</p>}
          <div className="mt-6">
            <label htmlFor="notes" className={labelTienda}>Comentarios (opcional)</label>
            <textarea id="notes" name="notes" rows={3} maxLength={600} defaultValue={initial.notes ?? ""} className={field} placeholder="Horario para recibir, aclaraciones del pedido…" />
          </div>
        </section>
      </div>

      <aside className="h-fit lg:sticky lg:top-24">
        <div className="hidden lg:block">
          <h2 className="mb-2 text-xl font-semibold">Tu pedido</h2>
          {summaryItems}
          {totals}
        </div>

        <label className="mt-6 flex gap-3 text-sm text-crudo-100/80">
          <input type="checkbox" name="accept_terms" defaultChecked={state.values?.accept_terms === "on"} className="mt-0.5 h-4 w-4 shrink-0 accent-crudo-100" />
          <span>
            Acepto los <Link href="/legales/terminos" target="_blank" className="text-crudo-100/55 underline underline-offset-2">términos y condiciones</Link> y la{" "}
            <Link href="/legales/privacidad" target="_blank" className="text-crudo-100/55 underline underline-offset-2">política de privacidad</Link>.
          </span>
        </label>
        {state.fieldErrors?.accept_terms && <p className="mt-1.5 text-[13px] text-punzo">{state.fieldErrors.accept_terms}</p>}

        {state.error && <p className="mt-4 rounded-[3px] bg-punzo/[0.07] p-4 text-sm text-punzo" role="alert">{state.error}</p>}

        <button type="submit" disabled={pending || loading || hasIssues} className={`${btn.claro} mt-6 w-full`}>
          {pending ? "Registrando pedido…" : payment === "mercadopago" ? "Ir a pagar con Mercado Pago" : "Confirmar pedido"}
        </button>
        <p className="mt-3 text-center text-xs text-crudo-100/60">
          {payment === "mercadopago" ? "Vas a pagar en el sitio seguro de Mercado Pago." : "No se realiza ningún cobro en este paso."}
        </p>
      </aside>
    </form>
  );
}
