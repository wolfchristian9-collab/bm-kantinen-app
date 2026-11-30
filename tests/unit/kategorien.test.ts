import { afterEach, describe, expect, it } from 'vitest';
import Dexie from 'dexie';
import { KantineDB } from '../../src/data/db';
import { createRepositories } from '../../src/data';
import { seedIfNeeded } from '../../src/data/seed';
import { kategorieEntfernen, kategorieUmbenennen, kategorieVerschieben, pruefeKategorieName, rezeptKategorien } from '../../src/domain/kategorien';
import { REZEPT_KATEGORIEN } from '../../src/domain/types';

const names: string[] = [];
afterEach(async () => {
  while (names.length) await Dexie.delete(names.pop()!);
});

describe('Rezeptkategorien', () => {
  it('Standardliste plus in Rezepten verwendete Kategorien', () => {
    expect(rezeptKategorien(undefined, [])).toEqual([...REZEPT_KATEGORIEN]);
    expect(rezeptKategorien(['Suppe', 'Hauptgericht'], ['Kuchen & Torten', 'suppe', 'Brot'])).toEqual(['Suppe', 'Hauptgericht', 'Brot', 'Kuchen & Torten']);
  });

  it('Namensprüfung, Umbenennen, Entfernen, Verschieben', () => {
    const l = ['Suppe', 'Hauptgericht', 'Nachtisch'];
    expect(pruefeKategorieName(' ', l)).toMatch(/Namen/);
    expect(pruefeKategorieName('suppe', l)).toMatch(/gibt es bereits/);
    expect(pruefeKategorieName('Suppe', l, 'Suppe')).toBeNull();
    expect(pruefeKategorieName('Vorspeise', l)).toBeNull();
    expect(kategorieUmbenennen(l, 'Suppe', ' Suppen ')).toEqual(['Suppen', 'Hauptgericht', 'Nachtisch']);
    expect(kategorieEntfernen(l, 'Hauptgericht')).toEqual(['Suppe', 'Nachtisch']);
    expect(kategorieVerschieben(l, 'Nachtisch', -1)).toEqual(['Suppe', 'Nachtisch', 'Hauptgericht']);
    expect(kategorieVerschieben(l, 'Suppe', -1)).toEqual(l);
  });

  it('Repository benennt die Kategorie in allen Rezepten um', async () => {
    const n = `kat-${Date.now()}`;
    names.push(n);
    const r = createRepositories(new KantineDB(n));
    await seedIfNeeded(r);
    const vorher = (await r.rezepte.list()).filter((x) => x.kategorie === 'Suppe').length;
    expect(vorher).toBeGreaterThan(0);
    expect(await r.rezepte.kategorieUmbenennen('Suppe', 'Suppen & Eintöpfe')).toBe(vorher);
    const nachher = await r.rezepte.list();
    expect(nachher.filter((x) => x.kategorie === 'Suppe')).toHaveLength(0);
    expect(nachher.filter((x) => x.kategorie === 'Suppen & Eintöpfe')).toHaveLength(vorher);
  });
});
