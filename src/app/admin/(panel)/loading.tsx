/** Se muestra al instante al cambiar de sección, mientras se cargan los datos. */
export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Cargando" className="animate-pulse">
      <div className="mb-2 h-8 w-64 rounded bg-carbon/10" />
      <div className="mb-8 h-4 w-96 max-w-full rounded bg-carbon/10" />
      <div className="mb-6 grid gap-3 sm:grid-cols-3">
        {[0, 1, 2].map((i) => <div key={i} className="h-20 rounded-lg bg-carbon/5" />)}
      </div>
      <div className="space-y-3">
        {[0, 1, 2, 3].map((i) => <div key={i} className="h-14 rounded-lg bg-carbon/5" />)}
      </div>
      <p className="mt-6 text-sm text-carbon-500">Cargando…</p>
    </div>
  );
}
