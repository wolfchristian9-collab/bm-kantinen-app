import { describe, expect, it } from 'vitest';
import {
  berechneBestand,
  bestandAbzueglich,
  formatBasis,
  istLeer,
  inventurDifferenz,
  verbrauchBuchungen,
  verrechneLager,
} from '../../src/domain/inventory';
import { aggregateEinkauf } from '../../src/domain/shopping';
import type { Lagerbewegung, Lebensmittel, Rezept } from '../../src/domain/types';

const lm = (id: string, name: string): Lebensmittel => ({ id, name, kategorie: 'Gemüse', basiseinheit: 'g' });
const LM = new Map([lm('kart', 'Kartoffeln'), lm('zwi', 'Zwiebeln'), lm('pet', 'Petersilie')].map((l) => [l.id, l]));
const suppe: Rezept = {
  id: 'r', titel: 'Suppe', kategorie: 'Suppe', tags: [], basisPortionen: 10, schritte: [], erstelltAm: '', geaendertAm: '',
  zutaten: [
    { lebensmittelId: 'kart', menge: 2, einheit: 'kg', sortierung: 0 },
    { lebensmittelId: 'kart', menge: 500, einheit: 'g', sortierung: 1 },
    { lebensmittelId: 'zwi', menge: 300, einheit: 'g', sortierung: 2 },
    { lebensmittelId: 'pet', menge: 1, einheit: 'Bund', sortierung: 3 },
  ],
};
const bew = (lebensmittelId: string, menge: number, einheit: Lagerbewegung['einheit'], typ: Lagerbewegung['typ'] = 'einkauf'): Lagerbewegung => ({
  id: `${lebensmittelId}-${menge}-${einheit}`, lebensmittelId, typ, menge, einheit, datum: '2026-11-28T10:00:00Z',
});
let n = 0;
const neueId = () => `id${n++}`;

describe('Lager', () => {
  it('Bestand = Summe der Bewegungen je Dimension (kg/g zusammen, Bund getrennt)', () => {
    const b = berechneBestand([bew('kart', 5, 'kg'), bew('kart', 500, 'g'), bew('kart', -1, 'kg', 'verbrauch'), bew('pet', 3, 'Bund')]);
    expect(b.get('kart|masse')).toBe(4500);
    expect(b.get('pet|einheit:Bund')).toBe(3);
    expect(formatBasis(4500, 'masse')).toBe('4,5 kg');
  });

  it('Kochen bucht skalierte Zutaten ab – höchstens den vorhandenen Bestand', () => {
    const bestand = berechneBestand([bew('kart', 4, 'kg'), bew('zwi', 2, 'kg')]);
    // 20 Personen = Faktor 2: Kartoffeln 5 kg (nur 4 vorhanden), Zwiebeln 600 g, Petersilie nicht im Lager
    const b = verbrauchBuchungen({ rezept: suppe, personen: 20, bestand, kochId: 'k1', zeitpunkt: 'T', wochenplanEintragId: 'e1', neueId });
    expect(b).toHaveLength(2);
    const kart = b.find((x) => x.lebensmittelId === 'kart')!;
    expect(kart).toMatchObject({ typ: 'verbrauch', menge: -4000, einheit: 'g', bezugKochId: 'k1', bezugWochenplanEintragId: 'e1', notiz: 'Suppe' });
    expect(b.find((x) => x.lebensmittelId === 'zwi')!.menge).toBe(-600);
    const danach = berechneBestand([bew('kart', 4, 'kg'), bew('zwi', 2, 'kg'), ...b]);
    expect(danach.get('kart|masse')).toBe(0);
    expect(danach.get('zwi|masse')).toBe(1400);
  });

  it('Inventur bucht die Differenz zum Soll-Bestand', () => {
    const bestand = berechneBestand([bew('kart', 10, 'kg')]);
    expect(inventurDifferenz(bestand, 'kart', 7.5, 'kg')).toEqual({ menge: -2500, einheit: 'g' });
    expect(inventurDifferenz(bestand, 'kart', 10000, 'g')).toBeNull();
    expect(inventurDifferenz(bestand, 'pet', 2, 'Bund')).toEqual({ menge: 2, einheit: 'Bund' });
  });

  it('Einkaufsliste: Bestand wird abgezogen, gedeckte Positionen separat', () => {
    const bedarf = aggregateEinkauf(
      { eintraege: [{ id: 'e', datum: '2026-11-30', mahlzeitSlot: 'mittagessen', rezeptId: 'r', personen: 10, sortierung: 0 }] },
      new Map([['r', suppe]]),
      LM,
    );
    const { offen, gedeckt } = verrechneLager(bedarf, berechneBestand([bew('kart', 1, 'kg'), bew('zwi', 5, 'kg')]));
    const kart = offen.find((p) => p.lebensmittelId === 'kart')!;
    expect(kart.mengeBasis).toBe(1500);
    expect([kart.anzeigeMenge, kart.anzeigeEinheit]).toEqual([1.5, 'kg']);
    expect(kart.lagerBasis).toBe(1000);
    expect(kart.bedarfBasis).toBe(2500);
    expect(gedeckt.map((p) => p.lebensmittelId)).toEqual(['zwi']);
    expect(gedeckt[0]!.anzeigeMenge).toBe(300);
    expect(offen.find((p) => p.lebensmittelId === 'pet')!.lagerBasis).toBeUndefined();
  });

  it('Reservierungen früherer Wochen verringern den verfügbaren Bestand', () => {
    const bestand = berechneBestand([bew('kart', 3, 'kg')]);
    const reserviert = aggregateEinkauf(
      { eintraege: [{ id: 'x', datum: '2026-11-27', mahlzeitSlot: 'mittagessen', rezeptId: 'r', personen: 10, sortierung: 0 }] },
      new Map([['r', suppe]]),
      LM,
    );
    const verfuegbar = bestandAbzueglich(bestand, reserviert);
    expect(verfuegbar.get('kart|masse')).toBe(500);
    expect(verfuegbar.has('zwi|masse')).toBe(false);
  });

  it('Rundungsreste gelten als leer und bleiben nach dem Kochen nicht zurück', () => {
    expect(berechneBestand([bew('kart', 1.88, 'kg'), { ...bew('kart', -1880, 'g', 'verbrauch'), id: 'v' }]).get('kart|masse')).toBe(0);
    expect(istLeer(0.04, 'einheit:Stück')).toBe(true);
    expect(istLeer(0.3, 'masse')).toBe(false);
    expect(istLeer(0.04, 'masse')).toBe(true);
    // 6,3 Bund Petersilie im Lager, Rezept braucht 6,25 → alles wird abgebucht (kein 0,05-Rest)
    const bestand = berechneBestand([bew('pet', 6.3, 'Bund')]);
    const b = verbrauchBuchungen({ rezept: suppe, personen: 62.5, bestand, kochId: 'k', zeitpunkt: 'T', neueId });
    expect(b.find((x) => x.lebensmittelId === 'pet')!.menge).toBe(-6.3);
  });
});
