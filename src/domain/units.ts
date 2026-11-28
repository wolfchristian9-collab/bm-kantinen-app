import type { Einheit } from './types';

/**
 * Einheiten-Logik: Umrechnung innerhalb einer Dimension (Masse, Volumen)
 * und lesbare Darstellung im deutschen Format.
 * Nicht umrechenbare Einheiten (Stück, EL, Bund …) bilden je eine eigene Dimension
 * und werden nie mit anderen addiert.
 */

export type Dimension = 'masse' | 'volumen' | `einheit:${string}`;

interface UnitDef {
  dimension: Dimension;
  /** Faktor zur Basiseinheit der Dimension (g bzw. ml) */
  faktor: number;
}

const DEFS: Record<string, UnitDef> = {
  g: { dimension: 'masse', faktor: 1 },
  kg: { dimension: 'masse', faktor: 1000 },
  ml: { dimension: 'volumen', faktor: 1 },
  l: { dimension: 'volumen', faktor: 1000 },
};

export function dimensionOf(einheit: Einheit | string): Dimension {
  return DEFS[einheit]?.dimension ?? `einheit:${einheit}`;
}

/** Basiseinheit einer Dimension (g, ml oder die Einheit selbst). */
export function basisEinheitOf(dim: Dimension): string {
  if (dim === 'masse') return 'g';
  if (dim === 'volumen') return 'ml';
  return dim.slice('einheit:'.length);
}

/** Rechnet eine Menge in die Basiseinheit ihrer Dimension um. */
export function toBase(menge: number, einheit: Einheit | string): { menge: number; dimension: Dimension } {
  const def = DEFS[einheit];
  if (!def) return { menge, dimension: `einheit:${einheit}` };
  return { menge: menge * def.faktor, dimension: def.dimension };
}

export interface NormalisierteMenge {
  menge: number;
  einheit: string;
}

/**
 * Wählt eine sinnvolle Anzeigeeinheit: 1500 g → 1,5 kg, 250 ml → 250 ml, 2000 ml → 2 l.
 * `mengeBasis` ist in der Basiseinheit der Dimension angegeben.
 */
export function normalize(mengeBasis: number, dim: Dimension): NormalisierteMenge {
  if (dim === 'masse') {
    return Math.abs(mengeBasis) >= 1000 ? { menge: mengeBasis / 1000, einheit: 'kg' } : { menge: mengeBasis, einheit: 'g' };
  }
  if (dim === 'volumen') {
    return Math.abs(mengeBasis) >= 1000 ? { menge: mengeBasis / 1000, einheit: 'l' } : { menge: mengeBasis, einheit: 'ml' };
  }
  return { menge: mengeBasis, einheit: basisEinheitOf(dim) };
}

/** Normalisiert eine Menge in beliebiger Einheit (z. B. 0,5 kg bleibt 500 g). */
export function normalizeUnit(menge: number, einheit: Einheit | string): NormalisierteMenge {
  const b = toBase(menge, einheit);
  return normalize(b.menge, b.dimension);
}

/** Sinnvolle Rundung je nach Größenordnung und Einheit. */
export function roundSmart(menge: number, einheit: string): number {
  const abs = Math.abs(menge);
  if (einheit === 'g' || einheit === 'ml') {
    if (abs >= 100) return Math.round(menge);
    if (abs >= 10) return Math.round(menge);
    return Math.round(menge * 10) / 10;
  }
  if (einheit === 'kg' || einheit === 'l') {
    if (abs >= 100) return Math.round(menge * 10) / 10;
    return Math.round(menge * 100) / 100;
  }
  // Stück, EL, TL … : auf Zehntel, ab 10 auf ganze Zahlen (aufgerundet bei Stück)
  if (abs >= 10) return einheit === 'Stück' ? Math.ceil(menge - 1e-9) : Math.round(menge);
  return Math.round(menge * 10) / 10;
}

const numberFormatCache = new Map<number, Intl.NumberFormat>();

/** Zahl im deutschen Format (Komma, Tausenderpunkt), max. `maxDecimals` Nachkommastellen. */
export function formatNumber(value: number, maxDecimals = 2): string {
  let nf = numberFormatCache.get(maxDecimals);
  if (!nf) {
    nf = new Intl.NumberFormat('de-DE', { maximumFractionDigits: maxDecimals, minimumFractionDigits: 0 });
    numberFormatCache.set(maxDecimals, nf);
  }
  // -0 vermeiden
  return nf.format(value === 0 ? 0 : value);
}

/** Formatiert Menge + Einheit, normalisiert und gerundet: „1,5 kg“, „3 Stück“. */
export function formatMenge(menge: number, einheit: Einheit | string): string {
  const n = normalizeUnit(menge, einheit);
  const r = roundSmart(n.menge, n.einheit);
  return `${formatNumber(r)} ${n.einheit}`;
}

/**
 * Parst eine deutsche Zahleneingabe („1,5“, „1.5“, „1.000,5“). Liefert NaN bei ungültiger Eingabe.
 */
export function parseNumber(input: string): number {
  const s = input.trim().replace(/\s/g, '');
  if (s === '') return NaN;
  let normalized = s;
  if (s.includes(',')) {
    // Komma ist Dezimaltrenner, Punkte sind Tausendertrenner
    normalized = s.replace(/\./g, '').replace(',', '.');
  }
  if (!/^-?(\d+\.?\d*|\.\d+)$/.test(normalized)) return NaN;
  return Number(normalized);
}
