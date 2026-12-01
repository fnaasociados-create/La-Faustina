"use client";

import { startTransition, useActionState, useRef, useState } from "react";
import type { ActionState } from "@/app/admin/actions";
import { btn, field, label } from "@/components/ui/styles";
import { Feedback } from "./action-form";

const MAX_SIDE = 1600;

const OK_TYPES = ["image/jpeg", "image/png", "image/webp"];

function toBlob(canvas: HTMLCanvasElement, type: string, quality: number) {
  return new Promise<Blob | null>((r) => canvas.toBlob(r, type, quality));
}

/**
 * Acepta cualquier foto que el navegador pueda abrir (JPG, PNG, WebP, HEIC del
 * iPhone, GIF, etc.), la reduce a 1600px y la convierte a WebP. Safari no sabe
 * generar WebP: en ese caso la guarda como JPG. El tipo del archivo final sale
 * siempre de lo que realmente generó el navegador.
 */
async function compress(file: File): Promise<File> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    if (OK_TYPES.includes(file.type)) return file;
    throw new Error("No pude abrir esa imagen. Probá con otra foto o exportala como JPG.");
  }
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close?.();

  let blob = await toBlob(canvas, "image/webp", 0.85);
  if (!blob || blob.type !== "image/webp") blob = await toBlob(canvas, "image/jpeg", 0.85);
  if (!blob || !OK_TYPES.includes(blob.type)) {
    if (OK_TYPES.includes(file.type)) return file;
    throw new Error("No pude convertir esa imagen. Probá con otra foto.");
  }
  const ext = blob.type === "image/webp" ? "webp" : blob.type === "image/png" ? "png" : "jpg";
  const base = file.name.replace(/\.[^.]+$/, "") || "foto";
  return new File([blob], `${base}.${ext}`, { type: blob.type });
}

export function ImageUploader({ action }: { action: (prev: ActionState, fd: FormData) => Promise<ActionState> }) {
  const [state, formAction, pending] = useActionState(action, {});
  const [busy, setBusy] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const file = fd.get("image");
    setLocalError(null);
    if (file instanceof File && file.size) {
      setBusy(true);
      try {
        fd.set("image", await compress(file));
      } catch (err) {
        setLocalError(err instanceof Error ? err.message : "No pude procesar esa imagen.");
        return;
      } finally {
        setBusy(false);
      }
    }
    startTransition(() => formAction(fd));
    formRef.current?.reset();
  }

  return (
    <form ref={formRef} onSubmit={onSubmit} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <div>
          <label className={label} htmlFor="image">Imagen (cualquier foto)</label>
          <input id="image" name="image" type="file" accept="image/*,.heic,.heif" required className="block w-full text-sm file:mr-3 file:rounded-md file:border-0 file:bg-crudo-200 file:px-3 file:py-2 file:text-sm file:font-semibold" />
        </div>
        <div>
          <label className={label} htmlFor="alt">Texto alternativo</label>
          <input id="alt" name="alt" placeholder="Ej.: mate de calabaza con virola" className={field} />
        </div>
        <button type="submit" disabled={busy || pending} className={btn.secondary}>
          {busy ? "Optimizando…" : pending ? "Subiendo…" : "Subir"}
        </button>
      </div>
      <p className="text-xs text-carbon-500">Se optimiza automáticamente (máx. 1600 px) para cuidar el espacio gratuito.</p>
      {localError ? <p role="alert" className="mt-3 rounded-md bg-punzo/10 px-3 py-2 text-sm text-punzo">{localError}</p> : <Feedback state={state} />}
    </form>
  );
}
