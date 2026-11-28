import type { Rezept, Zutat } from './types';

/** Skalierungsfaktor von Basis-Portionen auf Ziel-Personen. */
export function scaleFactor(basisPortionen: number, personen: number): number {
  if (!(basisPortionen > 0) || !(personen >= 0)) return 1;
  return personen / basisPortionen;
}

/** Skaliert eine einzelne Menge. */
export function scaleMenge(menge: number, basisPortionen: number, personen: number): number {
  return menge * scaleFactor(basisPortionen, personen);
}

/** Liefert die Zutaten eines Rezepts skaliert auf die angegebene Personenzahl (sortiert). */
export function scaleZutaten(rezept: Pick<Rezept, 'zutaten' | 'basisPortionen'>, personen: number): Zutat[] {
  const f = scaleFactor(rezept.basisPortionen, personen);
  return [...rezept.zutaten]
    .sort((a, b) => a.sortierung - b.sortierung)
    .map((z) => ({ ...z, menge: z.menge * f }));
}

/** Begrenzung für Personeneingaben in der UI (1 bis 9999). */
export function clampPersonen(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.min(9999, Math.max(1, Math.round(value)));
}
