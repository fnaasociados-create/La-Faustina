"use client";

import { useEffect, useRef } from "react";
import { X } from "lucide-react";

/**
 * Panel modal accesible (menú, búsqueda, mini-carrito):
 * cierra con Esc o tocando afuera, mantiene el foco adentro y lo devuelve al cerrar.
 */
export function Sheet({
  open,
  onClose,
  label,
  side = "right",
  children,
}: {
  open: boolean;
  onClose: () => void;
  label: string;
  side?: "right" | "left" | "top";
  children: React.ReactNode;
}) {
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    document.body.style.overflow = "hidden";
    const focusables = () =>
      [...(panel.current?.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),input,select,textarea,[tabindex]:not([tabindex="-1"])') ?? [])];
    (panel.current?.querySelector<HTMLElement>("[data-autofocus]") ?? focusables()[0])?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "Tab") {
        const els = focusables();
        if (!els.length) return;
        const first = els[0];
        const last = els[els.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
      previous?.focus();
    };
  }, [open, onClose]);

  if (!open) return null;

  const position =
    side === "top"
      ? "inset-x-0 top-0 animate-fade-in rounded-b-3xl"
      : side === "left"
        ? "inset-y-0 left-0 w-full max-w-sm animate-fade-in"
        : "inset-y-0 right-0 w-full max-w-md animate-slide-in-right";

  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label={label}>
      <div className="absolute inset-0 animate-fade-in bg-black/55 backdrop-blur-sm" onClick={onClose} aria-hidden />
      <div ref={panel} className={`absolute flex flex-col bg-negro text-crudo-100 shadow-2xl ${position}`}>
        <button
          type="button"
          onClick={onClose}
          className="absolute right-3 top-3 z-10 flex h-10 w-10 items-center justify-center rounded-full text-crudo-100/80 hover:bg-white/10"
          aria-label="Cerrar"
        >
          <X className="h-5 w-5" strokeWidth={1.75} aria-hidden />
        </button>
        {children}
      </div>
    </div>
  );
}
