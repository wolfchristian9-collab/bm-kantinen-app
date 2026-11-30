import { REZEPT_KATEGORIEN } from './types';

const collator = new Intl.Collator('de', { sensitivity: 'base' });
const gleich = (a: string, b: string) => collator.compare(a.trim(), b.trim()) === 0;

/**
 * Liste der Rezeptkategorien: die in den Einstellungen gepflegte Reihenfolge (sonst die Standardliste),
 * ergänzt um Kategorien, die in Rezepten vorkommen, aber (noch) nicht in der Liste stehen – z. B. nach einem Import.
 */
export function rezeptKategorien(gespeichert: readonly string[] | undefined, verwendet: Iterable<string>): string[] {
  const liste = [...(gespeichert ?? REZEPT_KATEGORIEN)];
  const extra: string[] = [];
  for (const k of verwendet) {
    if (k.trim() && !liste.some((x) => gleich(x, k)) && !extra.some((x) => gleich(x, k))) extra.push(k);
  }
  return [...liste, ...extra.sort(collator.compare)];
}

/** Prüft einen Kategorienamen; liefert eine Fehlermeldung oder null. `alt` = bisheriger Name beim Umbenennen. */
export function pruefeKategorieName(name: string, liste: readonly string[], alt?: string): string | null {
  const n = name.trim();
  if (!n) return 'Bitte einen Namen eingeben.';
  if (n.length > 40) return 'Der Name ist zu lang (höchstens 40 Zeichen).';
  const vorhanden = liste.find((k) => gleich(k, n));
  if (vorhanden && (!alt || !gleich(vorhanden, alt))) return `„${vorhanden}“ gibt es bereits.`;
  return null;
}

export function kategorieUmbenennen(liste: readonly string[], alt: string, neu: string): string[] {
  return liste.map((k) => (k === alt ? neu.trim() : k));
}

export function kategorieEntfernen(liste: readonly string[], name: string): string[] {
  return liste.filter((k) => k !== name);
}

export function kategorieVerschieben(liste: readonly string[], name: string, richtung: -1 | 1): string[] {
  const i = liste.indexOf(name);
  const j = i + richtung;
  if (i < 0 || j < 0 || j >= liste.length) return [...liste];
  const neu = [...liste];
  [neu[i], neu[j]] = [neu[j]!, neu[i]!];
  return neu;
}
