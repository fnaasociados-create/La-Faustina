"use client";

import { startTransition, useActionState, useRef, useState } from "react";
import type { ActionState } from "@/app/admin/actions";
import { btn, field, label } from "@/components/ui/styles";
import { Feedback } from "./action-form";

const MAX_SIDE = 1600;

/** Reduce la imagen a 1600px y la convierte a WebP en el navegador antes de subirla. */
async function compress(file: File): Promise<File> {
  if (!file.type.startsWith("image/")) return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/webp", 0.85));
    if (!blob) return file;
    return new File([blob], file.name.replace(/\.\w+$/, "") + ".webp", { type: "image/webp" });
  } catch {
    return file;
  }
}

export function ImageUploader({ action }: { action: (prev: ActionState, fd: FormData) => Promise<ActionState> }) {
  const [state, formAction, pending] = useActionState(action, {});
  const [busy, setBusy] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const file = fd.get("image");
    if (file instanceof File && file.size) {
      setBusy(true);
      fd.set("image", await compress(file));
      setBusy(false);
    }
    startTransition(() => formAction(fd));
    formRef.current?.reset();
  }

  return (
    <form ref={formRef} onSubmit={onSubmit} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <div>
          <label className={label} htmlFor="image">Imagen (JPG, PNG o WebP)</label>
          <input id="image" name="image" type="file" accept="image/jpeg,image/png,image/webp" required className="block w-full text-sm file:mr-3 file:rounded-md file:border-0 file:bg-crudo-200 file:px-3 file:py-2 file:text-sm file:font-semibold" />
        </div>
        <div>
          <label className={label} htmlFor="alt">Texto alternativo</label>
          <input id="alt" name="alt" placeholder="Ej.: mate de calabaza con virola" className={field} />
        </div>
        <button type="submit" disabled={busy || pending} className={btn.secondary}>
          {busy ? "Optimizando…" : pending ? "Subiendo…" : "Subir"}
        </button>
      </div>
      <p className="text-xs text-carbon-500">Se optimiza automáticamente (máx. 1600 px, WebP) para cuidar el espacio gratuito.</p>
      <Feedback state={state} />
    </form>
  );
}
