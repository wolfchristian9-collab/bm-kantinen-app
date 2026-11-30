/**
 * Domain-Typen der KochApp.
 * Reine Datentypen – keine Abhängigkeit zu UI oder Datenbank.
 * Datumswerte werden als ISO-Strings gespeichert (Tage: "YYYY-MM-DD", Zeitpunkte: volle ISO-Zeit).
 */

export type ID = string;
/** Kalendertag im Format YYYY-MM-DD (lokale Zeit). */
export type ISODate = string;
/** Zeitpunkt als ISO-8601-String. */
export type ISODateTime = string;

/** Basiseinheiten der Lebensmittel-Stammdaten. */
export const BASISEINHEITEN = ['g', 'ml', 'Stück'] as const;
export type Basiseinheit = (typeof BASISEINHEITEN)[number];

/** Alle in Rezepten erlaubten Einheiten. */
export const EINHEITEN = [
  'g',
  'kg',
  'ml',
  'l',
  'Stück',
  'EL',
  'TL',
  'Prise',
  'Bund',
  'Dose',
  'Packung',
  'Scheibe',
  'Zehe',
] as const;
export type Einheit = (typeof EINHEITEN)[number];

export const LEBENSMITTEL_KATEGORIEN = [
  'Gemüse',
  'Obst',
  'Kartoffeln & Beilagen',
  'Fleisch & Wurst',
  'Fisch',
  'Milchprodukte',
  'Eier',
  'Trockenware',
  'Backwaren',
  'Gewürze & Kräuter',
  'Öle & Saucen',
  'Konserven',
  'Tiefkühl',
  'Getränke',
  'Sonstiges',
] as const;

export interface Lebensmittel {
  id: ID;
  name: string;
  kategorie: string;
  basiseinheit: Basiseinheit;
  notiz?: string;
}

export interface Zutat {
  lebensmittelId: ID;
  menge: number;
  einheit: Einheit;
  sortierung: number;
  /** z. B. „gewürfelt“ */
  notiz?: string;
}

export interface Schritt {
  nummer: number;
  text: string;
  dauerMinuten?: number;
}

export interface Rezept {
  id: ID;
  titel: string;
  kategorie: string;
  tags: string[];
  basisPortionen: number;
  zutaten: Zutat[];
  schritte: Schritt[];
  fotoId?: ID;
  /** Zubereitungszeit in Minuten */
  zubereitungszeit?: number;
  /** Als Lieblingsrezept markiert */
  favorit?: boolean;
  erstelltAm: ISODateTime;
  geaendertAm: ISODateTime;
}

export const REZEPT_KATEGORIEN = [
  'Hauptgericht',
  'Beilage',
  'Suppe',
  'Salat',
  'Nachtisch',
  'Frühstück',
  'Snack',
] as const;

export interface Foto {
  id: ID;
  blob: Blob;
  thumbnailBlob: Blob;
}

export type MahlzeitSlotId = 'fruehstueck' | 'mittagessen' | 'abendessen' | 'dessert';

export interface MahlzeitSlot {
  id: MahlzeitSlotId;
  name: string;
}

export const ALLE_SLOTS: readonly MahlzeitSlot[] = [
  { id: 'fruehstueck', name: 'Frühstück' },
  { id: 'mittagessen', name: 'Mittagessen' },
  // interne ID bleibt „dessert“ (gespeicherte Wochenpläne), angezeigt wird „Kaffee“
  { id: 'dessert', name: 'Kaffee' },
  { id: 'abendessen', name: 'Abendessen' },
];

/** Frühere Namen von Rezeptkategorien → aktueller Name (Migration und Sicherungs-Import). */
export const KATEGORIE_UMBENENNUNGEN: Readonly<Record<string, string>> = { Dessert: 'Nachtisch' };

export interface WochenplanEintrag {
  id: ID;
  datum: ISODate;
  mahlzeitSlot: MahlzeitSlotId;
  rezeptId: ID;
  personen: number;
  sortierung: number;
}

export interface Wochenplan {
  id: ID;
  /** Montag der Woche */
  startdatum: ISODate;
  standardPersonen: number;
  eintraege: WochenplanEintrag[];
}

export type Wochentage = 'mo-fr' | 'mo-so';

export interface Einstellungen {
  id: 'app';
  wochentage: Wochentage;
  /** Aktive Slots in Anzeigereihenfolge */
  slots: MahlzeitSlotId[];
  standardPersonen: number;
  letzteSicherung?: ISODateTime;
  installHinweisAusgeblendet?: boolean;
  demoDatenAngelegt?: boolean;
  /** Einkaufsliste zieht den Lagerbestand ab (Standard: an) */
  lagerBeruecksichtigen?: boolean;
  /** Selbst gepflegte Rezeptkategorien in Anzeigereihenfolge (fehlt: Standardliste) */
  rezeptKategorien?: string[];
}

export const STANDARD_EINSTELLUNGEN: Einstellungen = {
  id: 'app',
  wochentage: 'mo-fr',
  slots: ['mittagessen'],
  standardPersonen: 50,
};

export interface Zusatzposition {
  id: ID;
  text: string;
  erledigt: boolean;
  /** Über „Abgehakte einlagern“ ins Lager gebucht */
  eingelagert?: boolean;
}

export interface Einkaufsstatus {
  wochenplanId: ID;
  /** Schlüssel der abgehakten berechneten Positionen */
  abgehakt: string[];
  zusatzpositionen: Zusatzposition[];
  /** Schlüssel der Positionen, die über „Abgehakte einlagern“ ins Lager gebucht wurden (gelten als eingekauft) */
  eingelagert?: string[];
}

export type LagerbewegungTyp = 'einkauf' | 'verbrauch' | 'korrektur' | 'verdorben';

export const LAGERBEWEGUNG_TYP_NAME: Record<LagerbewegungTyp, string> = {
  einkauf: 'Zugang',
  verbrauch: 'Verbrauch',
  korrektur: 'Inventur',
  verdorben: 'Verdorben/Entnahme',
};

/** Buchungsjournal der Lagerverwaltung. Bestand = Summe der Bewegungen. */
export interface Lagerbewegung {
  id: ID;
  lebensmittelId: ID;
  typ: LagerbewegungTyp;
  /** Vorzeichenbehaftet: Einkauf positiv, Verbrauch/Verdorben negativ, Korrektur beides. */
  menge: number;
  einheit: Einheit;
  datum: ISODateTime;
  mhd?: ISODate;
  bezugWochenplanEintragId?: ID;
  /** Verbrauchsbuchung, die durch „Gekocht“ entstanden ist (für Rückgängig) */
  bezugKochId?: ID;
  /** z. B. Rezepttitel beim Verbrauch */
  notiz?: string;
}

/** Ein Eintrag im Kochprotokoll: Rezept wurde gekocht (Grundlage für Statistik und Lagerverbrauch). */
export interface Kochprotokoll {
  id: ID;
  rezeptId: ID;
  /** Tag, an dem gekocht wurde */
  datum: ISODate;
  /** Zeitpunkt der Buchung */
  zeitpunkt: ISODateTime;
  personen: number;
  /** Gesetzt, wenn aus dem Wochenplan heraus gekocht */
  wochenplanEintragId?: ID;
}
