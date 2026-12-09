"use client";

import { useState } from "react";
import { field } from "@/components/ui/styles";

/** Proveedor con autocompletado: al elegir uno conocido, completa su teléfono. */
export function CompraSupplierFields({
  idPrefix,
  known,
  name = "",
  phone = "",
}: {
  idPrefix: string;
  known: { name: string; phone: string }[];
  name?: string;
  phone?: string;
}) {
  const [n, setN] = useState(name);
  const [ph, setPh] = useState(phone);
  const listId = `${idPrefix}-proveedores`;
  return (
    <>
      <div>
        <label htmlFor={`${idPrefix}-sup`} className="text-xs text-carbon-500">Proveedor</label>
        <input
          id={`${idPrefix}-sup`}
          name="supplier_name"
          list={listId}
          value={n}
          maxLength={120}
          onChange={(e) => {
            const v = e.target.value;
            setN(v);
            const hit = known.find((k) => k.name.toLowerCase() === v.trim().toLowerCase());
            if (hit?.phone && !ph) setPh(hit.phone);
          }}
          placeholder="Ej.: Talabartería Ramos"
          className={field}
        />
        <datalist id={listId}>
          {known.map((k) => <option key={k.name} value={k.name} />)}
        </datalist>
      </div>
      <div>
        <label htmlFor={`${idPrefix}-tel`} className="text-xs text-carbon-500">Teléfono / WhatsApp</label>
        <input id={`${idPrefix}-tel`} name="supplier_phone" value={ph} onChange={(e) => setPh(e.target.value)} inputMode="tel" maxLength={40} placeholder="11 2345-6789" className={field} />
      </div>
    </>
  );
}
