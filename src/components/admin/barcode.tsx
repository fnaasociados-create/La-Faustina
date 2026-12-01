import { code128Bars } from "@/lib/code128";

/** Código de barras Code128 en SVG (se imprime nítido a cualquier tamaño). */
export function Barcode({ value, height = 48, className = "", showText = true }: { value: string; height?: number; className?: string; showText?: boolean }) {
  const { bars, width } = code128Bars(value);
  return (
    <svg viewBox={`0 0 ${width} ${height + (showText ? 14 : 0)}`} className={className} role="img" aria-label={`Código de barras ${value}`} preserveAspectRatio="none">
      {bars.map((b) => <rect key={b.x} x={b.x} y={0} width={b.w} height={height} fill="#000" />)}
      {showText && (
        <text x={width / 2} y={height + 11} textAnchor="middle" fontFamily="ui-monospace, Menlo, monospace" fontSize="10" fill="#000">
          {value}
        </text>
      )}
    </svg>
  );
}
