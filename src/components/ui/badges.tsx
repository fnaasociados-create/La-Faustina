export function DemoBadge({ className = "" }: { className?: string }) {
  return (
    <span
      title="Producto ficticio de demostración"
      className={`inline-flex items-center rounded-[2px] bg-carbon/85 px-2 py-0.5 text-[11px] font-semibold tracking-wide text-white backdrop-blur ${className}`}
    >
      DEMO
    </span>
  );
}

const tones = {
  neutral: "bg-crudo-200 text-carbon-700",
  ok: "bg-campo/12 text-campo",
  warn: "bg-tierra text-cuero-800",
  danger: "bg-punzo/10 text-punzo",
  dark: "bg-carbon text-white",
} as const;

export function Badge({ children, tone = "neutral" }: { children: React.ReactNode; tone?: keyof typeof tones }) {
  return <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${tones[tone]}`}>{children}</span>;
}
