import type { Lagerbewegung } from './types';
import { toBase } from './units';
import { positionKey, type Lagerbestand } from './shopping';

/**
 * Vorbereitung Lagerverwaltung: Bestand = Summe aller Bewegungen,
 * je Lebensmittel und Einheiten-Dimension (in Basiseinheit).
 */
export function berechneBestand(bewegungen: readonly Lagerbewegung[]): Lagerbestand {
  const bestand: Lagerbestand = new Map();
  for (const b of bewegungen) {
    const base = toBase(b.menge, b.einheit);
    const key = positionKey(b.lebensmittelId, base.dimension);
    bestand.set(key, (bestand.get(key) ?? 0) + base.menge);
  }
  return bestand;
}
