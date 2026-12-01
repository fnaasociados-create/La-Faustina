"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ScanLine, X } from "lucide-react";
import type { PackingOrder } from "@/lib/types";
import { lookupPackingOrderAction, markPackedAction } from "@/app/admin/actions";
import { formatOrderNumber, SHIPPING_LABEL } from "@/lib/format";
import { normalizeScan } from "@/lib/packing";
import { btn } from "@/components/ui/styles";

type Msg = { tone: "ok" | "error" | "info"; text: string };

/**
 * Puesto de armado. Funciona con lector de código de barras USB/Bluetooth
 * (que "tipea" el código y Enter) o escribiendo el código a mano.
 * 1) Escaneá la etiqueta del pedido. 2) Escaneá cada producto.
 * No deja confirmar hasta que esté todo y avisa si sobra o no corresponde.
 */
export function PackingStation() {
  const [order, setOrder] = useState<PackingOrder | null>(null);
  const [counts, setCounts] = useState<number[]>([]);
  const [msg, setMsg] = useState<Msg>({ tone: "info", text: "Escaneá la etiqueta del pedido para empezar." });
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    input.current?.focus();
  }, [order, done]);

  const complete = order !== null && order.items.every((it, i) => counts[i] === it.quantity);
  const totalUnits = order?.items.reduce((n, i) => n + i.quantity, 0) ?? 0;
  const scannedUnits = counts.reduce((n, c) => n + c, 0);

  function beep(ok: boolean) {
    try {
      const ctx = new AudioContext();
      const o = ctx.createOscillator();
      o.frequency.value = ok ? 880 : 220;
      o.connect(ctx.destination);
      o.start();
      o.stop(ctx.currentTime + (ok ? 0.08 : 0.3));
    } catch {
      // sin audio disponible
    }
  }

  async function handleScan(raw: string) {
    const code = normalizeScan(raw);
    if (!code) return;
    if (!order || done) {
      setBusy(true);
      const res = await lookupPackingOrderAction(code);
      setBusy(false);
      if ("error" in res && res.error) {
        beep(false);
        return setMsg({ tone: "error", text: res.error });
      }
      const o = res.order!;
      if (o.payment_status !== "pagado") {
        beep(false);
        return setMsg({ tone: "error", text: `${formatOrderNumber(o.number)} no está pagado: no se arma.` });
      }
      if (["enviado", "entregado", "cancelado"].includes(o.status)) {
        beep(false);
        return setMsg({ tone: "error", text: `${formatOrderNumber(o.number)} ya está ${o.status}.` });
      }
      beep(true);
      setDone(false);
      setOrder(o);
      setCounts(o.items.map(() => 0));
      return setMsg({ tone: "info", text: `Pedido ${formatOrderNumber(o.number)}. Escaneá cada producto.` });
    }

    const idx = order.items.findIndex((it, i) => it.codes.includes(code) && counts[i] < it.quantity);
    if (idx === -1) {
      beep(false);
      const belongs = order.items.some((it) => it.codes.includes(code));
      return setMsg({ tone: "error", text: belongs ? `Sobra: ya escaneaste todas las unidades de ese producto.` : `El código ${code} no corresponde a este pedido.` });
    }
    beep(true);
    const next = counts.map((c, i) => (i === idx ? c + 1 : c));
    setCounts(next);
    const it = order.items[idx];
    setMsg({ tone: "ok", text: `${it.product_name} · ${it.variant_name} (${next[idx]}/${it.quantity})` });
  }

  async function confirm() {
    if (!order) return;
    setBusy(true);
    const res = await markPackedAction(order.id);
    setBusy(false);
    if (res.error) return setMsg({ tone: "error", text: res.error });
    beep(true);
    setDone(true);
    setMsg({ tone: "ok", text: `${formatOrderNumber(order.number)} armado y verificado. Cerrá la caja y pegá la etiqueta. Escaneá el siguiente pedido.` });
  }

  const tone = { ok: "border-campo bg-campo/10 text-campo", error: "border-punzo bg-punzo/10 text-punzo", info: "border-carbon/15 bg-white text-carbon-700" }[msg.tone];

  return (
    <div className="space-y-5">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const v = input.current?.value ?? "";
          if (input.current) input.current.value = "";
          void handleScan(v);
        }}
        className="flex gap-2"
      >
        <label htmlFor="scan" className="sr-only">Código escaneado</label>
        <div className="relative flex-1">
          <ScanLine className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-carbon-500" aria-hidden />
          <input
            id="scan"
            name="scan"
            ref={input}
            autoComplete="off"
            disabled={busy}
            placeholder={order && !done ? "Escaneá un producto…" : "Escaneá la etiqueta del pedido (ej. LF-001001)…"}
            className="h-14 w-full rounded-[2px] border-2 border-carbon/30 bg-white pl-11 pr-3 font-mono text-lg focus:border-cuero focus:outline-none"
          />
        </div>
        <button className={btn.dark} disabled={busy}>OK</button>
      </form>

      <p className={`rounded-[2px] border-l-4 px-4 py-3 text-[15px] font-medium ${tone}`} role="status" aria-live="assertive">{msg.text}</p>

      {order && (
        <section className="rounded-lg border border-carbon/10 bg-white p-5">
          <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-mono text-2xl font-semibold">{formatOrderNumber(order.number)}</h2>
            <p className="text-sm text-carbon-500">{order.customer_name} · {SHIPPING_LABEL[order.shipping_method]}</p>
          </div>
          <div className="mb-4 h-2 overflow-hidden rounded-full bg-crudo-200">
            <div className="h-full bg-campo transition-all" style={{ width: `${totalUnits ? (scannedUnits / totalUnits) * 100 : 0}%` }} />
          </div>
          <ul className="divide-y divide-carbon/[0.08]">
            {order.items.map((it, i) => {
              const ok = counts[i] === it.quantity;
              return (
                <li key={`${it.variant_id}-${i}`} className="flex items-center gap-3 py-3">
                  <span className={`flex h-7 w-7 items-center justify-center rounded-full ${ok ? "bg-campo text-white" : "bg-crudo-200 text-carbon-500"}`}>
                    {ok ? <Check className="h-4 w-4" aria-hidden /> : <X className="h-4 w-4" aria-hidden />}
                  </span>
                  <span className="flex-1">
                    {it.product_name} · {it.variant_name}
                    <span className="block font-mono text-xs text-carbon-500">{it.codes.join(" / ") || "sin código"}</span>
                  </span>
                  <span className="font-mono text-lg tabular-nums">{counts[i]}/{it.quantity}</span>
                </li>
              );
            })}
          </ul>
          {!done && (
            <button type="button" onClick={confirm} disabled={!complete || busy} className={`${btn.primary} mt-5 w-full`}>
              {complete ? "Confirmar: pedido armado y verificado" : `Faltan ${totalUnits - scannedUnits} unidad${totalUnits - scannedUnits === 1 ? "" : "es"}`}
            </button>
          )}
        </section>
      )}
    </div>
  );
}
