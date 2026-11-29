import { describe, expect, it } from 'vitest';
import { basiseinheitFuer, parseZusatz } from '../../src/domain/zusatz';

describe('parseZusatz', () => {
  it.each([
    ['2 Kisten Wasser', { name: 'Wasser', menge: 2, einheit: 'Stück' }],
    ['500g Hackfleisch', { name: 'Hackfleisch', menge: 500, einheit: 'g' }],
    ['Milch 3 l', { name: 'Milch', menge: 3, einheit: 'l' }],
    ['1,5 kg Äpfel', { name: 'Äpfel', menge: 1.5, einheit: 'kg' }],
    ['3x Joghurt', { name: 'Joghurt', menge: 3, einheit: 'Stück' }],
    ['2 rote Paprika', { name: 'rote Paprika', menge: 2, einheit: 'Stück' }],
    ['Eier 30', { name: 'Eier', menge: 30, einheit: 'Stück' }],
    ['Servietten', { name: 'Servietten' }],
    ['  Senf  ', { name: 'Senf' }],
  ])('%s', (text, erwartet) => {
    expect(parseZusatz(text)).toEqual(erwartet);
  });

  it('Basiseinheit passend zur Einheit', () => {
    expect(basiseinheitFuer('kg')).toBe('g');
    expect(basiseinheitFuer('l')).toBe('ml');
    expect(basiseinheitFuer('Packung')).toBe('Stück');
  });
});
