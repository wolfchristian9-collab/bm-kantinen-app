import type { Einheit, ID, ISODateTime, Lagerbewegung, Rezept } from './types';
import { scaleFactor } from './scaling';
import { basisEinheitOf, formatNumber, normalize, roundSmart, toBase, type Dimension } from './units';
import { positionKey, type EinkaufsPosition, type Lagerbestand } from './shopping';

/**
 * Lagerverwaltung: Bestand = Summe aller Bewegungen,
 * je Lebensmittel und Einheiten-Dimension (in Basiseinheit g / ml / Einheit).
 */
export function berechneBestand(bewegungen: readonly Lagerbewegung[]): Lagerbestand {
  const bestand: Lagerbestand = new Map();
  for (const b of bewegungen) {
    const base = toBase(b.menge, b.einheit);
    const key = positionKey(b.lebensmittelId, base.dimension);
    bestand.set(key, (bestand.get(key) ?? 0) + base.menge);
  }
  // Gleitkomma-Reste (z. B. 1,88 kg = 1879,9999… g) glätten
  for (const [k, v] of bestand) bestand.set(k, Math.round(v * 1e6) / 1e6);
  return bestand;
}

/**
 * true, wenn eine Menge in der Anzeige 0 ergibt (z. B. 0,04 Stück oder 0,3 g) –
 * solche Rundungsreste gelten als „nicht vorrätig“ und werden nicht angezeigt oder verrechnet.
 */
export function istLeer(mengeBasis: number, dim: Dimension): boolean {
  const n = normalize(mengeBasis, dim);
  return roundSmart(n.menge, n.einheit) === 0;
}

/** Zerlegt einen Bestandsschlüssel `${lebensmittelId}|${dimension}`. */
export function parseBestandKey(key: string): { lebensmittelId: ID; dimension: Dimension } {
  const i = key.indexOf('|');
  return { lebensmittelId: key.slice(0, i), dimension: key.slice(i + 1) as Dimension };
}

/** Menge in Basiseinheit lesbar: 2500 g → „2,5 kg“. */
export function formatBasis(mengeBasis: number, dim: Dimension): string {
  const n = normalize(mengeBasis, dim);
  return `${formatNumber(roundSmart(n.menge, n.einheit))} ${n.einheit}`;
}

/** Einheit, in der Buchungen einer Dimension gespeichert werden (g, ml oder die Einheit selbst). */
export function buchungsEinheit(dim: Dimension): Einheit {
  return basisEinheitOf(dim) as Einheit;
}

/**
 * Verbrauchsbuchungen für ein gekochtes Rezept.
 * Es wird nur abgebucht, was im Lager vorhanden ist (Bestand fällt nie unter 0):
 * Lebensmittel, die gar nicht im Lager geführt werden, bleiben unberührt.
 */
export function verbrauchBuchungen(opts: {
  rezept: Rezept;
  personen: number;
  bestand: Lagerbestand;
  kochId: ID;
  zeitpunkt: ISODateTime;
  wochenplanEintragId?: ID;
  neueId: () => ID;
}): Lagerbewegung[] {
  const { rezept, personen } = opts;
  const verfuegbar = new Map(opts.bestand);
  const f = scaleFactor(rezept.basisPortionen, personen);
  const summe = new Map<string, { lebensmittelId: ID; dimension: Dimension; menge: number }>();
  for (const z of rezept.zutaten) {
    if (!(z.menge > 0)) continue;
    const base = toBase(z.menge * f, z.einheit);
    const key = positionKey(z.lebensmittelId, base.dimension);
    const s = summe.get(key) ?? { lebensmittelId: z.lebensmittelId, dimension: base.dimension, menge: 0 };
    s.menge += base.menge;
    summe.set(key, s);
  }
  const out: Lagerbewegung[] = [];
  for (const [key, s] of summe) {
    const vorhanden = Math.max(0, verfuegbar.get(key) ?? 0);
    let ab = Math.min(vorhanden, s.menge);
    // keinen Rundungsrest (z. B. 0,05 Stück) im Lager zurücklassen
    if (istLeer(vorhanden - ab, s.dimension)) ab = vorhanden;
    if (ab <= 1e-9) continue;
    verfuegbar.set(key, vorhanden - ab);
    out.push({
      id: opts.neueId(),
      lebensmittelId: s.lebensmittelId,
      typ: 'verbrauch',
      menge: -ab,
      einheit: buchungsEinheit(s.dimension),
      datum: opts.zeitpunkt,
      bezugKochId: opts.kochId,
      ...(opts.wochenplanEintragId ? { bezugWochenplanEintragId: opts.wochenplanEintragId } : {}),
      notiz: rezept.titel,
    });
  }
  return out;
}

/** Korrekturbuchung für eine Inventur: Ist-Bestand eingeben → Differenz wird gebucht. */
export function inventurDifferenz(bestand: Lagerbestand, lebensmittelId: ID, istMenge: number, einheit: Einheit): { menge: number; einheit: Einheit } | null {
  const ist = toBase(istMenge, einheit);
  const soll = bestand.get(positionKey(lebensmittelId, ist.dimension)) ?? 0;
  const diff = ist.menge - soll;
  if (Math.abs(diff) < 1e-9) return null;
  return { menge: diff, einheit: buchungsEinheit(ist.dimension) };
}

/** Bestand abzüglich bereits verplanter Mengen (z. B. Einträge früherer Wochen, die noch gekocht werden). */
export function bestandAbzueglich(bestand: Lagerbestand, reserviert: readonly EinkaufsPosition[]): Lagerbestand {
  const out: Lagerbestand = new Map(bestand);
  for (const r of reserviert) {
    if (!out.has(r.key)) continue;
    out.set(r.key, Math.max(0, (out.get(r.key) ?? 0) - r.mengeBasis));
  }
  return out;
}

/** Ergebnis der Verrechnung von Bedarf und Lagerbestand. */
export interface LagerVerrechnung {
  /** Was noch eingekauft werden muss (ggf. reduziert, mit Angabe des Lageranteils) */
  offen: EinkaufsPosition[];
  /** Positionen, die vollständig aus dem Lager gedeckt sind */
  gedeckt: EinkaufsPosition[];
}

/**
 * Bedarf − Lagerbestand. Reduzierte Positionen behalten den ursprünglichen Bedarf (`bedarfBasis`)
 * und den Lageranteil (`lagerBasis`), damit die Liste das anzeigen kann.
 */
export function verrechneLager(bedarf: readonly EinkaufsPosition[], bestand: Lagerbestand): LagerVerrechnung {
  const offen: EinkaufsPosition[] = [];
  const gedeckt: EinkaufsPosition[] = [];
  for (const p of bedarf) {
    const vorhanden = Math.max(0, bestand.get(p.key) ?? 0);
    if (istLeer(vorhanden, p.dimension)) {
      offen.push(p);
      continue;
    }
    const ausLager = Math.min(vorhanden, p.mengeBasis);
    const rest = p.mengeBasis - ausLager;
    const copy = mitMenge(p, rest);
    copy.bedarfBasis = p.mengeBasis;
    copy.lagerBasis = ausLager;
    if (istLeer(rest, p.dimension)) gedeckt.push(mitMenge(copy, p.mengeBasis));
    else offen.push(copy);
  }
  return { offen, gedeckt };
}

function mitMenge(p: EinkaufsPosition, mengeBasis: number): EinkaufsPosition {
  const n = normalize(mengeBasis, p.dimension);
  return { ...p, rezepte: [...p.rezepte], mengeBasis, anzeigeEinheit: n.einheit, anzeigeMenge: roundSmart(n.menge, n.einheit) };
}
