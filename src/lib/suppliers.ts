import type { OfferWithContext } from "@/lib/types";
import { normalizeSearch } from "@/lib/format";

export const QUALITY_LABEL: Record<number, string> = {
  1: "Mala",
  2: "Regular",
  3: "Buena",
  4: "Muy buena",
  5: "Excelente",
};

/** Margen sobre el precio de venta: (precio − costo) / precio. null si no hay precio. */
export function marginPct(price: number | null, cost: number): number | null {
  if (price === null || price <= 0) return null;
  return (price - cost) / price;
}

export function formatPct(v: number | null): string {
  if (v === null) return "—";
  return `${(v * 100).toFixed(0)} %`;
}

/** Demora efectiva: la de la oferta o, si no tiene, la general del proveedor. */
export function effectiveLeadTime(o: Pick<OfferWithContext, "lead_time_days" | "supplier_lead_time_days">) {
  return o.lead_time_days ?? o.supplier_lead_time_days;
}

/**
 * Para un grupo de ofertas de la misma variante, indica cuál es la más barata
 * y cuál la de mejor calidad (desempate por menor costo). Solo ofertas activas
 * de proveedores activos.
 */
export function highlights(offers: OfferWithContext[]) {
  const usable = offers.filter((o) => o.active && o.supplier_active);
  const cheapest = [...usable].sort((a, b) => a.cost - b.cost)[0]?.id ?? null;
  const rated = usable.filter((o) => o.quality !== null);
  const bestQuality = [...rated].sort((a, b) => b.quality! - a.quality! || a.cost - b.cost)[0]?.id ?? null;
  return { cheapest, bestQuality };
}

/** Agrupa ofertas por variante (las no vinculadas quedan en la clave "sin-vincular"). */
export function groupByVariant(offers: OfferWithContext[]) {
  const groups = new Map<string, OfferWithContext[]>();
  for (const o of offers) {
    const key = o.variant_id ?? "sin-vincular";
    groups.set(key, [...(groups.get(key) ?? []), o]);
  }
  for (const list of groups.values()) list.sort((a, b) => a.cost - b.cost);
  return groups;
}

/** Escapa un valor para CSV (separador ;, compatible con Excel en español). */
export function csvCell(v: string | number | null | undefined): string {
  const s = v === null || v === undefined ? "" : String(v);
  const safe = /^[=+\-@]/.test(s) ? `'${s}` : s; // evita inyección de fórmulas
  return /[";\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

// ---------- Recomendación de compra ----------

export type RecoWeights = { price: number; quality: number; lead: number; claims: number };
export const DEFAULT_WEIGHTS: RecoWeights = { price: 40, quality: 35, lead: 15, claims: 10 };

/** "40,35,15,10" -> pesos (valores inválidos caen al default). */
export function parseWeights(raw: string | undefined | null): RecoWeights {
  const n = (raw ?? "").split(",").map((x) => Number(x.trim()));
  if (n.length !== 4 || n.some((x) => !Number.isFinite(x) || x < 0) || n.every((x) => x === 0)) return DEFAULT_WEIGHTS;
  return { price: n[0], quality: n[1], lead: n[2], claims: n[3] };
}

/** Cantidad de referencia para prorratear el envío del proveedor. */
export const REFERENCE_QTY = 10;

/** Costo unitario puesto en el depósito: costo + envío del proveedor prorrateado. */
export function landedUnitCost(o: Pick<OfferWithContext, "cost" | "min_qty" | "supplier_shipping_cost">): number {
  const qty = Math.max(o.min_qty ?? 1, REFERENCE_QTY);
  return o.cost + Math.round((o.supplier_shipping_cost ?? 0) / qty);
}

export type Recommendation = {
  offerId: string;
  score: number;
  reason: string;
  scores: Map<string, number>;
};

/**
 * Elige la oferta que más conviene para UNA variante. No decide solo por precio:
 * pondera costo puesto en depósito, calidad, demora y reclamos.
 */
export function recommend(offers: OfferWithContext[], weights: RecoWeights = DEFAULT_WEIGHTS): Recommendation | null {
  const usable = offers.filter((o) => o.active && o.supplier_active);
  if (!usable.length) return null;
  const landed = new Map(usable.map((o) => [o.id, landedUnitCost(o)]));
  const minCost = Math.min(...landed.values());
  const leads = usable.map((o) => effectiveLeadTime(o)).filter((x): x is number => x !== null);
  const minLead = leads.length ? Math.max(1, Math.min(...leads)) : null;
  const total = weights.price + weights.quality + weights.lead + weights.claims;

  const scores = new Map<string, number>();
  for (const o of usable) {
    const cost = landed.get(o.id)!;
    const priceScore = cost > 0 ? minCost / cost : 1;
    const qualityScore = (o.quality ?? 3) / 5;
    const lead = effectiveLeadTime(o);
    const leadScore = minLead === null || lead === null ? 0.6 : minLead / Math.max(1, lead);
    const claimsScore = 1 / (1 + o.claims_count);
    const s = (weights.price * priceScore + weights.quality * qualityScore + weights.lead * leadScore + weights.claims * claimsScore) / total;
    scores.set(o.id, Math.round(s * 100));
  }

  const best = [...usable].sort((a, b) => scores.get(b.id)! - scores.get(a.id)! || landed.get(a.id)! - landed.get(b.id)!)[0];
  const cheapest = [...usable].sort((a, b) => landed.get(a.id)! - landed.get(b.id)!)[0];
  const parts: string[] = [];
  if (best.id === cheapest.id) {
    parts.push(usable.length > 1 ? "Es la opción más barata puesta en el depósito" : "Única oferta vigente");
  } else {
    const pct = Math.round(((landed.get(best.id)! - landed.get(cheapest.id)!) / landed.get(cheapest.id)!) * 100);
    parts.push(`${pct} % más cara que ${cheapest.supplier_name}`);
    if ((best.quality ?? 0) > (cheapest.quality ?? 0)) parts.push(`pero con calidad ${best.quality ?? "—"} contra ${cheapest.quality ?? "—"}`);
    const bl = effectiveLeadTime(best);
    const cl = effectiveLeadTime(cheapest);
    if (bl !== null && cl !== null && bl < cl) parts.push(`entrega en ${bl} días contra ${cl}`);
    if (best.claims_count < cheapest.claims_count) parts.push(`menos reclamos (${best.claims_count} contra ${cheapest.claims_count})`);
  }
  if (best.min_qty && best.min_qty > 1) parts.push(`compra mínima ${best.min_qty} u.`);
  return { offerId: best.id, score: scores.get(best.id)!, reason: parts.join(", ") + ".", scores };
}

// ---------- Mismo producto con distinto nombre ----------

const STOP = new Set(["de", "del", "la", "el", "los", "las", "con", "y", "en", "para", "por", "x", "un", "una", "demo"]);

function tokens(text: string): Set<string> {
  return new Set(
    normalizeSearch(text)
      .split(" ")
      .map((t) => t.replace(/s$/, "")) // plural simple: mates -> mate
      .filter((t) => t.length >= 3 && !STOP.has(t)),
  );
}

/** Similitud 0..1 entre dos nombres (palabras en común sobre el total). */
export function nameSimilarity(a: string, b: string): number {
  const ta = tokens(a);
  const tb = tokens(b);
  if (!ta.size || !tb.size) return 0;
  let common = 0;
  for (const t of ta) if (tb.has(t)) common++;
  return common / Math.min(ta.size, tb.size) * (common / Math.max(ta.size, tb.size)) ** 0.5;
}

export type MatchCandidate = { variantId: string; label: string; score: number };

/** Sugiere a qué variante de nuestro catálogo corresponde una oferta sin vincular. */
export function suggestMatches(
  text: string,
  variants: { id: string; product: string; variant: string }[],
  limit = 3,
): MatchCandidate[] {
  return variants
    .map((v) => ({ variantId: v.id, label: `${v.product} · ${v.variant}`, score: nameSimilarity(text, `${v.product} ${v.variant}`) }))
    .filter((m) => m.score >= 0.3)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}
