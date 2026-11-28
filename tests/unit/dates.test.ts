import { describe, expect, it } from 'vitest';
import { addDays, formatWoche, isoWeek, mondayOf, weekDays } from '../../src/domain/dates';

describe('Datum', () => {
  it('findet den Montag', () => {
    expect(mondayOf('2026-11-28')).toBe('2026-11-23');
    expect(mondayOf('2026-11-23')).toBe('2026-11-23');
    expect(mondayOf('2026-11-29')).toBe('2026-11-23');
  });
  it('berechnet ISO-Kalenderwochen', () => {
    expect(isoWeek('2026-11-23').woche).toBe(48);
    expect(isoWeek('2021-01-03')).toEqual({ woche: 53, jahr: 2020 });
    expect(isoWeek('2024-12-30')).toEqual({ woche: 1, jahr: 2025 });
  });
  it('liefert Wochentage und Format', () => {
    expect(weekDays('2026-11-23', 'mo-fr')).toHaveLength(5);
    expect(weekDays('2026-11-23', 'mo-so')[6]).toBe('2026-11-29');
    expect(addDays('2026-12-28', 7)).toBe('2027-01-04');
    expect(formatWoche('2026-11-23', 'mo-fr')).toBe('KW 48 · 23.11.–27.11.2026');
  });
});
