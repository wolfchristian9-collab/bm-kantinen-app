import { afterEach, describe, expect, it } from 'vitest';
import Dexie from 'dexie';
import { KantineDB, SCHEMA_V1, SCHEMA_V2, CURRENT_SCHEMA_VERSION } from '../../src/data/db';
import { createRepositories } from '../../src/data';
import { seedIfNeeded } from '../../src/data/seed';

let counter = 0;
const names: string[] = [];
const freshName = () => {
  const n = `test-db-${Date.now()}-${counter++}`;
  names.push(n);
  return n;
};

afterEach(async () => {
  while (names.length) await Dexie.delete(names.pop()!);
});

describe('DB-Migrationen', () => {
  it('migriert Schema v1 → v2 (lagerbewegungen, tags, Namen getrimmt)', async () => {
    const name = freshName();
    const v1 = new Dexie(name);
    v1.version(1).stores(SCHEMA_V1);
    await v1.open();
    await v1.table('lebensmittel').put({ id: 'l1', name: '  Möhren ', kategorie: 'Gemüse', basiseinheit: 'g' });
    await v1.table('rezepte').put({
      id: 'r1', titel: 'Alt', kategorie: 'Suppe', basisPortionen: 4, zutaten: [], schritte: [], erstelltAm: 'x', geaendertAm: 'x',
    });
    v1.close();

    const db = new KantineDB(name);
    await db.open();
    expect(db.verno).toBe(CURRENT_SCHEMA_VERSION);
    expect(db.tables.map((t) => t.name)).toContain('lagerbewegungen');
    expect((await db.rezepte.get('r1'))?.tags).toEqual([]);
    expect((await db.lebensmittel.get('l1'))?.name).toBe('Möhren');
    await db.lagerbewegungen.put({ id: 'b1', lebensmittelId: 'l1', typ: 'einkauf', menge: 5, einheit: 'kg', datum: '2026-11-28' });
    expect(await db.lagerbewegungen.count()).toBe(1);
    db.close();
  });

  it('legt eine neue DB direkt in aktueller Version an und seedet Demo-Daten einmalig', async () => {
    const db = new KantineDB(freshName());
    const r = createRepositories(db);
    expect(await seedIfNeeded(r)).toBe(true);
    expect(await seedIfNeeded(r)).toBe(false);
    const rezepte = await r.rezepte.list();
    expect(rezepte.length).toBeGreaterThanOrEqual(3);
    const lm = await r.lebensmittel.list();
    for (const rez of rezepte) for (const z of rez.zutaten) expect(lm.some((l) => l.id === z.lebensmittelId)).toBe(true);
    db.close();
  });

  it('Repositories: Duplizieren, Löschen entfernt Wochenplan-Einträge, Lagerbestand', async () => {
    const db = new KantineDB(freshName());
    const r = createRepositories(db);
    await seedIfNeeded(r);
    const [rez] = await r.rezepte.list();
    const kopie = await r.rezepte.duplicate(rez!.id);
    expect(kopie.titel).toContain('(Kopie)');
    const plan = await r.wochenplaene.getOrCreate('2026-11-23');
    await r.wochenplaene.save({
      ...plan,
      eintraege: [{ id: 'e', datum: '2026-11-23', mahlzeitSlot: 'mittagessen', rezeptId: kopie.id, personen: 5, sortierung: 0 }],
    });
    expect(await r.rezepte.usageCount(kopie.id)).toBe(1);
    await r.rezepte.delete(kopie.id);
    expect((await r.wochenplaene.get(plan.id))?.eintraege).toHaveLength(0);
    const lmId = rez!.zutaten[0]!.lebensmittelId;
    await r.lager.buchen({ id: 'b', lebensmittelId: lmId, typ: 'einkauf', menge: 2, einheit: 'kg', datum: '2026-11-28' });
    expect((await r.lager.bestand()).get(`${lmId}|masse`)).toBe(2000);
    db.close();
  });

  it('migriert Schema v2 → aktuell (Kochprotokoll, Favoriten-Feld, Dessert → Nachtisch) ohne Datenverlust', async () => {
    const name = freshName();
    const v2 = new Dexie(name);
    v2.version(1).stores(SCHEMA_V1);
    v2.version(2).stores(SCHEMA_V2);
    await v2.open();
    await v2.table('rezepte').put({
      id: 'r1', titel: 'Alt', kategorie: 'Suppe', tags: [], basisPortionen: 4, zutaten: [], schritte: [], erstelltAm: 'x', geaendertAm: 'x',
    });
    await v2.table('rezepte').put({
      id: 'r2', titel: 'Pudding', kategorie: 'Dessert', tags: [], basisPortionen: 4, zutaten: [], schritte: [], erstelltAm: 'x', geaendertAm: 'x',
    });
    await v2.table('lagerbewegungen').put({ id: 'b1', lebensmittelId: 'l1', typ: 'einkauf', menge: 5, einheit: 'kg', datum: '2026-11-28' });
    v2.close();

    const db = new KantineDB(name);
    await db.open();
    expect(db.verno).toBe(CURRENT_SCHEMA_VERSION);
    expect((await db.rezepte.get('r1'))?.favorit).toBe(false);
    expect((await db.rezepte.get('r1'))?.kategorie).toBe('Suppe');
    expect((await db.rezepte.get('r2'))?.kategorie).toBe('Nachtisch');
    expect(await db.lagerbewegungen.count()).toBe(1);
    expect(db.tables.map((t) => t.name)).toContain('kochprotokoll');
    db.close();
  });

  it('„Gekocht“ protokolliert, bucht Lagerverbrauch ab und ist rückgängig zu machen', async () => {
    const db = new KantineDB(freshName());
    const r = createRepositories(db);
    await seedIfNeeded(r);
    const suppe = (await r.rezepte.list()).find((x) => x.titel === 'Kartoffelsuppe')!;
    const kart = suppe.zutaten.find((z) => z.einheit === 'kg')!; // 1,5 kg Kartoffeln für 8 Personen
    await r.lager.buchen({ id: 'z', lebensmittelId: kart.lebensmittelId, typ: 'einkauf', menge: 10, einheit: 'kg', datum: '2026-11-28' });

    const { eintrag, abgebucht } = await r.kochen.gekocht({ rezeptId: suppe.id, personen: 16, datum: '2026-11-28', wochenplanEintragId: 'e1' });
    expect(abgebucht).toBe(1);
    expect((await r.lager.bestand()).get(`${kart.lebensmittelId}|masse`)).toBe(7000);
    // gleicher Wochenplan-Eintrag wird nicht doppelt gebucht
    const nochmal = await r.kochen.gekocht({ rezeptId: suppe.id, personen: 16, datum: '2026-11-28', wochenplanEintragId: 'e1' });
    expect(nochmal.eintrag.id).toBe(eintrag.id);
    expect(await r.kochen.list()).toHaveLength(1);

    await r.kochen.rueckgaengig(eintrag.id);
    expect(await r.kochen.list()).toHaveLength(0);
    expect((await r.lager.bestand()).get(`${kart.lebensmittelId}|masse`)).toBe(10000);

    // Favorit setzen; Löschen des Rezepts entfernt seine Statistik
    await r.rezepte.setFavorit(suppe.id, true);
    expect((await r.rezepte.get(suppe.id))?.favorit).toBe(true);
    await r.kochen.gekocht({ rezeptId: suppe.id, personen: 8, datum: '2026-11-28' });
    await r.rezepte.delete(suppe.id);
    expect(await r.kochen.list()).toHaveLength(0);
    db.close();
  });
});
