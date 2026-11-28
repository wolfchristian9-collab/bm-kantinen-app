import { describe, expect, it } from 'vitest';
import { formatSeit, langeNichtGekocht, rezeptStatistik } from '../../src/domain/statistics';
import type { Kochprotokoll, Rezept } from '../../src/domain/types';

const r = (id: string, titel: string, favorit = false): Rezept => ({
  id, titel, favorit, kategorie: 'Hauptgericht', tags: [], basisPortionen: 4, zutaten: [], schritte: [], erstelltAm: '', geaendertAm: '',
});
const k = (rezeptId: string, datum: string): Kochprotokoll => ({ id: `${rezeptId}${datum}`, rezeptId, datum, zeitpunkt: '', personen: 4 });
const heute = '2026-11-28';

describe('Statistik', () => {
  const protokoll = [k('a', '2026-11-01'), k('a', '2026-11-20'), k('b', '2026-06-01')];
  const plaene = [
    { eintraege: [
      { id: '1', datum: '2026-11-25', mahlzeitSlot: 'mittagessen' as const, rezeptId: 'c', personen: 4, sortierung: 0 },
      { id: '2', datum: '2026-12-01', mahlzeitSlot: 'mittagessen' as const, rezeptId: 'd', personen: 4, sortierung: 0 },
    ] },
  ];
  const stats = rezeptStatistik(protokoll, plaene, heute);

  it('zählt Kochvorgänge und merkt den letzten Termin', () => {
    expect(stats.get('a')).toMatchObject({ anzahlGekocht: 2, zuletztGekocht: '2026-11-20', zuletztVerwendet: '2026-11-20' });
    expect(stats.get('c')).toMatchObject({ anzahlGekocht: 0, zuletztVerwendet: '2026-11-25' });
    expect(stats.get('d')).toMatchObject({ naechsterTermin: '2026-12-01' });
  });

  it('schlägt lange nicht verwendete Rezepte vor (nie zuerst, Favoriten vorn, geplante nicht)', () => {
    const rezepte = [r('a', 'Alpha'), r('b', 'Beta'), r('c', 'Gamma'), r('d', 'Delta'), r('e', 'Epsilon'), r('f', 'Zeta', true)];
    const v = langeNichtGekocht(rezepte, stats, 10).map((x) => x.rezept.id);
    expect(v).toEqual(['f', 'e', 'b', 'a', 'c']);
    expect(v.slice(0, 2)).toEqual(['f', 'e']); // nie verwendet, Favorit zuerst
    expect(v.indexOf('b')).toBeLessThan(v.indexOf('a'));
    expect(v).not.toContain('d'); // bereits geplant
  });

  it('formatiert „zuletzt“ verständlich', () => {
    expect(formatSeit(undefined, heute)).toBe('noch nie');
    expect(formatSeit(heute, heute)).toBe('heute');
    expect(formatSeit('2026-11-27', heute)).toBe('gestern');
    expect(formatSeit('2026-11-23', heute)).toBe('vor 5 Tagen');
    expect(formatSeit('2026-10-31', heute)).toBe('vor 4 Wochen');
    expect(formatSeit('2026-05-01', heute)).toBe('vor 7 Monaten');
  });
});
