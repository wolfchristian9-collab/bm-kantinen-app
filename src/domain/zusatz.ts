import type { Basiseinheit, Einheit } from './types';
import { dimensionOf } from './units';

/** Freitext einer zusätzlichen Einkaufsposition, zerlegt in Menge, Einheit und Lebensmittel. */
export interface ZusatzAngabe {
  name: string;
  menge?: number;
  einheit?: Einheit;
}

/** Schreibweisen → App-Einheit. Gebinde ohne eigene Einheit (Kiste, Flasche …) zählen als Stück. */
const EINHEIT_ALIAS: Record<string, Einheit> = {
  g: 'g',
  gr: 'g',
  gramm: 'g',
  kg: 'kg',
  kilo: 'kg',
  ml: 'ml',
  l: 'l',
  liter: 'l',
  stück: 'Stück',
  stk: 'Stück',
  st: 'Stück',
  x: 'Stück',
  el: 'EL',
  tl: 'TL',
  bund: 'Bund',
  dose: 'Dose',
  dosen: 'Dose',
  packung: 'Packung',
  packungen: 'Packung',
  pack: 'Packung',
  pck: 'Packung',
  pkg: 'Packung',
  päckchen: 'Packung',
  scheibe: 'Scheibe',
  scheiben: 'Scheibe',
  zehe: 'Zehe',
  zehen: 'Zehe',
  kiste: 'Stück',
  kisten: 'Stück',
  flasche: 'Stück',
  flaschen: 'Stück',
  glas: 'Stück',
  gläser: 'Stück',
  becher: 'Stück',
  beutel: 'Stück',
  netz: 'Stück',
  netze: 'Stück',
  tüte: 'Stück',
  tüten: 'Stück',
  rolle: 'Stück',
  rollen: 'Stück',
  karton: 'Stück',
  kartons: 'Stück',
};

const ZAHL = String.raw`(\d+(?:[.,]\d+)?)`;
const EINHEIT_WORT = String.raw`([A-Za-zÄÖÜäöüß]+\.?)`;

function einheitVon(wort: string | undefined): Einheit | undefined {
  if (!wort) return undefined;
  return EINHEIT_ALIAS[wort.replace(/\.$/, '').toLocaleLowerCase('de')];
}

function zahl(s: string): number {
  return Number(s.replace(',', '.'));
}

/**
 * „2 Kisten Wasser“ → Wasser, 2 Stück; „Milch 3 l“ → Milch, 3 l; „500g Hack“ → Hack, 500 g;
 * „Servietten“ → nur Name.
 */
export function parseZusatz(text: string): ZusatzAngabe {
  const t = text.trim().replace(/\s+/g, ' ');
  // Menge vorne: „2 Kisten Wasser“, „500g Hack“, „3x Joghurt“
  let m = new RegExp(String.raw`^${ZAHL}\s*${EINHEIT_WORT}?\s+(.+)$`).exec(t);
  if (m) {
    const [, z = '', wort, rest = ''] = m;
    const einheit = einheitVon(wort);
    const name = einheit ? rest : `${wort ?? ''} ${rest}`.trim();
    if (name) return { name, menge: zahl(z), einheit: einheit ?? 'Stück' };
  }
  // Menge hinten: „Milch 3 l“, „Eier 30“
  m = new RegExp(String.raw`^(.+?)\s+${ZAHL}\s*${EINHEIT_WORT}?$`).exec(t);
  if (m) {
    const [, name = '', z = '', wort] = m;
    const einheit = einheitVon(wort);
    if (!wort || einheit) return { name, menge: zahl(z), einheit: einheit ?? 'Stück' };
  }
  return { name: t };
}

/** Basiseinheit für ein neu anzulegendes Lebensmittel passend zur gebuchten Einheit. */
export function basiseinheitFuer(einheit: Einheit): Basiseinheit {
  const dim = dimensionOf(einheit);
  return dim === 'masse' ? 'g' : dim === 'volumen' ? 'ml' : 'Stück';
}
