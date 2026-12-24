"use client";

/* eslint-disable @next/next/no-img-element -- miniaturas chicas del buscador */
import { useMemo, useState } from "react";
import { formatPrice, normalizeSearch } from "@/lib/format";
import { field } from "@/components/ui/styles";

export type PickerItem = { id: string; label: string; group: string; price: number; stock: number; image: string | null };

const MAX_RESULTS = 30;

/**
 * Buscador de productos con foto, pensado para el celular: se escriben unas
 * letras (del nombre o la categoría) y se toca el producto.
 */
export function ProductPicker({
  id,
  options,
  value,
  onChange,
  placeholder = "Buscar producto…",
}: {
  id: string;
  options: PickerItem[];
  value: string;
  onChange: (id: string) => void;
  placeholder?: string;
}) {
  const [q, setQ] = useState("");
  const selected = options.find((o) => o.id === value);
  const results = useMemo(() => {
    const terms = normalizeSearch(q).split(" ").filter(Boolean);
    const hits = terms.length
      ? options.filter((o) => {
          const hay = normalizeSearch(`${o.label} ${o.group}`);
          return terms.every((t) => hay.includes(t));
        })
      : options;
    return hits.slice(0, MAX_RESULTS);
  }, [q, options]);

  if (selected) {
    return (
      <div className="grid grid-cols-[2.75rem_minmax(0,1fr)_auto] items-center gap-3 rounded-[2px] border border-cuero/40 bg-crudo-100 p-2">
        <Thumb src={selected.image} />
        <span className="min-w-0">
          <span className="line-clamp-2 font-medium leading-snug">{selected.label}</span>
          <span className="block whitespace-nowrap text-xs text-carbon-500">{formatPrice(selected.price)} · hay {selected.stock}</span>
        </span>
        <button type="button" className="shrink-0 px-2 text-sm font-semibold text-cuero" onClick={() => { onChange(""); setQ(""); }}>
          Cambiar
        </button>
      </div>
    );
  }

  return (
    <div>
      <input
        id={id}
        type="search"
        autoComplete="off"
        enterKeyHint="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder={placeholder}
        className={field}
      />
      <ul className="mt-1 max-h-72 overflow-y-auto rounded-[2px] border border-carbon/10 bg-white" aria-label="Resultados">
        {results.map((o) => (
          <li key={o.id}>
            <button
              type="button"
              onClick={() => onChange(o.id)}
              className="grid w-full grid-cols-[2.75rem_minmax(0,1fr)_6.5rem] items-center gap-3 px-2 py-1.5 text-left hover:bg-crudo-100"
            >
              <Thumb src={o.image} />
              <span className="min-w-0">
                <span className="line-clamp-2 text-sm font-medium leading-snug">{o.label}</span>
                <span className="block truncate text-xs text-carbon-500">{o.group}</span>
              </span>
              <span className="text-right text-sm tabular-nums">
                <span className="block whitespace-nowrap">{formatPrice(o.price)}</span>
                <span className={`block whitespace-nowrap text-xs ${o.stock > 0 ? "text-carbon-500" : "text-punzo"}`}>{o.stock > 0 ? `hay ${o.stock}` : "sin stock"}</span>
              </span>
            </button>
          </li>
        ))}
        {!results.length && <li className="px-3 py-3 text-sm text-carbon-500">No hay productos con ese nombre.</li>}
      </ul>
    </div>
  );
}

function Thumb({ src }: { src: string | null }) {
  return src ? (
    <img src={src} alt="" loading="lazy" className="size-11 shrink-0 rounded object-cover" />
  ) : (
    <span className="grid size-11 shrink-0 place-items-center rounded bg-crudo-200 text-[10px] text-carbon-500">Sin foto</span>
  );
}
