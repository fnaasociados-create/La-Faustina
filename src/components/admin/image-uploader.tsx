"use client";

import { startTransition, useActionState, useRef, useState } from "react";
import type { ActionState } from "@/app/admin/actions";
import { btn } from "@/components/ui/styles";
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
export async function compress(file: File): Promise<File> {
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

  /** Sube una o varias fotos, de a una (en el orden elegido). */
  async function upload(files: File[]) {
    setLocalError(null);
    setBusy(true);
    try {
      for (const file of files.slice(0, 10)) {
        const fd = new FormData();
        fd.set("image", await compress(file));
        fd.set("alt", "");
        startTransition(() => formAction(fd));
      }
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : "No pude procesar esa imagen.");
    } finally {
      setBusy(false);
      formRef.current?.reset();
    }
  }

  const working = busy || pending;
  return (
    <form ref={formRef} onSubmit={(e) => e.preventDefault()} className="space-y-2">
      <div className="flex flex-wrap gap-2">
        <label className={`${btn.primary} cursor-pointer ${working ? "pointer-events-none opacity-60" : ""}`}>
          {busy ? "Preparando…" : pending ? "Subiendo…" : "Sacar foto"}
          <input
            type="file"
            accept="image/*"
            capture="environment"
            className="sr-only"
            disabled={working}
            onChange={(e) => {
              const fs = Array.from(e.currentTarget.files ?? []);
              if (fs.length) void upload(fs);
            }}
          />
        </label>
        <label className={`${btn.secondary} cursor-pointer ${working ? "pointer-events-none opacity-60" : ""}`}>
          + Elegir fotos
          <input
            name="image"
            type="file"
            accept="image/*,.heic,.heif"
            multiple
            className="sr-only"
            disabled={working}
            onChange={(e) => {
              const fs = Array.from(e.currentTarget.files ?? []);
              if (fs.length) void upload(fs);
            }}
          />
        </label>
      </div>
      <p className="text-xs text-carbon-500">Sacala con la cámara o elegí varias de la galería (hasta 10 por vez). Se suben solas, achicadas para que la tienda cargue rápido.</p>
      {localError ? <p role="alert" className="mt-3 rounded-md bg-punzo/10 px-3 py-2 text-sm text-punzo">{localError}</p> : <Feedback state={state} />}
    </form>
  );
}
