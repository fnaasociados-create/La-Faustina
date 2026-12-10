"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { togglePublishAction } from "@/app/admin/actions";

/** Botón Publicado / Oculto que se cambia con un toque, sin entrar al producto. */
export function PublishToggle({ productId, active }: { productId: string; active: boolean }) {
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() =>
        start(async () => {
          await togglePublishAction(productId);
          router.refresh();
        })
      }
      title={active ? "Tocá para ocultarlo de la tienda" : "Tocá para publicarlo en la tienda"}
      className={`rounded-full px-2.5 py-1 text-xs font-semibold transition disabled:opacity-50 ${active ? "bg-campo/15 text-campo hover:bg-campo/25" : "bg-carbon/10 text-carbon-700 hover:bg-carbon/20"}`}
    >
      {pending ? "…" : active ? "● Publicado" : "○ Oculto"}
    </button>
  );
}
