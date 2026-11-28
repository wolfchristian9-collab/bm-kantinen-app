import { describe, expect, it } from 'vitest';
import { formatMenge, formatNumber, normalize, normalizeUnit, parseNumber, toBase, dimensionOf } from '../../src/domain/units';

describe('Einheiten', () => {
  it('ordnet Dimensionen zu', () => {
    expect(dimensionOf('g')).toBe('masse');
    expect(dimensionOf('kg')).toBe('masse');
    expect(dimensionOf('l')).toBe('volumen');
    expect(dimensionOf('Stück')).toBe('einheit:Stück');
    expect(dimensionOf('EL')).toBe('einheit:EL');
  });

  it('rechnet in Basiseinheit um', () => {
    expect(toBase(1.5, 'kg')).toEqual({ menge: 1500, dimension: 'masse' });
    expect(toBase(0.25, 'l')).toEqual({ menge: 250, dimension: 'volumen' });
    expect(toBase(3, 'Stück')).toEqual({ menge: 3, dimension: 'einheit:Stück' });
  });

  it('normalisiert g ↔ kg und ml ↔ l', () => {
    expect(normalize(1500, 'masse')).toEqual({ menge: 1.5, einheit: 'kg' });
    expect(normalize(999, 'masse')).toEqual({ menge: 999, einheit: 'g' });
    expect(normalize(2000, 'volumen')).toEqual({ menge: 2, einheit: 'l' });
    expect(normalizeUnit(0.5, 'kg')).toEqual({ menge: 500, einheit: 'g' });
    expect(normalizeUnit(4, 'EL')).toEqual({ menge: 4, einheit: 'EL' });
  });

  it('formatiert deutsch', () => {
    expect(formatMenge(1500, 'g')).toBe('1,5 kg');
    expect(formatMenge(12345, 'g')).toBe('12,35 kg');
    expect(formatMenge(250, 'ml')).toBe('250 ml');
    expect(formatMenge(3.3333, 'g')).toBe('3,3 g');
    expect(formatMenge(2.5, 'Stück')).toBe('2,5 Stück');
    expect(formatMenge(12.2, 'Stück')).toBe('13 Stück');
    expect(formatMenge(1234567, 'ml')).toBe('1.234,6 l');
    expect(formatNumber(1234.5)).toBe('1.234,5');
  });

  it('parst deutsche Zahleneingaben', () => {
    expect(parseNumber('1,5')).toBe(1.5);
    expect(parseNumber('1.5')).toBe(1.5);
    expect(parseNumber('1.000,5')).toBe(1000.5);
    expect(parseNumber(' 200 ')).toBe(200);
    expect(parseNumber('abc')).toBeNaN();
    expect(parseNumber('')).toBeNaN();
  });
});
