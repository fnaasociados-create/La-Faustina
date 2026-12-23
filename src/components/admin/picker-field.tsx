"use client";

import { useEffect, useRef, useState } from "react";
import { ProductPicker, type PickerItem } from "./product-picker";

/** El buscador con foto dentro de un formulario común (manda el id en `name`). */
export function PickerField({ id, name, options, placeholder }: { id: string; name: string; options: PickerItem[]; placeholder?: string }) {
  const [value, setValue] = useState("");
  const ref = useRef<HTMLInputElement>(null);
  // Si el formulario se limpia después de guardar, el buscador también.
  useEffect(() => {
    const form = ref.current?.form;
    if (!form) return;
    const onReset = () => setValue("");
    form.addEventListener("reset", onReset);
    return () => form.removeEventListener("reset", onReset);
  }, []);
  return (
    <>
      <input ref={ref} type="hidden" name={name} value={value} />
      <ProductPicker id={id} options={options} value={value} onChange={setValue} placeholder={placeholder} />
    </>
  );
}
