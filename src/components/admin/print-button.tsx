"use client";

export function PrintButton({ label = "Imprimir / Guardar PDF", className = "" }: { label?: string; className?: string }) {
  return (
    <button type="button" onClick={() => window.print()} className={className}>
      {label}
    </button>
  );
}
