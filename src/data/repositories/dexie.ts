import type { KantineDB } from '../db';
import { STANDARD_EINSTELLUNGEN, type Einstellungen, type Rezept, type Wochenplan } from '../../domain/types';
import { uuid } from '../../domain/ids';
import { berechneBestand } from '../../domain/inventory';
import type { ChangeNotifier, DataTopic, Repositories } from './interfaces';

/** Einfacher Ereignisbus: Änderungen werden pro Mikrotask gebündelt gemeldet. */
export class Notifier implements ChangeNotifier {
  private listeners = new Set<(topics: ReadonlySet<DataTopic>) => void>();
  private pending = new Set<DataTopic>();
  private scheduled = false;

  subscribe(listener: (topics: ReadonlySet<DataTopic>) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  emit(...topics: DataTopic[]): void {
    for (const t of topics) this.pending.add(t);
    if (this.scheduled) return;
    this.scheduled = true;
    void Promise.resolve().then(() => {
      const snapshot = new Set(this.pending);
      this.pending.clear();
      this.scheduled = false;
      for (const l of this.listeners) l(snapshot);
    });
  }
}

const collator = new Intl.Collator('de', { sensitivity: 'base' });

export type DexieRepositories = Omit<Repositories, 'backup'> & { notifier: Notifier };

export function createDexieRepositories(db: KantineDB, notifier = new Notifier()): DexieRepositories {
  const repos: DexieRepositories = {
    notifier,
    changes: notifier,

    lebensmittel: {
      async list() {
        const all = await db.lebensmittel.toArray();
        return all.sort((a, b) => collator.compare(a.name, b.name));
      },
      get: (id) => db.lebensmittel.get(id),
      async findByName(name) {
        const n = name.trim().toLocaleLowerCase('de');
        return db.lebensmittel.filter((l) => l.name.trim().toLocaleLowerCase('de') === n).first();
      },
      async save(lm) {
        await db.lebensmittel.put({ ...lm, name: lm.name.trim() });
        notifier.emit('lebensmittel');
      },
      async delete(id) {
        await db.lebensmittel.delete(id);
        notifier.emit('lebensmittel');
      },
      async usageCount(id) {
        return db.rezepte.filter((r) => r.zutaten.some((z) => z.lebensmittelId === id)).count();
      },
    },

    rezepte: {
      async list() {
        return db.rezepte.toArray();
      },
      get: (id) => db.rezepte.get(id),
      async save(rezept) {
        await db.rezepte.put(rezept);
        notifier.emit('rezepte');
      },
      async delete(id) {
        await db.transaction('rw', [db.rezepte, db.fotos, db.wochenplaene], async () => {
          const r = await db.rezepte.get(id);
          if (r?.fotoId) await db.fotos.delete(r.fotoId);
          await db.rezepte.delete(id);
          await db.wochenplaene.toCollection().modify((p: Wochenplan) => {
            p.eintraege = p.eintraege.filter((e) => e.rezeptId !== id);
          });
        });
        notifier.emit('rezepte', 'fotos', 'wochenplaene');
      },
      async duplicate(id) {
        const orig = await db.rezepte.get(id);
        if (!orig) throw new Error('Rezept nicht gefunden');
        const now = new Date().toISOString();
        const copy: Rezept = {
          ...orig,
          id: uuid(),
          titel: `${orig.titel} (Kopie)`,
          zutaten: orig.zutaten.map((z) => ({ ...z })),
          schritte: orig.schritte.map((s) => ({ ...s })),
          tags: [...orig.tags],
          erstelltAm: now,
          geaendertAm: now,
        };
        delete copy.fotoId;
        await db.transaction('rw', [db.rezepte, db.fotos], async () => {
          if (orig.fotoId) {
            const f = await db.fotos.get(orig.fotoId);
            if (f) {
              const fotoId = uuid();
              await db.fotos.put({ ...f, id: fotoId });
              copy.fotoId = fotoId;
            }
          }
          await db.rezepte.put(copy);
        });
        notifier.emit('rezepte', 'fotos');
        return copy;
      },
      async usageCount(id) {
        const plans = await db.wochenplaene.toArray();
        return plans.reduce((n, p) => n + p.eintraege.filter((e) => e.rezeptId === id).length, 0);
      },
    },

    fotos: {
      async get(id) {
        const r = await db.fotos.get(id);
        if (!r) return undefined;
        return {
          id: r.id,
          blob: new Blob([r.data], { type: r.type }),
          thumbnailBlob: new Blob([r.thumbData], { type: r.thumbType }),
        };
      },
      async save(foto) {
        const [data, thumbData] = await Promise.all([blobToArrayBuffer(foto.blob), blobToArrayBuffer(foto.thumbnailBlob)]);
        await db.fotos.put({
          id: foto.id,
          data,
          type: foto.blob.type || 'image/jpeg',
          thumbData,
          thumbType: foto.thumbnailBlob.type || 'image/jpeg',
        });
        notifier.emit('fotos');
      },
      async delete(id) {
        await db.fotos.delete(id);
        notifier.emit('fotos');
      },
    },

    wochenplaene: {
      list: () => db.wochenplaene.orderBy('startdatum').toArray(),
      get: (id) => db.wochenplaene.get(id),
      getByStartdatum: (montag) => db.wochenplaene.where('startdatum').equals(montag).first(),
      async getOrCreate(montag) {
        const existing = await db.wochenplaene.where('startdatum').equals(montag).first();
        if (existing) return existing;
        const settings = await repos.einstellungen.get();
        const plan: Wochenplan = { id: uuid(), startdatum: montag, standardPersonen: settings.standardPersonen, eintraege: [] };
        try {
          await db.wochenplaene.add(plan);
        } catch {
          // parallel angelegt (unique startdatum) – vorhandenen verwenden
          const again = await db.wochenplaene.where('startdatum').equals(montag).first();
          if (again) return again;
          throw new Error('Wochenplan konnte nicht angelegt werden');
        }
        return plan;
      },
      async save(plan) {
        await db.wochenplaene.put(plan);
        notifier.emit('wochenplaene');
      },
    },

    einstellungen: {
      async get(): Promise<Einstellungen> {
        const s = await db.einstellungen.get('app');
        return { ...STANDARD_EINSTELLUNGEN, slots: [...STANDARD_EINSTELLUNGEN.slots], ...s, id: 'app' };
      },
      async update(patch) {
        const current = await repos.einstellungen.get();
        const next: Einstellungen = { ...current, ...patch, id: 'app' };
        await db.einstellungen.put(next);
        notifier.emit('einstellungen');
        return next;
      },
    },

    einkaufsstatus: {
      async get(wochenplanId) {
        return (await db.einkaufsstatus.get(wochenplanId)) ?? { wochenplanId, abgehakt: [], zusatzpositionen: [] };
      },
      async save(status) {
        await db.einkaufsstatus.put(status);
        notifier.emit('einkaufsstatus');
      },
    },

    lager: {
      async listBewegungen(lebensmittelId) {
        const list = lebensmittelId
          ? await db.lagerbewegungen.where('lebensmittelId').equals(lebensmittelId).toArray()
          : await db.lagerbewegungen.toArray();
        return list.sort((a, b) => a.datum.localeCompare(b.datum));
      },
      async buchen(b) {
        await db.lagerbewegungen.put(b);
        notifier.emit('lagerbewegungen');
      },
      async loeschen(id) {
        await db.lagerbewegungen.delete(id);
        notifier.emit('lagerbewegungen');
      },
      async bestand() {
        return berechneBestand(await db.lagerbewegungen.toArray());
      },
    },
  };
  return repos;
}

/** Blob → ArrayBuffer mit Fallback (Blob.arrayBuffer gibt es ab Safari 14). */
export function blobToArrayBuffer(blob: Blob): Promise<ArrayBuffer> {
  if (typeof blob.arrayBuffer === 'function') return blob.arrayBuffer();
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(fr.result as ArrayBuffer);
    fr.onerror = () => reject(fr.error ?? new Error('Datei konnte nicht gelesen werden'));
    fr.readAsArrayBuffer(blob);
  });
}
