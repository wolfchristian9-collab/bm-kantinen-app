import { describe, expect, it } from 'vitest';
import { aggregateEinkauf, bedarfAbzueglichBestand, formatPosition, groupByKategorie } from '../../src/domain/shopping';
import { berechneBestand } from '../../src/domain/inventory';
import type { Lebensmittel, Rezept, Wochenplan } from '../../src/domain/types';

const lm = (id: string, name: string, kategorie: string): Lebensmittel => ({ id, name, kategorie, basiseinheit: 'g' });
const LM = new Map(
  [lm('kart', 'Kartoffeln', 'Gemüse'), lm('milch', 'Milch', 'Milchprodukte'), lm('ei', 'Eier', 'Eier'), lm('salz', 'Salz', 'Gewürze')].map((l) => [l.id, l]),
);

const rezept = (id: string, titel: string, basis: number, zutaten: Rezept['zutaten']): Rezept => ({
  id, titel, kategorie: 'Hauptgericht', tags: [], basisPortionen: basis, zutaten, schritte: [], erstelltAm: '', geaendertAm: '',
});

const R1 = rezept('r1', 'Püree', 4, [
  { lebensmittelId: 'kart', menge: 1, einheit: 'kg', sortierung: 0 },
  { lebensmittelId: 'milch', menge: 250, einheit: 'ml', sortierung: 1 },
  { lebensmittelId: 'salz', menge: 1, einheit: 'TL', sortierung: 2 },
]);
const R2 = rezept('r2', 'Bratkartoffeln', 10, [
  { lebensmittelId: 'kart', menge: 500, einheit: 'g', sortierung: 0 },
  { lebensmittelId: 'ei', menge: 2, einheit: 'Stück', sortierung: 1 },
  { lebensmittelId: 'salz', menge: 5, einheit: 'g', sortierung: 2 },
]);
const REZ = new Map([R1, R2].map((r) => [r.id, r]));

const plan: Wochenplan = {
  id: 'w', startdatum: '2026-11-23', standardPersonen: 40,
  eintraege: [
    { id: 'e1', datum: '2026-11-23', mahlzeitSlot: 'mittagessen', rezeptId: 'r1', personen: 40, sortierung: 0 },
    { id: 'e2', datum: '2026-11-24', mahlzeitSlot: 'mittagessen', rezeptId: 'r2', personen: 100, sortierung: 0 },
    { id: 'e3', datum: '2026-11-25', mahlzeitSlot: 'mittagessen', rezeptId: 'geloescht', personen: 10, sortierung: 0 },
  ],
};

describe('Einkaufsliste', () => {
  const pos = aggregateEinkauf(plan, REZ, LM);
  const byKey = new Map(pos.map((p) => [p.key, p]));

  it('summiert skaliert über Rezepte und Einheiten (kg + g)', () => {
    // 1 kg × 10 + 500 g × 10 = 15 kg
    const k = byKey.get('kart|masse');
    expect(k?.mengeBasis).toBe(15000);
    expect(formatPosition(k!)).toBe('15 kg');
    expect(k?.rezepte).toEqual(['Püree', 'Bratkartoffeln']);
  });

  it('normalisiert ml → l', () => {
    expect(formatPosition(byKey.get('milch|volumen')!)).toBe('2,5 l');
  });

  it('führt nicht umrechenbare Einheiten getrennt', () => {
    expect(byKey.get('salz|einheit:TL')?.mengeBasis).toBe(10);
    expect(byKey.get('salz|masse')?.mengeBasis).toBe(50);
    expect(byKey.get('ei|einheit:Stück')?.mengeBasis).toBe(20);
  });

  it('ignoriert gelöschte Rezepte', () => {
    expect(pos).toHaveLength(5);
  });

  it('gruppiert nach Kategorie', () => {
    const g = groupByKategorie(pos, ['Gemüse']);
    expect(g[0]?.kategorie).toBe('Gemüse');
    expect(g.map((x) => x.kategorie)).toEqual(['Gemüse', 'Eier', 'Gewürze', 'Milchprodukte']);
    expect(g.find((x) => x.kategorie === 'Gewürze')?.positionen).toHaveLength(2);
  });

  it('Bedarf − Lagerbestand (Standard: Bestand 0)', () => {
    expect(bedarfAbzueglichBestand(pos)).toHaveLength(5);
    const bestand = berechneBestand([
      { id: 'b1', lebensmittelId: 'kart', typ: 'einkauf', menge: 10, einheit: 'kg', datum: '2026-11-20' },
      { id: 'b2', lebensmittelId: 'kart', typ: 'verbrauch', menge: -500, einheit: 'g', datum: '2026-11-21' },
      { id: 'b3', lebensmittelId: 'ei', typ: 'einkauf', menge: 30, einheit: 'Stück', datum: '2026-11-21' },
    ]);
    const rest = bedarfAbzueglichBestand(pos, bestand);
    const k = rest.find((p) => p.key === 'kart|masse');
    expect(k?.mengeBasis).toBe(5500);
    expect(formatPosition(k!)).toBe('5,5 kg');
    expect(rest.find((p) => p.key === 'ei|einheit:Stück')).toBeUndefined();
  });
});
