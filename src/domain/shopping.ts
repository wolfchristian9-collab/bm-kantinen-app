import { scaleFactor } from './scaling';
import type { ID, Lebensmittel, Rezept, Wochenplan } from './types';
import { normalize, roundSmart, formatNumber, toBase, type Dimension } from './units';

/** Eine berechnete Position der Einkaufsliste (je Lebensmittel und Einheiten-Dimension). */
export interface EinkaufsPosition {
  /** Stabiler Schlüssel zum Abhaken: `${lebensmittelId}|${dimension}` */
  key: string;
  lebensmittelId: ID;
  name: string;
  kategorie: string;
  dimension: Dimension;
  /** Summe in der Basiseinheit der Dimension (g, ml oder Einheit selbst) */
  mengeBasis: number;
  /** Lesbar normalisiert, z. B. 1,5 + „kg“ */
  anzeigeMenge: number;
  anzeigeEinheit: string;
  /** Titel der Rezepte, in denen das Lebensmittel vorkommt */
  rezepte: string[];
  /** Nur nach Lager-Verrechnung: ursprünglicher Bedarf in Basiseinheit */
  bedarfBasis?: number;
  /** Nur nach Lager-Verrechnung: aus dem Lager gedeckter Anteil in Basiseinheit */
  lagerBasis?: number;
  /** Für diese Woche eingekauft und eingelagert – wird als erledigt angezeigt */
  eingelagert?: boolean;
}

export interface EinkaufsKategorie {
  kategorie: string;
  positionen: EinkaufsPosition[];
}

/** Bestand je Schlüssel (`${lebensmittelId}|${dimension}`) in Basiseinheit. */
export type Lagerbestand = Map<string, number>;

export const positionKey = (lebensmittelId: ID, dim: Dimension): string => `${lebensmittelId}|${dim}`;

/**
 * Summiert alle Zutaten eines Wochenplans, skaliert auf die Personenzahl jedes Eintrags.
 * Masse (g/kg) und Volumen (ml/l) werden zusammengefasst; andere Einheiten werden pro
 * Einheit getrennt geführt und nie vermischt.
 */
export function aggregateEinkauf(
  plan: Pick<Wochenplan, 'eintraege'>,
  rezepte: ReadonlyMap<ID, Rezept>,
  lebensmittel: ReadonlyMap<ID, Lebensmittel>,
): EinkaufsPosition[] {
  const map = new Map<string, EinkaufsPosition>();
  for (const eintrag of plan.eintraege) {
    const rezept = rezepte.get(eintrag.rezeptId);
    if (!rezept) continue;
    const f = scaleFactor(rezept.basisPortionen, eintrag.personen);
    for (const z of rezept.zutaten) {
      if (!(z.menge > 0)) continue;
      const lm = lebensmittel.get(z.lebensmittelId);
      const base = toBase(z.menge * f, z.einheit);
      const key = positionKey(z.lebensmittelId, base.dimension);
      let pos = map.get(key);
      if (!pos) {
        pos = {
          key,
          lebensmittelId: z.lebensmittelId,
          name: lm?.name ?? 'Unbekanntes Lebensmittel',
          kategorie: lm?.kategorie || 'Sonstiges',
          dimension: base.dimension,
          mengeBasis: 0,
          anzeigeMenge: 0,
          anzeigeEinheit: '',
          rezepte: [],
        };
        map.set(key, pos);
      }
      pos.mengeBasis += base.menge;
      if (!pos.rezepte.includes(rezept.titel)) pos.rezepte.push(rezept.titel);
    }
  }
  const result = [...map.values()];
  for (const p of result) applyAnzeige(p);
  return result;
}

function applyAnzeige(p: EinkaufsPosition): void {
  const n = normalize(p.mengeBasis, p.dimension);
  p.anzeigeEinheit = n.einheit;
  p.anzeigeMenge = roundSmart(n.menge, n.einheit);
}

/**
 * Bedarf − Lagerbestand (kompakte Variante ohne Lager-Details, siehe auch `verrechneLager`).
 * Positionen, deren Bedarf vollständig gedeckt ist, entfallen. Ohne Bestand bleibt alles gleich.
 */
export function bedarfAbzueglichBestand(
  bedarf: readonly EinkaufsPosition[],
  bestand: Lagerbestand = new Map(),
): EinkaufsPosition[] {
  const out: EinkaufsPosition[] = [];
  for (const p of bedarf) {
    const vorhanden = Math.max(0, bestand.get(p.key) ?? 0);
    const rest = p.mengeBasis - vorhanden;
    if (rest <= 1e-9) continue;
    const copy: EinkaufsPosition = { ...p, rezepte: [...p.rezepte], mengeBasis: rest };
    applyAnzeige(copy);
    out.push(copy);
  }
  return out;
}

/** Gruppiert nach Lebensmittel-Kategorie, Kategorien und Positionen alphabetisch (deutsch). */
export function groupByKategorie(positionen: readonly EinkaufsPosition[], kategorieReihenfolge: readonly string[] = []): EinkaufsKategorie[] {
  const groups = new Map<string, EinkaufsPosition[]>();
  for (const p of positionen) {
    const list = groups.get(p.kategorie) ?? [];
    list.push(p);
    groups.set(p.kategorie, list);
  }
  const collator = new Intl.Collator('de');
  const rank = (k: string) => {
    const i = kategorieReihenfolge.indexOf(k);
    return i === -1 ? Number.MAX_SAFE_INTEGER : i;
  };
  return [...groups.entries()]
    .sort(([a], [b]) => rank(a) - rank(b) || collator.compare(a, b))
    .map(([kategorie, list]) => ({
      kategorie,
      positionen: list.sort((a, b) => collator.compare(a.name, b.name) || a.dimension.localeCompare(b.dimension)),
    }));
}

/** „1,5 kg“ */
export function formatPosition(p: Pick<EinkaufsPosition, 'anzeigeMenge' | 'anzeigeEinheit'>): string {
  return `${formatNumber(p.anzeigeMenge)} ${p.anzeigeEinheit}`;
}
