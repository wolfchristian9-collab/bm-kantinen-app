import type { ISODate, Wochentage } from './types';

/** Datums-Hilfen ohne Abhängigkeiten. Arbeitet mit lokalen Kalendertagen. */

export const WOCHENTAG_KURZ = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'] as const;
export const WOCHENTAG_LANG = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'] as const;

function pad(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

export function toISODate(d: Date): ISODate {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function parseISODate(s: ISODate): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1, 12, 0, 0, 0);
}

export function addDays(s: ISODate, days: number): ISODate {
  const d = parseISODate(s);
  d.setDate(d.getDate() + days);
  return toISODate(d);
}

/** Montag der Woche, in der `s` liegt. */
export function mondayOf(s: ISODate): ISODate {
  const d = parseISODate(s);
  const dow = (d.getDay() + 6) % 7; // 0 = Montag
  d.setDate(d.getDate() - dow);
  return toISODate(d);
}

/** 0 = Montag … 6 = Sonntag */
export function weekdayIndex(s: ISODate): number {
  return (parseISODate(s).getDay() + 6) % 7;
}

/** ISO-8601-Kalenderwoche und zugehöriges Jahr. */
export function isoWeek(s: ISODate): { woche: number; jahr: number } {
  const d = parseISODate(s);
  const target = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12);
  const dow = (target.getDay() + 6) % 7;
  target.setDate(target.getDate() - dow + 3); // Donnerstag dieser Woche
  const jahr = target.getFullYear();
  const firstThursday = new Date(jahr, 0, 4, 12);
  const firstDow = (firstThursday.getDay() + 6) % 7;
  firstThursday.setDate(firstThursday.getDate() - firstDow + 3);
  const woche = 1 + Math.round((target.getTime() - firstThursday.getTime()) / (7 * 24 * 3600 * 1000));
  return { woche, jahr };
}

export function weekDays(monday: ISODate, wochentage: Wochentage): ISODate[] {
  const n = wochentage === 'mo-so' ? 7 : 5;
  return Array.from({ length: n }, (_, i) => addDays(monday, i));
}

/** „30.11.2026“ */
export function formatDatum(s: ISODate): string {
  const [y, m, d] = s.split('-');
  return `${d}.${m}.${y}`;
}

/** „30.11.“ */
export function formatDatumKurz(s: ISODate): string {
  const [, m, d] = s.split('-');
  return `${d}.${m}.`;
}

/** „KW 49 · 30.11.–04.12.2026“ */
export function formatWoche(monday: ISODate, wochentage: Wochentage): string {
  const { woche } = isoWeek(monday);
  const days = weekDays(monday, wochentage);
  const last = days[days.length - 1] ?? monday;
  return `KW ${woche} · ${formatDatumKurz(monday)}–${formatDatum(last)}`;
}

/** Zeitpunkt deutsch: „28.11.2026, 14:05“ */
export function formatZeitpunkt(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '–';
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}, ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Ganze Tage zwischen zwei Zeitpunkten. */
export function daysBetween(fromIso: string, to: Date): number {
  const from = new Date(fromIso).getTime();
  if (Number.isNaN(from)) return Infinity;
  return Math.floor((to.getTime() - from) / (24 * 3600 * 1000));
}
