"use client";

/* eslint-disable @next/next/no-img-element -- vista previa local de fotos sin subir */
import { useEffect, useMemo, useRef, useState } from "react";
import { btn } from "@/components/ui/styles";
import { compress } from "./image-uploader";

const MAX = 6;

/**
 * Fotos al crear un producto: se sacan o eligen acá mismo, se achican en el
 * celular y viajan con el formulario. La primera es la principal.
 */
export function NewProductPhotos() {
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const hidden = useRef<HTMLInputElement>(null);

  // El input oculto lleva las fotos ya achicadas dentro del formulario.
  useEffect(() => {
    if (!hidden.current) return;
    const dt = new DataTransfer();
    files.forEach((f) => dt.items.add(f));
    hidden.current.files = dt.files;
  }, [files]);
  const urls = useMemo(() => files.map((f) => URL.createObjectURL(f)), [files]);
  useEffect(() => () => urls.forEach((u) => URL.revokeObjectURL(u)), [urls]);

  async function add(list: FileList | null) {
    const picked = Array.from(list ?? []);
    if (!picked.length) return;
    setBusy(true);
    setError(null);
    try {
      const ready: File[] = [];
      for (const f of picked) ready.push(await compress(f));
      setFiles((fs) => [...fs, ...ready].slice(0, MAX));
      if (files.length + ready.length > MAX) setError(`Entran hasta ${MAX} fotos acá. Después podés sumar más.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No pude procesar esa imagen.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-md border border-carbon/10 p-3">
      <p className="mb-2 text-[13px] font-medium text-carbon-700">Fotos</p>
      <input ref={hidden} type="file" name="photos" multiple className="hidden" tabIndex={-1} aria-hidden="true" />
      {urls.length > 0 && (
        <ul className="mb-3 grid grid-cols-3 gap-2 sm:grid-cols-6">
          {urls.map((u, i) => (
            <li key={u} className="relative aspect-square overflow-hidden rounded-md border border-carbon/10 bg-crudo-200">
              <img src={u} alt={`Foto ${i + 1}`} className="size-full object-cover" />
              {i === 0 && <span className="absolute left-1 top-1 rounded bg-cuero px-1.5 py-0.5 text-[10px] font-bold uppercase text-crudo">Principal</span>}
              <button
                type="button"
                onClick={() => setFiles((fs) => fs.filter((_, n) => n !== i))}
                className="absolute right-1 top-1 rounded bg-white/90 px-1.5 text-xs font-semibold text-punzo"
                aria-label={`Quitar foto ${i + 1}`}
              >
                Quitar
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap gap-2">
        <label className={`${btn.secondary} cursor-pointer ${busy ? "pointer-events-none opacity-60" : ""}`}>
          {busy ? "Preparando…" : "Sacar foto"}
          <input type="file" accept="image/*" capture="environment" className="sr-only" disabled={busy} onChange={(e) => { void add(e.currentTarget.files); e.currentTarget.value = ""; }} />
        </label>
        <label className={`${btn.secondary} cursor-pointer ${busy ? "pointer-events-none opacity-60" : ""}`}>
          Elegir de la galería
          <input type="file" accept="image/*,.heic,.heif" multiple className="sr-only" disabled={busy} onChange={(e) => { void add(e.currentTarget.files); e.currentTarget.value = ""; }} />
        </label>
      </div>
      {error && <p role="alert" className="mt-2 text-sm text-punzo">{error}</p>}
    </div>
  );
}
