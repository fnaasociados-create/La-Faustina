import { formatPrice } from "@/lib/format";

export function Price({
  value,
  compareAt,
  from = false,
  className = "",
}: {
  value: number | null;
  compareAt?: number | null;
  from?: boolean;
  className?: string;
}) {
  if (value === null) return <span className={`opacity-60 ${className}`}>Sin precio</span>;
  return (
    <span className={`inline-flex flex-wrap items-baseline gap-x-2 ${className}`}>
      {from && <span className="text-[0.85em] opacity-60">Desde</span>}
      <span className="tabular-nums">{formatPrice(value)}</span>
      {compareAt && compareAt > value ? (
        <s className="text-[0.85em] opacity-60 tabular-nums">{formatPrice(compareAt)}</s>
      ) : null}
    </span>
  );
}
