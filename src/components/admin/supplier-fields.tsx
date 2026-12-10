import { PROVINCES } from "@/config/site";
import { SUPPLIER_KINDS, type Supplier } from "@/lib/types";
import { centsToInput } from "@/lib/format";
import { QUALITY_LABEL } from "@/lib/suppliers";
import { field, label } from "@/components/ui/styles";

export function SupplierFields({ s }: { s?: Supplier }) {
  const input = (name: keyof Supplier, text: string, opts: { type?: string; placeholder?: string; required?: boolean; span?: boolean } = {}) => (
    <div className={opts.span ? "sm:col-span-2" : ""}>
      <label htmlFor={`sup-${name}`} className={label}>{text}{opts.required && " *"}</label>
      <input
        id={`sup-${name}`}
        name={name}
        type={opts.type ?? "text"}
        required={opts.required}
        placeholder={opts.placeholder}
        defaultValue={s ? String(s[name] ?? "") : ""}
        className={field}
      />
    </div>
  );
  return (
    <div className="space-y-4">
      {/* Lo esencial a la vista */}
      <div className="grid gap-4 sm:grid-cols-3">
        {input("name", "Nombre", { required: true, placeholder: "Ej.: Il Mate" })}
        {input("whatsapp", "WhatsApp / teléfono", { placeholder: "11 2345-6789" })}
        {input("city", "Localidad", { placeholder: "Opcional" })}
      </div>
      <div>
        <label htmlFor="sup-notes" className={label}>Notas</label>
        <textarea id="sup-notes" name="notes" rows={2} defaultValue={s?.notes ?? ""} className={field} placeholder="Cumplimiento, terminaciones, trato, forma de pago…" />
      </div>

      {/* Lo demás, plegado */}
      <details className="rounded-md border border-carbon/10 p-3">
        <summary className="cursor-pointer text-sm text-carbon-700">Más datos (opcional): contacto, email, CUIT, condiciones, envío…</summary>
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="sup-kind" className={label}>Tipo</label>
            <select id="sup-kind" name="kind" defaultValue={s?.kind ?? "proveedor"} className={field}>
              {SUPPLIER_KINDS.map((k) => <option key={k} value={k}>{k[0].toUpperCase() + k.slice(1)}</option>)}
            </select>
          </div>
          {input("contact_name", "Persona de contacto")}
          {input("email", "Email", { type: "email" })}
          {input("cuit", "CUIT")}
          <div>
            <label htmlFor="sup-province" className={label}>Provincia</label>
            <select id="sup-province" name="province" defaultValue={s?.province ?? ""} className={field}>
              <option value="">—</option>
              {PROVINCES.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </div>
          {input("payment_terms", "Forma de pago", { placeholder: "Ej.: transferencia anticipada" })}
          {input("min_order", "Pedido mínimo", { placeholder: "Ej.: 10 unidades o $ 200.000" })}
          <div>
            <label htmlFor="sup-lead" className={label}>Demora habitual (días)</label>
            <input id="sup-lead" name="lead_time_days" type="number" min={0} max={365} defaultValue={s?.lead_time_days ?? ""} className={field} />
          </div>
          <div>
            <label htmlFor="sup-rating" className={label}>Calificación general</label>
            <select id="sup-rating" name="rating" defaultValue={s?.rating ?? ""} className={field}>
              <option value="">Sin calificar</option>
              {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} · {QUALITY_LABEL[n]}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="sup-ship" className={label}>Costo de envío por pedido ($)</label>
            <input id="sup-ship" name="shipping_cost" inputMode="decimal" defaultValue={centsToInput(s?.shipping_cost)} placeholder="Vacío = sin dato" className={field} />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="sup-terms" className={label}>Condiciones comerciales</label>
            <textarea id="sup-terms" name="commercial_terms" rows={2} defaultValue={s?.commercial_terms ?? ""} className={field} placeholder="Descuentos por cantidad, plazos, seña, facturación…" />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="sup-warranty" className={label}>Garantía y cambios</label>
            <textarea id="sup-warranty" name="warranty" rows={2} defaultValue={s?.warranty ?? ""} className={field} placeholder="Qué pasa si llega fallado, plazos para reclamar…" />
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="active" defaultChecked={s?.active ?? true} className="accent-cuero" /> Proveedor activo
          </label>
        </div>
      </details>
    </div>
  );
}
