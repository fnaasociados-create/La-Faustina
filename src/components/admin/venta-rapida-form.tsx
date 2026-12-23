"use client";

import { startTransition, useActionState, useState, useSyncExternalStore } from "react";
import { createVentaLocalAction } from "@/app/admin/actions";
import { Feedback } from "@/components/admin/action-form";
import { btn, field, label } from "@/components/ui/styles";
import { centsToInput, formatPrice, parsePriceToCents } from "@/lib/format";
import { CHANNEL_LABEL, METHOD_LABEL, totalVenta } from "@/lib/caja";
import { CAJA_METHODS, VENTA_CHANNELS, type CajaMethod, type VentaChannel } from "@/lib/types";
import { ProductPicker, type PickerItem } from "./product-picker";

export type VentaOption = PickerItem & { cost: number | null };

/** El último medio de cobro se recuerda en este celular. */
const ULTIMO_COBRO = "lf-ultimo-cobro";
const noSubscribe = () => () => {};
function leerUltimoCobro(): CajaMethod | "" {
  try {
    const v = localStorage.getItem(ULTIMO_COBRO);
    return v && (CAJA_METHODS as readonly string[]).includes(v) ? (v as CajaMethod) : "";
  } catch {
    return "";
  }
}

type Linea = { key: number; variantId: string; qty: string; price: string; gift: boolean };

const nuevaClave = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`);

/**
 * Venta rápida: lo mismo que se anotaba en la planilla (producto, cantidad,
 * regalo, cómo se cobró), pero descuenta el stock solo y queda en la caja.
 */
export type ClienteConocido = { name: string; phone: string };

export function VentaRapidaForm({ options, today, clientes = [] }: { options: VentaOption[]; today: string; clientes?: ClienteConocido[] }) {
  const [state, formAction, pending] = useActionState(createVentaLocalAction, {});
  // Cada venta guardada arma un formulario nuevo (limpio y con clave nueva).
  const [okAt, setOkAt] = useState<number | undefined>();
  if (state.ok && state.at !== okAt) setOkAt(state.at);
  return (
    <div>
      <VentaFields key={okAt ?? 0} all={options} today={today} clientes={clientes} pending={pending} submit={(fd) => startTransition(() => formAction(fd))} />
      <Feedback state={state} />
    </div>
  );
}

function VentaFields({ all, today, clientes, pending, submit }: { all: VentaOption[]; today: string; clientes: ClienteConocido[]; pending: boolean; submit: (fd: FormData) => void }) {
  const [clave] = useState(nuevaClave);
  const [seq, setSeq] = useState(1);
  const [lineas, setLineas] = useState<Linea[]>([{ key: 0, variantId: "", qty: "1", price: "", gift: false }]);
  const [channel, setChannel] = useState<VentaChannel>("local");
  const [chosen, setMethod] = useState<CajaMethod | "">("");
  // Si todavía no eligieron, arranca con el último medio de cobro usado en este celular.
  const last = useSyncExternalStore(noSubscribe, leerUltimoCobro, () => "");
  const method = chosen || last;
  const [date, setDate] = useState(today);
  const [customer, setCustomer] = useState("");
  const [phone, setPhone] = useState("");
  const [note, setNote] = useState("");
  const [discount, setDiscount] = useState("");

  const set = (key: number, patch: Partial<Linea>) => setLineas((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  const calc = lineas.map((l) => {
    const o = all.find((x) => x.id === l.variantId);
    const qty = Number(l.qty) || 0;
    const price = l.gift ? 0 : parsePriceToCents(l.price);
    return { l, o, qty, price };
  });
  const totals = totalVenta(
    calc.filter((c) => c.o).map((c) => ({ qty: c.qty, unit_price: c.price ?? 0, gift: c.l.gift, unit_cost: c.o!.cost })),
    parsePriceToCents(discount) ?? 0,
  );
  const listas = calc.filter((c) => c.o && c.qty > 0);

  return (
    <form
      className="space-y-5 rounded-lg border border-carbon/10 bg-white p-4 sm:p-5"
      onSubmit={(e) => {
        e.preventDefault();
        if (method) localStorage.setItem(ULTIMO_COBRO, method);
        submit(new FormData(e.currentTarget));
      }}
    >
      <input type="hidden" name="client_key" value={clave} />
      <input
        type="hidden"
        name="items"
        value={JSON.stringify(lineas.filter((l) => l.variantId).map((l) => ({ variant_id: l.variantId, qty: Number(l.qty), price: l.price, gift: l.gift })))}
      />

      <div className="space-y-3">
        {calc.map(({ l, o, qty, price }, n) => {
          const poco = o && qty > o.stock;
          return (
            <div key={l.key} className="grid gap-2 rounded-md border border-carbon/10 p-3 sm:grid-cols-[1fr_5.5rem_8rem_auto] sm:items-end">
              <div>
                <label className={label} htmlFor={`prod-${l.key}`}>Producto {n + 1}</label>
                <ProductPicker
                  id={`prod-${l.key}`}
                  options={all}
                  value={l.variantId}
                  onChange={(id) => {
                    const sel = all.find((x) => x.id === id);
                    set(l.key, { variantId: id, price: sel ? centsToInput(sel.price) : "" });
                  }}
                />
              </div>
              <div>
                <label className={label} htmlFor={`qty-${l.key}`}>Cantidad</label>
                <input id={`qty-${l.key}`} inputMode="numeric" value={l.qty} onChange={(e) => set(l.key, { qty: e.target.value.replace(/\D/g, "").slice(0, 4) })} className={field} />
              </div>
              <div>
                <label className={label} htmlFor={`price-${l.key}`}>Precio c/u</label>
                <input
                  id={`price-${l.key}`}
                  inputMode="decimal"
                  value={l.gift ? "0" : l.price}
                  disabled={l.gift}
                  onChange={(e) => set(l.key, { price: e.target.value })}
                  aria-invalid={!l.gift && l.price !== "" && price === null}
                  className={field}
                />
              </div>
              <div className="flex items-center gap-3 sm:pb-2.5">
                <label className="flex items-center gap-1.5 text-sm">
                  <input type="checkbox" checked={l.gift} onChange={(e) => set(l.key, { gift: e.target.checked })} className="accent-cuero" />
                  Regalo
                </label>
                {lineas.length > 1 && (
                  <button type="button" className="text-sm text-punzo hover:underline" onClick={() => setLineas((ls) => ls.filter((x) => x.key !== l.key))}>
                    Quitar
                  </button>
                )}
              </div>
              {o && (
                <p className={`text-xs sm:col-span-4 ${poco ? "text-punzo" : "text-carbon-500"}`}>
                  {poco
                    ? `En el sistema hay ${o.stock}. Si en realidad hay más, corregí el stock del producto antes de vender.`
                    : `Quedan ${o.stock - qty} después de esta venta.${o.cost === null ? " Este producto no tiene costo cargado." : ""}`}
                </p>
              )}
            </div>
          );
        })}
        <button
          type="button"
          className={btn.small}
          onClick={() => {
            setLineas((ls) => [...ls, { key: seq, variantId: "", qty: "1", price: "", gift: false }]);
            setSeq((n) => n + 1);
          }}
        >
          + Otro producto
        </button>
      </div>

      <fieldset>
        <legend className={label}>¿Cómo se cobró?</legend>
        <div className="flex flex-wrap gap-2">
          {CAJA_METHODS.map((m) => (
            <label key={m} className={`cursor-pointer rounded-md border px-3 py-2 text-sm ${method === m ? "border-cuero bg-cuero/10 font-semibold" : "border-carbon/20"}`}>
              <input type="radio" name="payment_method" value={m} checked={method === m} onChange={() => setMethod(m)} className="sr-only" />
              {METHOD_LABEL[m]}
            </label>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <label className={label} htmlFor="venta-channel">Por dónde</label>
          <select id="venta-channel" name="channel" value={channel} onChange={(e) => setChannel(e.target.value as VentaChannel)} className={field}>
            {VENTA_CHANNELS.map((c) => <option key={c} value={c}>{CHANNEL_LABEL[c]}</option>)}
          </select>
        </div>
        <div>
          <label className={label} htmlFor="venta-date">Fecha</label>
          <input id="venta-date" type="date" name="sold_on" value={date} max={today} onChange={(e) => setDate(e.target.value)} className={field} />
        </div>
        <div>
          <label className={label} htmlFor="venta-discount">Descuento (opcional)</label>
          <input id="venta-discount" name="discount" inputMode="decimal" placeholder="0" value={discount} onChange={(e) => setDiscount(e.target.value)} className={field} />
        </div>
        <div>
          <label className={label} htmlFor="venta-customer">Cliente (opcional)</label>
          <input
            id="venta-customer"
            name="customer"
            maxLength={120}
            list="clientes-conocidos"
            autoComplete="off"
            value={customer}
            onChange={(e) => {
              setCustomer(e.target.value);
              const known = clientes.find((c) => c.name === e.target.value);
              if (known?.phone && !phone) setPhone(known.phone);
            }}
            className={field}
          />
          <datalist id="clientes-conocidos">
            {clientes.map((c) => <option key={`${c.name}-${c.phone}`} value={c.name}>{c.phone}</option>)}
          </datalist>
        </div>
        <div>
          <label className={label} htmlFor="venta-phone">Teléfono (opcional)</label>
          <input id="venta-phone" name="customer_phone" type="tel" inputMode="tel" maxLength={40} value={phone} onChange={(e) => setPhone(e.target.value)} className={field} />
        </div>
        <div className="sm:col-span-3">
          <label className={label} htmlFor="venta-note">Nota (opcional)</label>
          <input id="venta-note" name="note" maxLength={300} placeholder="Ej.: pagó 50.000, falta el resto" value={note} onChange={(e) => setNote(e.target.value)} className={field} />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-carbon/10 pt-4">
        <div className="text-sm">
          <p>
            Total: <strong className="text-lg">{formatPrice(totals.total)}</strong>
            {totals.subtotal !== totals.total && <span className="text-carbon-500"> (antes del descuento {formatPrice(totals.subtotal)})</span>}
          </p>
          {listas.length > 0 && (
            <p className="text-carbon-500">
              Ganancia: {formatPrice(totals.gain)}
              {totals.sinCosto && " (falta el costo de algún producto)"}
            </p>
          )}
        </div>
        <button type="submit" disabled={pending || !listas.length || !method} className={btn.primary}>
          {pending ? "Guardando…" : "Registrar venta"}
        </button>
      </div>
    </form>
  );
}
