import { uuid } from '../domain/ids';
import type { Basiseinheit, Einheit, Lebensmittel, Rezept, Schritt, Zutat } from '../domain/types';
import type { Repositories } from './repositories/interfaces';

/** Grundbestand an Lebensmittel-Stammdaten: [Name, Kategorie, Basiseinheit] */
const STAMMDATEN: [string, string, Basiseinheit][] = [
  ['Kartoffeln', 'Kartoffeln & Beilagen', 'g'],
  ['Spaghetti', 'Trockenware', 'g'],
  ['Basmatireis', 'Trockenware', 'g'],
  ['Weizenmehl', 'Trockenware', 'g'],
  ['Zucker', 'Trockenware', 'g'],
  ['Zwiebeln', 'Gemüse', 'g'],
  ['Knoblauch', 'Gemüse', 'Stück'],
  ['Möhren', 'Gemüse', 'g'],
  ['Lauch', 'Gemüse', 'g'],
  ['Sellerie', 'Gemüse', 'g'],
  ['Paprika', 'Gemüse', 'g'],
  ['Zucchini', 'Gemüse', 'g'],
  ['Blumenkohl', 'Gemüse', 'g'],
  ['Kichererbsen (Dose)', 'Konserven', 'g'],
  ['Gehackte Tomaten (Dose)', 'Konserven', 'g'],
  ['Tomatenmark', 'Konserven', 'g'],
  ['Äpfel', 'Obst', 'g'],
  ['Zitronen', 'Obst', 'Stück'],
  ['Rinderhackfleisch', 'Fleisch & Wurst', 'g'],
  ['Speckwürfel', 'Fleisch & Wurst', 'g'],
  ['Milch', 'Milchprodukte', 'ml'],
  ['Sahne', 'Milchprodukte', 'ml'],
  ['Butter', 'Milchprodukte', 'g'],
  ['Parmesan', 'Milchprodukte', 'g'],
  ['Eier', 'Eier', 'Stück'],
  ['Kokosmilch', 'Konserven', 'ml'],
  ['Gemüsebrühe', 'Öle & Saucen', 'ml'],
  ['Olivenöl', 'Öle & Saucen', 'ml'],
  ['Rapsöl', 'Öle & Saucen', 'ml'],
  ['Salz', 'Gewürze & Kräuter', 'g'],
  ['Pfeffer', 'Gewürze & Kräuter', 'g'],
  ['Currypulver', 'Gewürze & Kräuter', 'g'],
  ['Zimt', 'Gewürze & Kräuter', 'g'],
  ['Majoran', 'Gewürze & Kräuter', 'g'],
  ['Petersilie', 'Gewürze & Kräuter', 'g'],
  ['Muskatnuss', 'Gewürze & Kräuter', 'g'],
  ['Vanillezucker', 'Trockenware', 'g'],
  ['Rosinen', 'Trockenware', 'g'],
  ['Blätterteig', 'Tiefkühl', 'g'],
];

type ZutatSeed = [name: string, menge: number, einheit: Einheit, notiz?: string];

interface RezeptSeed {
  titel: string;
  kategorie: string;
  tags: string[];
  basisPortionen: number;
  zubereitungszeit: number;
  zutaten: ZutatSeed[];
  schritte: [text: string, dauer?: number][];
}

const REZEPTE: RezeptSeed[] = [
  {
    titel: 'Spaghetti Bolognese',
    kategorie: 'Hauptgericht',
    tags: ['Pasta', 'Klassiker'],
    basisPortionen: 10,
    zubereitungszeit: 60,
    zutaten: [
      ['Spaghetti', 1.2, 'kg'],
      ['Rinderhackfleisch', 1.5, 'kg'],
      ['Zwiebeln', 400, 'g', 'fein gewürfelt'],
      ['Möhren', 300, 'g', 'fein gewürfelt'],
      ['Knoblauch', 3, 'Zehe', 'gehackt'],
      ['Gehackte Tomaten (Dose)', 1.6, 'kg'],
      ['Tomatenmark', 100, 'g'],
      ['Olivenöl', 50, 'ml'],
      ['Parmesan', 200, 'g', 'gerieben'],
      ['Salz', 2, 'TL'],
      ['Pfeffer', 1, 'TL'],
    ],
    schritte: [
      ['Zwiebeln, Möhren und Knoblauch in Olivenöl glasig anschwitzen.', 8],
      ['Hackfleisch zugeben und krümelig braten, bis es Farbe bekommt.', 10],
      ['Tomatenmark kurz mitrösten, dann gehackte Tomaten zugeben.', 3],
      ['Sauce mit Salz und Pfeffer würzen und bei schwacher Hitze köcheln lassen.', 30],
      ['Spaghetti in reichlich Salzwasser bissfest kochen und abgießen.', 10],
      ['Mit Sauce anrichten und mit Parmesan bestreuen.'],
    ],
  },
  {
    titel: 'Gemüsecurry mit Kichererbsen',
    kategorie: 'Hauptgericht',
    tags: ['Vegetarisch', 'Vegan'],
    basisPortionen: 10,
    zubereitungszeit: 45,
    zutaten: [
      ['Basmatireis', 800, 'g'],
      ['Blumenkohl', 1, 'kg', 'in Röschen'],
      ['Paprika', 600, 'g', 'in Streifen'],
      ['Zucchini', 600, 'g', 'gewürfelt'],
      ['Zwiebeln', 300, 'g', 'gewürfelt'],
      ['Kichererbsen (Dose)', 800, 'g', 'abgetropft'],
      ['Kokosmilch', 1.2, 'l'],
      ['Gemüsebrühe', 400, 'ml'],
      ['Currypulver', 3, 'EL'],
      ['Rapsöl', 40, 'ml'],
      ['Salz', 2, 'TL'],
    ],
    schritte: [
      ['Reis nach Packungsangabe garen.', 20],
      ['Zwiebeln in Rapsöl anschwitzen, Currypulver kurz mitrösten.', 5],
      ['Blumenkohl, Paprika und Zucchini zugeben und 5 Minuten anbraten.', 5],
      ['Mit Kokosmilch und Brühe ablöschen, Kichererbsen zugeben und köcheln lassen.', 15],
      ['Mit Salz abschmecken und mit Reis servieren.'],
    ],
  },
  {
    titel: 'Kartoffelsuppe',
    kategorie: 'Suppe',
    tags: ['Klassiker', 'Deftig'],
    basisPortionen: 8,
    zubereitungszeit: 40,
    zutaten: [
      ['Kartoffeln', 1.5, 'kg', 'geschält, gewürfelt'],
      ['Möhren', 300, 'g', 'gewürfelt'],
      ['Lauch', 250, 'g', 'in Ringen'],
      ['Sellerie', 200, 'g', 'gewürfelt'],
      ['Zwiebeln', 200, 'g', 'gewürfelt'],
      ['Speckwürfel', 200, 'g'],
      ['Gemüsebrühe', 1.5, 'l'],
      ['Sahne', 200, 'ml'],
      ['Majoran', 1, 'TL'],
      ['Muskatnuss', 1, 'Prise'],
      ['Petersilie', 1, 'Bund', 'gehackt'],
    ],
    schritte: [
      ['Speck und Zwiebeln in einem großen Topf auslassen.', 5],
      ['Gemüse und Kartoffeln zugeben, mit Brühe auffüllen.', 5],
      ['Zugedeckt weich kochen.', 20],
      ['Etwa die Hälfte grob pürieren, Sahne einrühren.', 3],
      ['Mit Majoran, Muskat, Salz und Pfeffer abschmecken, mit Petersilie bestreuen.'],
    ],
  },
  {
    titel: 'Apfelstrudel',
    kategorie: 'Nachtisch',
    tags: ['Süß', 'Vegetarisch'],
    basisPortionen: 12,
    zubereitungszeit: 70,
    zutaten: [
      ['Blätterteig', 750, 'g'],
      ['Äpfel', 1.5, 'kg', 'geschält, in Scheiben'],
      ['Zucker', 120, 'g'],
      ['Vanillezucker', 16, 'g'],
      ['Zimt', 2, 'TL'],
      ['Rosinen', 80, 'g'],
      ['Zitronen', 1, 'Stück', 'Saft'],
      ['Butter', 80, 'g', 'geschmolzen'],
      ['Eier', 1, 'Stück', 'zum Bestreichen'],
    ],
    schritte: [
      ['Äpfel mit Zitronensaft, Zucker, Vanillezucker, Zimt und Rosinen mischen.', 10],
      ['Blätterteig ausrollen, mit Butter bestreichen und die Füllung verteilen.', 10],
      ['Aufrollen, mit verquirltem Ei bestreichen.', 5],
      ['Bei 190 °C goldbraun backen.', 40],
      ['Kurz abkühlen lassen und in Stücke schneiden.'],
    ],
  },
];

/**
 * Legt beim allerersten Start Stammdaten und Demo-Rezepte an.
 * Läuft nur einmal (Flag `demoDatenAngelegt` in den Einstellungen).
 */
export async function seedIfNeeded(r: Repositories): Promise<boolean> {
  const settings = await r.einstellungen.get();
  if (settings.demoDatenAngelegt) return false;
  const vorhandeneRezepte = await r.rezepte.list();
  if (vorhandeneRezepte.length > 0) {
    await r.einstellungen.update({ demoDatenAngelegt: true });
    return false;
  }
  await seedDemoDaten(r);
  await r.einstellungen.update({ demoDatenAngelegt: true });
  return true;
}

export async function seedDemoDaten(r: Repositories): Promise<void> {
  const byName = new Map<string, Lebensmittel>();
  for (const lm of await r.lebensmittel.list()) byName.set(lm.name, lm);
  for (const [name, kategorie, basiseinheit] of STAMMDATEN) {
    if (byName.has(name)) continue;
    const lm: Lebensmittel = { id: uuid(), name, kategorie, basiseinheit };
    await r.lebensmittel.save(lm);
    byName.set(name, lm);
  }
  const now = new Date().toISOString();
  for (const seed of REZEPTE) {
    const zutaten: Zutat[] = seed.zutaten.map(([name, menge, einheit, notiz], i) => {
      const lm = byName.get(name);
      if (!lm) throw new Error(`Seed: Lebensmittel ${name} fehlt`);
      const z: Zutat = { lebensmittelId: lm.id, menge, einheit, sortierung: i };
      if (notiz) z.notiz = notiz;
      return z;
    });
    const schritte: Schritt[] = seed.schritte.map(([text, dauer], i) => {
      const s: Schritt = { nummer: i + 1, text };
      if (dauer) s.dauerMinuten = dauer;
      return s;
    });
    const rezept: Rezept = {
      id: uuid(),
      titel: seed.titel,
      kategorie: seed.kategorie,
      tags: seed.tags,
      basisPortionen: seed.basisPortionen,
      zubereitungszeit: seed.zubereitungszeit,
      zutaten,
      schritte,
      erstelltAm: now,
      geaendertAm: now,
    };
    await r.rezepte.save(rezept);
  }
}
