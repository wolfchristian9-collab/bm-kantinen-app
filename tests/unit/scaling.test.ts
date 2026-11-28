import { describe, expect, it } from 'vitest';
import { clampPersonen, scaleFactor, scaleMenge, scaleZutaten } from '../../src/domain/scaling';

describe('Skalierung', () => {
  it('berechnet Faktoren', () => {
    expect(scaleFactor(10, 250)).toBe(25);
    expect(scaleFactor(4, 1)).toBe(0.25);
    expect(scaleFactor(0, 10)).toBe(1);
  });

  it('skaliert Mengen für 1 bis mehrere hundert Personen', () => {
    expect(scaleMenge(1.2, 10, 300)).toBeCloseTo(36);
    expect(scaleMenge(400, 8, 1)).toBe(50);
  });

  it('skaliert Zutaten sortiert und unverändert im Original', () => {
    const rezept = {
      basisPortionen: 4,
      zutaten: [
        { lebensmittelId: 'b', menge: 2, einheit: 'Stück' as const, sortierung: 1 },
        { lebensmittelId: 'a', menge: 500, einheit: 'g' as const, sortierung: 0 },
      ],
    };
    const s = scaleZutaten(rezept, 10);
    expect(s.map((z) => z.lebensmittelId)).toEqual(['a', 'b']);
    expect(s[0]?.menge).toBe(1250);
    expect(s[1]?.menge).toBe(5);
    expect(rezept.zutaten[1]?.menge).toBe(500);
  });

  it('begrenzt Personen', () => {
    expect(clampPersonen(0)).toBe(1);
    expect(clampPersonen(12.6)).toBe(13);
    expect(clampPersonen(Number.NaN)).toBe(1);
    expect(clampPersonen(100000)).toBe(9999);
  });
});
