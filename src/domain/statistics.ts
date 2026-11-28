import type { ID, ISODate, Kochprotokoll, Rezept, Wochenplan } from './types';

/** Kennzahlen je Rezept aus Kochprotokoll und Wochenplänen. */
export interface RezeptStatistik {
  /** Wie oft wurde das Rezept als „gekocht“ gebucht */
  anzahlGekocht: number;
  zuletztGekocht?: ISODate;
  /** Letzter Tag, an dem es gekocht oder (in der Vergangenheit) eingeplant war */
  zuletztVerwendet?: ISODate;
  /** Nächster geplanter Termin ab heute */
  naechsterTermin?: ISODate;
}

const max = (a: ISODate | undefined, b: ISODate | undefined) => (!a ? b : !b ? a : a > b ? a : b);

/**
 * „Verwendet“ zählt, was gekocht oder an einem vergangenen Tag eingeplant war –
 * so liefern die Vorschläge auch dann sinnvolle Ergebnisse, wenn nicht jedes Gericht als gekocht gebucht wird.
 */
export function rezeptStatistik(
  protokoll: readonly Kochprotokoll[],
  plaene: readonly Pick<Wochenplan, 'eintraege'>[],
  heute: ISODate,
): Map<ID, RezeptStatistik> {
  const stats = new Map<ID, RezeptStatistik>();
  const get = (id: ID) => {
    let s = stats.get(id);
    if (!s) {
      s = { anzahlGekocht: 0 };
      stats.set(id, s);
    }
    return s;
  };
  for (const k of protokoll) {
    const s = get(k.rezeptId);
    s.anzahlGekocht++;
    s.zuletztGekocht = max(s.zuletztGekocht, k.datum);
    s.zuletztVerwendet = max(s.zuletztVerwendet, k.datum);
  }
  for (const p of plaene) {
    for (const e of p.eintraege) {
      const s = get(e.rezeptId);
      if (e.datum < heute) s.zuletztVerwendet = max(s.zuletztVerwendet, e.datum);
      else if (!s.naechsterTermin || e.datum < s.naechsterTermin) s.naechsterTermin = e.datum;
    }
  }
  return stats;
}

export interface Vorschlag {
  rezept: Rezept;
  statistik: RezeptStatistik;
}

/**
 * Rezepte, die am längsten nicht verwendet wurden (nie verwendete zuerst).
 * Bereits für die Zukunft eingeplante Rezepte werden nicht vorgeschlagen; bei Gleichstand gewinnen Favoriten.
 */
export function langeNichtGekocht(
  rezepte: readonly Rezept[],
  stats: ReadonlyMap<ID, RezeptStatistik>,
  limit = 6,
): Vorschlag[] {
  const collator = new Intl.Collator('de', { sensitivity: 'base' });
  return rezepte
    .map((rezept) => ({ rezept, statistik: stats.get(rezept.id) ?? { anzahlGekocht: 0 } }))
    .filter((v) => !v.statistik.naechsterTermin)
    .sort((a, b) => {
      const da = a.statistik.zuletztVerwendet ?? '';
      const db = b.statistik.zuletztVerwendet ?? '';
      if (da !== db) return da < db ? -1 : 1;
      if (!!a.rezept.favorit !== !!b.rezept.favorit) return a.rezept.favorit ? -1 : 1;
      return collator.compare(a.rezept.titel, b.rezept.titel);
    })
    .slice(0, limit);
}

/** „heute“, „gestern“, „vor 3 Tagen“, „vor 2 Wochen“, „vor 4 Monaten“, „noch nie“ */
export function formatSeit(datum: ISODate | undefined, heute: ISODate): string {
  if (!datum) return 'noch nie';
  const tage = Math.round((Date.parse(`${heute}T12:00:00`) - Date.parse(`${datum}T12:00:00`)) / 86400000);
  if (tage <= 0) return 'heute';
  if (tage === 1) return 'gestern';
  if (tage < 14) return `vor ${tage} Tagen`;
  if (tage < 60) return `vor ${Math.floor(tage / 7)} Wochen`;
  const monate = Math.floor(tage / 30);
  if (monate < 24) return `vor ${monate} Monaten`;
  return `vor ${Math.floor(tage / 365)} Jahren`;
}
