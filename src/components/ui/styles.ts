/** Clases reutilizables. Botones con esquinas apenas redondeadas, de rótulo (versalitas), objetivos táctiles de 44px. */
const base =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-[5px] px-6 text-[12px] font-semibold uppercase tracking-[0.16em] transition duration-200 disabled:pointer-events-none disabled:opacity-40";

export const btn = {
  primary: `${base} bg-cuero-800 text-crudo-100 hover:bg-cuero`,
  dark: `${base} bg-carbon text-crudo-100 hover:bg-carbon-700`,
  secondary: `${base} border border-carbon/70 text-carbon hover:bg-carbon hover:text-crudo-100`,
  danger: `${base} border border-punzo/50 text-punzo hover:bg-punzo hover:text-white`,
  small:
    "inline-flex min-h-9 items-center justify-center gap-1.5 rounded-[2px] border border-carbon/20 bg-crudo-100 px-3.5 text-[13px] font-medium text-carbon transition hover:border-carbon/50 disabled:opacity-40",
  /** Para fondos oscuros de la tienda. */
  claro: `${base} bg-crudo-100 text-cuero-900 hover:bg-white`,
  contorno: `${base} border border-crudo-100/60 text-crudo-100 hover:bg-crudo-100 hover:text-cuero-900`,
  link: "inline-flex items-center gap-1 text-[12px] font-semibold uppercase tracking-[0.16em] text-cuero underline-offset-[6px] hover:underline",
};

export const field =
  "block min-h-11 w-full rounded-[2px] border border-carbon/20 bg-crudo-100 px-3.5 py-2.5 text-[15px] text-carbon placeholder:text-carbon-500/80 transition focus:border-cuero focus:outline-none focus:ring-4 focus:ring-cuero/10 disabled:bg-crudo-200 aria-[invalid=true]:border-punzo";

/** Etiqueta de formulario sobre el fondo oscuro de la tienda. */
export const labelTienda = "mb-1.5 block text-[13px] font-medium text-crudo-100/80";

export const label = "mb-1.5 block text-[13px] font-medium text-carbon-700";

export const container = "mx-auto w-full max-w-[1120px] px-5 sm:px-8";
