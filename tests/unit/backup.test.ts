import { afterEach, describe, expect, it } from 'vitest';
import Dexie from 'dexie';
import { KantineDB } from '../../src/data/db';
import { createRepositories } from '../../src/data';
import { seedIfNeeded } from '../../src/data/seed';
import { arrayBufferToBase64, base64ToArrayBuffer, parseBackup } from '../../src/data/backup';

const names: string[] = [];
let c = 0;
const newDb = () => {
  const n = `backup-${Date.now()}-${c++}`;
  names.push(n);
  return new KantineDB(n);
};
afterEach(async () => {
  while (names.length) await Dexie.delete(names.pop()!);
});

const bytes = (n: number, seed: number) => {
  const b = new Uint8Array(n);
  for (let i = 0; i < n; i++) b[i] = (i * 31 + seed) % 256;
  return b;
};

describe('Backup', () => {
  it('Base64 ist verlustfrei, auch für große Daten', () => {
    const b = bytes(300_000, 7);
    const back = new Uint8Array(base64ToArrayBuffer(arrayBufferToBase64(b.buffer)));
    expect(back).toEqual(b);
  });

  it('Roundtrip inkl. Fotos (ersetzen)', async () => {
    const r1 = createRepositories(newDb());
    await seedIfNeeded(r1);
    const [rez] = await r1.rezepte.list();
    const img = bytes(50_000, 3);
    const thumb = bytes(4_000, 9);
    await r1.fotos.save({ id: 'f1', blob: new Blob([img], { type: 'image/jpeg' }), thumbnailBlob: new Blob([thumb], { type: 'image/jpeg' }) });
    await r1.rezepte.save({ ...rez!, fotoId: 'f1' });
    const plan = await r1.wochenplaene.getOrCreate('2026-11-23');
    await r1.wochenplaene.save({ ...plan, eintraege: [{ id: 'e1', datum: '2026-11-23', mahlzeitSlot: 'mittagessen', rezeptId: rez!.id, personen: 120, sortierung: 0 }] });
    await r1.einkaufsstatus.save({ wochenplanId: plan.id, abgehakt: ['x|masse'], zusatzpositionen: [{ id: 'z', text: 'Servietten', erledigt: false }] });
    await r1.rezepte.setFavorit(rez!.id, true);
    await r1.lager.buchen({ id: 'l1', lebensmittelId: rez!.zutaten[0]!.lebensmittelId, typ: 'einkauf', menge: 50, einheit: 'kg', datum: '2026-11-28' });
    await r1.kochen.gekocht({ rezeptId: rez!.id, personen: 120, datum: '2026-11-23', wochenplanEintragId: 'e1' });

    const json = await r1.backup.exportieren();
    const vorschau = r1.backup.vorschau(json);
    expect(vorschau.anzahl.rezepte).toBe(4);
    expect(vorschau.anzahl.fotos).toBe(1);
    expect(vorschau.anzahl.kochprotokoll).toBe(1);
    expect(vorschau.anzahl.lagerbewegungen).toBeGreaterThanOrEqual(2);

    const r2 = createRepositories(newDb());
    await seedIfNeeded(r2); // andere Demo-Daten mit anderen IDs
    await r2.backup.importieren(json, 'ersetzen');

    expect((await r2.rezepte.list()).map((r) => r.id).sort()).toEqual((await r1.rezepte.list()).map((r) => r.id).sort());
    const foto = await r2.fotos.get('f1');
    expect(new Uint8Array(await foto!.blob.arrayBuffer())).toEqual(img);
    expect(new Uint8Array(await foto!.thumbnailBlob.arrayBuffer())).toEqual(thumb);
    expect(foto!.blob.type).toBe('image/jpeg');
    expect((await r2.wochenplaene.getByStartdatum('2026-11-23'))?.eintraege[0]?.personen).toBe(120);
    expect((await r2.einkaufsstatus.get(plan.id)).zusatzpositionen[0]?.text).toBe('Servietten');
    expect((await r2.einstellungen.get()).demoDatenAngelegt).toBe(true);
    expect((await r2.rezepte.get(rez!.id))?.favorit).toBe(true);
    expect(await r2.kochen.list()).toHaveLength(1);
    expect(await r2.lager.bestand()).toEqual(await r1.lager.bestand());
    // Export der importierten Daten ist inhaltlich identisch
    const again = JSON.parse(await r2.backup.exportieren());
    const orig = JSON.parse(json);
    expect(again.daten.rezepte.length).toBe(orig.daten.rezepte.length);
    expect(again.daten.fotos).toEqual(orig.daten.fotos);
  });

  it('Zusammenführen: Lebensmittel per Name abbilden, neuere Rezepte gewinnen, Wochen vereinigen', async () => {
    const quelle = createRepositories(newDb());
    await seedIfNeeded(quelle);
    const ziel = createRepositories(newDb());
    await seedIfNeeded(ziel);
    const qRez = (await quelle.rezepte.list())[0]!;
    const qPlan = await quelle.wochenplaene.getOrCreate('2026-11-23');
    await quelle.wochenplaene.save({ ...qPlan, eintraege: [{ id: 'q1', datum: '2026-11-23', mahlzeitSlot: 'mittagessen', rezeptId: qRez.id, personen: 10, sortierung: 0 }] });
    const zPlan = await ziel.wochenplaene.getOrCreate('2026-11-23');
    const zRez = (await ziel.rezepte.list())[0]!;
    await ziel.wochenplaene.save({ ...zPlan, eintraege: [{ id: 'z1', datum: '2026-11-24', mahlzeitSlot: 'mittagessen', rezeptId: zRez.id, personen: 20, sortierung: 0 }] });

    await ziel.backup.importieren(await quelle.backup.exportieren(), 'zusammenfuehren');

    const lm = await ziel.lebensmittel.list();
    const namen = lm.map((l) => l.name);
    expect(new Set(namen).size).toBe(namen.length); // keine Duplikate
    expect((await ziel.rezepte.list()).length).toBe(8);
    const importiert = await ziel.rezepte.get(qRez.id);
    for (const z of importiert!.zutaten) expect(lm.some((l) => l.id === z.lebensmittelId)).toBe(true);
    const plan = await ziel.wochenplaene.getByStartdatum('2026-11-23');
    expect(plan?.id).toBe(zPlan.id);
    expect(plan?.eintraege.map((e) => e.id).sort()).toEqual(['q1', 'z1']);
  });

  it('alte Sicherungen: Kategorie „Dessert“ wird zu „Nachtisch“', () => {
    const r = (id: string, kategorie: string) => ({ id, titel: id, kategorie, tags: [], basisPortionen: 1, zutaten: [], schritte: [], erstelltAm: 'x', geaendertAm: 'x' });
    const b = parseBackup(
      JSON.stringify({
        app: 'bm-kantinen-app',
        format: 1,
        schemaVersion: 3,
        daten: { lebensmittel: [], rezepte: [r('a', 'Dessert'), r('b', 'Kuchen & Torten')], fotos: [], wochenplaene: [], einkaufsstatus: [] },
      }),
    );
    expect(b.daten.rezepte.map((x) => x.kategorie)).toEqual(['Nachtisch', 'Kuchen & Torten']);
  });

  it('weist fremde Dateien ab', () => {
    const r = createRepositories(newDb());
    expect(() => r.backup.vorschau('{"foo":1}')).toThrow(/keine Sicherung/);
    expect(() => r.backup.vorschau('nicht json')).toThrow();
  });
});
