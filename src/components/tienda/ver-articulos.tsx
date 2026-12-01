"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { btn } from "@/components/ui/styles";

/**
 * Botón "Ver artículos" del inicio: aparece recién cuando la persona intenta bajar
 * (rueda del mouse, deslizar en el celular o flechas del teclado).
 * Con el teclado (Tab) también se muestra al recibir el foco.
 */
export function VerArticulos() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (visible) return;
    let inicioY: number | null = null;
    const mostrar = () => setVisible(true);
    const onWheel = (e: WheelEvent) => e.deltaY > 0 && mostrar();
    const onTouchStart = (e: TouchEvent) => (inicioY = e.touches[0]?.clientY ?? null);
    const onTouchMove = (e: TouchEvent) => {
      const y = e.touches[0]?.clientY;
      if (inicioY !== null && y !== undefined && inicioY - y > 20) mostrar();
    };
    const onKey = (e: KeyboardEvent) => ["ArrowDown", "PageDown", " ", "End"].includes(e.key) && mostrar();
    window.addEventListener("wheel", onWheel, { passive: true });
    window.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("touchmove", onTouchMove, { passive: true });
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("wheel", onWheel);
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("keydown", onKey);
    };
  }, [visible]);

  return (
    <div
      className={`pointer-events-none absolute inset-x-0 bottom-16 flex justify-center transition duration-700 ease-[var(--ease-apple)] focus-within:translate-y-0 focus-within:opacity-100 ${
        visible ? "translate-y-0 opacity-100" : "translate-y-4 opacity-0"
      }`}
    >
      <Link href="/productos" className={`${btn.dark} ${visible ? "pointer-events-auto" : ""} focus:pointer-events-auto`}>Ver artículos</Link>
    </div>
  );
}
