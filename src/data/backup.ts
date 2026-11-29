import { CURRENT_SCHEMA_VERSION, type FotoRecord, type KantineDB } from './db';
import type { BackupService, BackupVorschau, ImportModus } from './repositories/interfaces';
import type { Notifier } from './repositories/dexie';
import type {
  Einkaufsstatus,
  Einstellungen,
  Kochprotokoll,
  Lagerbewegung,
  Lebensmittel,
  Rezept,
  Wochenplan,
} from '../domain/types';
import { KATEGORIE_UMBENENNUNGEN } from '../domain/types';

export const BACKUP_APP_ID = 'bm-kantinen-app';
export const BACKUP_FORMAT = 1;

interface BackupFoto {
  id: string;
  type: string;
  data: string; // Base64
  thumbType: string;
  thumbData: string; // Base64
}

export interface BackupDatei {
  app: typeof BACKUP_APP_ID;
  format: number;
  schemaVersion: number;
  exportiertAm: string;
  daten: {
    lebensmittel: Lebensmittel[];
    rezepte: Rezept[];
    fotos: BackupFoto[];
    wochenplaene: Wochenplan[];
    einstellungen: Einstellungen | null;
    einkaufsstatus: Einkaufsstatus[];
    lagerbewegungen: Lagerbewegung[];
    /** ab Schema-Version 3 */
    kochprotokoll: Kochprotokoll[];
  };
}

// ---------- Base64 (ohne Abhängigkeiten, in Blöcken für große Bilder) ----------

export function arrayBufferToBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + chunk)));
  }
  return btoa(binary);
}

export function base64ToArrayBuffer(b64: string): ArrayBuffer {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}

function isArray(v: unknown): v is unknown[] {
  return Array.isArray(v);
}

export function parseBackup(json: string): BackupDatei {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    throw new Error('Die Datei ist keine gültige Sicherung (kein JSON).');
  }
  const b = raw as Partial<BackupDatei> | null;
  if (!b || b.app !== BACKUP_APP_ID || typeof b.format !== 'number' || !b.daten) {
    throw new Error('Die Datei ist keine Sicherung der BM Kantinen App.');
  }
  if (b.format > BACKUP_FORMAT) {
    throw new Error('Die Sicherung stammt aus einer neueren App-Version. Bitte App aktualisieren.');
  }
  const d = b.daten;
  for (const key of ['lebensmittel', 'rezepte', 'fotos', 'wochenplaene', 'einkaufsstatus'] as const) {
    if (!isArray(d[key])) throw new Error(`Sicherung unvollständig: „${key}“ fehlt.`);
  }
  return {
    app: BACKUP_APP_ID,
    format: b.format,
    schemaVersion: typeof b.schemaVersion === 'number' ? b.schemaVersion : 1,
    exportiertAm: typeof b.exportiertAm === 'string' ? b.exportiertAm : '',
    daten: {
      lebensmittel: d.lebensmittel,
      rezepte: d.rezepte.map((r) => ({
        ...r,
        tags: isArray(r.tags) ? r.tags : [],
        kategorie: KATEGORIE_UMBENENNUNGEN[r.kategorie] ?? r.kategorie,
      })),
      fotos: d.fotos,
      wochenplaene: d.wochenplaene,
      einstellungen: d.einstellungen ?? null,
      einkaufsstatus: d.einkaufsstatus,
      lagerbewegungen: isArray(d.lagerbewegungen) ? d.lagerbewegungen : [],
      kochprotokoll: isArray(d.kochprotokoll) ? d.kochprotokoll : [],
    },
  };
}

function fotoFromBackup(f: BackupFoto): FotoRecord {
  return {
    id: f.id,
    type: f.type || 'image/jpeg',
    data: base64ToArrayBuffer(f.data),
    thumbType: f.thumbType || 'image/jpeg',
    thumbData: base64ToArrayBuffer(f.thumbData),
  };
}

export function createBackupService(db: KantineDB, notifier: Notifier): BackupService {
  const allTables = () => [
    db.lebensmittel,
    db.rezepte,
    db.fotos,
    db.wochenplaene,
    db.einstellungen,
    db.einkaufsstatus,
    db.lagerbewegungen,
    db.kochprotokoll,
  ];

  return {
    async exportieren() {
      const [lebensmittel, rezepte, fotos, wochenplaene, einstellungen, einkaufsstatus, lagerbewegungen, kochprotokoll] = await Promise.all([
        db.lebensmittel.toArray(),
        db.rezepte.toArray(),
        db.fotos.toArray(),
        db.wochenplaene.toArray(),
        db.einstellungen.get('app'),
        db.einkaufsstatus.toArray(),
        db.lagerbewegungen.toArray(),
        db.kochprotokoll.toArray(),
      ]);
      const datei: BackupDatei = {
        app: BACKUP_APP_ID,
        format: BACKUP_FORMAT,
        schemaVersion: CURRENT_SCHEMA_VERSION,
        exportiertAm: new Date().toISOString(),
        daten: {
          lebensmittel,
          rezepte,
          fotos: fotos.map((f) => ({
            id: f.id,
            type: f.type,
            data: arrayBufferToBase64(f.data),
            thumbType: f.thumbType,
            thumbData: arrayBufferToBase64(f.thumbData),
          })),
          wochenplaene,
          einstellungen: einstellungen ?? null,
          einkaufsstatus,
          lagerbewegungen,
          kochprotokoll,
        },
      };
      return JSON.stringify(datei);
    },

    vorschau(json): BackupVorschau {
      const b = parseBackup(json);
      return {
        exportiertAm: b.exportiertAm,
        schemaVersion: b.schemaVersion,
        anzahl: {
          lebensmittel: b.daten.lebensmittel.length,
          rezepte: b.daten.rezepte.length,
          fotos: b.daten.fotos.length,
          wochenplaene: b.daten.wochenplaene.length,
          lagerbewegungen: b.daten.lagerbewegungen.length,
          kochprotokoll: b.daten.kochprotokoll.length,
        },
      };
    },

    async importieren(json, modus: ImportModus) {
      const b = parseBackup(json);
      const fotos = b.daten.fotos.map(fotoFromBackup);

      await db.transaction('rw', allTables(), async () => {
        if (modus === 'ersetzen') {
          const lokal = await db.einstellungen.get('app');
          await Promise.all(allTables().map((t) => t.clear()));
          await db.lebensmittel.bulkPut(b.daten.lebensmittel);
          await db.rezepte.bulkPut(b.daten.rezepte);
          await db.fotos.bulkPut(fotos);
          await db.wochenplaene.bulkPut(b.daten.wochenplaene);
          await db.einkaufsstatus.bulkPut(b.daten.einkaufsstatus);
          await db.lagerbewegungen.bulkPut(b.daten.lagerbewegungen);
          await db.kochprotokoll.bulkPut(b.daten.kochprotokoll);
          const importiert = b.daten.einstellungen;
          await db.einstellungen.put({
            ...(importiert ?? lokal ?? { id: 'app', wochentage: 'mo-fr', slots: ['mittagessen'], standardPersonen: 50 }),
            id: 'app',
            demoDatenAngelegt: true,
            installHinweisAusgeblendet: lokal?.installHinweisAusgeblendet ?? importiert?.installHinweisAusgeblendet,
            letzteSicherung: lokal?.letzteSicherung ?? importiert?.letzteSicherung,
          });
          return;
        }

        // ---- Zusammenführen ----
        // 1) Lebensmittel: gleiche ID → übernehmen; gleicher Name mit anderer ID → auf lokale ID abbilden
        const lokaleLm = await db.lebensmittel.toArray();
        const byName = new Map(lokaleLm.map((l) => [l.name.trim().toLocaleLowerCase('de'), l.id]));
        const lokaleIds = new Set(lokaleLm.map((l) => l.id));
        const idMap = new Map<string, string>();
        for (const lm of b.daten.lebensmittel) {
          const nameKey = lm.name.trim().toLocaleLowerCase('de');
          const lokalId = byName.get(nameKey);
          if (!lokaleIds.has(lm.id) && lokalId) {
            idMap.set(lm.id, lokalId);
            continue;
          }
          await db.lebensmittel.put(lm);
          byName.set(nameKey, lm.id);
        }

        // 2) Rezepte: neuere Änderung gewinnt
        const fotoById = new Map(fotos.map((f) => [f.id, f]));
        for (const r of b.daten.rezepte) {
          const rezept: Rezept = {
            ...r,
            zutaten: r.zutaten.map((z) => ({ ...z, lebensmittelId: idMap.get(z.lebensmittelId) ?? z.lebensmittelId })),
          };
          const lokal = await db.rezepte.get(r.id);
          if (lokal && lokal.geaendertAm >= rezept.geaendertAm) continue;
          if (lokal?.fotoId && lokal.fotoId !== rezept.fotoId) await db.fotos.delete(lokal.fotoId);
          await db.rezepte.put(rezept);
          const foto = rezept.fotoId ? fotoById.get(rezept.fotoId) : undefined;
          if (foto) await db.fotos.put(foto);
        }

        // 3) Wochenpläne: je Woche Einträge vereinigen
        const statusByPlan = new Map(b.daten.einkaufsstatus.map((s) => [s.wochenplanId, s]));
        for (const plan of b.daten.wochenplaene) {
          const lokal = await db.wochenplaene.where('startdatum').equals(plan.startdatum).first();
          const importStatus = statusByPlan.get(plan.id);
          if (!lokal) {
            await db.wochenplaene.put(plan);
            if (importStatus) await db.einkaufsstatus.put(importStatus);
            continue;
          }
          const vorhanden = new Set(lokal.eintraege.map((e) => e.id));
          const neu = plan.eintraege.filter((e) => !vorhanden.has(e.id));
          await db.wochenplaene.put({ ...lokal, eintraege: [...lokal.eintraege, ...neu] });
          if (importStatus) {
            const ls = (await db.einkaufsstatus.get(lokal.id)) ?? { wochenplanId: lokal.id, abgehakt: [], zusatzpositionen: [] };
            const zusatzIds = new Set(ls.zusatzpositionen.map((z) => z.id));
            await db.einkaufsstatus.put({
              wochenplanId: lokal.id,
              abgehakt: [...new Set([...ls.abgehakt, ...importStatus.abgehakt])],
              zusatzpositionen: [...ls.zusatzpositionen, ...importStatus.zusatzpositionen.filter((z) => !zusatzIds.has(z.id))],
            });
          }
        }

        // 4) Lagerbewegungen: Vereinigung über die ID
        await db.lagerbewegungen.bulkPut(
          b.daten.lagerbewegungen.map((m) => ({ ...m, lebensmittelId: idMap.get(m.lebensmittelId) ?? m.lebensmittelId })),
        );

        // 5) Kochprotokoll: Vereinigung über die ID
        await db.kochprotokoll.bulkPut(b.daten.kochprotokoll);

        // 6) Einstellungen: lokale bleiben erhalten
        const lokal = await db.einstellungen.get('app');
        if (!lokal && b.daten.einstellungen) await db.einstellungen.put({ ...b.daten.einstellungen, demoDatenAngelegt: true });
      });
      notifier.emit('lebensmittel', 'rezepte', 'fotos', 'wochenplaene', 'einstellungen', 'einkaufsstatus', 'lagerbewegungen', 'kochprotokoll');
    },
  };
}
