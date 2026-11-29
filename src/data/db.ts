import Dexie, { type Table } from 'dexie';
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

/**
 * Gespeicherte Form eines Fotos. Bilddaten werden als ArrayBuffer + MIME-Typ abgelegt
 * (nicht als Blob-Objekt), weil WebKit bei Blobs in IndexedDB in einigen iOS-Versionen
 * Lesefehler produziert („WebKitBlobResource error“). Das Repository liefert nach außen Blobs.
 */
export interface FotoRecord {
  id: string;
  data: ArrayBuffer;
  type: string;
  thumbData: ArrayBuffer;
  thumbType: string;
}

export const DB_NAME = 'bm-kantine';

/**
 * Schema-Historie. Neue Versionen werden immer unten angehängt – bestehende nie ändern.
 * Version 1: Stammdaten, Rezepte, Fotos, Wochenpläne, Einstellungen, Einkaufsstatus.
 * Version 2: Tabelle `lagerbewegungen` (Buchungsjournal, noch ohne UI);
 *            Migration: Rezepte erhalten garantiert ein `tags`-Array, Lebensmittel-Namen werden getrimmt.
 * Version 3: Lagerverwaltung und Statistik – Tabelle `kochprotokoll`, Index `bezugKochId` an
 *            `lagerbewegungen`; Rezepte erhalten das Feld `favorit` (Migration: false).
 * Version 4: keine Strukturänderung; Rezeptkategorie „Dessert“ heißt jetzt „Nachtisch“.
 */
export const SCHEMA_V1 = {
  lebensmittel: 'id, name, kategorie',
  rezepte: 'id, titel, kategorie, *tags, geaendertAm',
  fotos: 'id',
  wochenplaene: 'id, &startdatum',
  einstellungen: 'id',
  einkaufsstatus: 'wochenplanId',
} as const;

export const SCHEMA_V2 = {
  ...SCHEMA_V1,
  lagerbewegungen: 'id, lebensmittelId, typ, datum',
} as const;

export const SCHEMA_V3 = {
  ...SCHEMA_V2,
  lagerbewegungen: 'id, lebensmittelId, typ, datum, bezugKochId',
  kochprotokoll: 'id, rezeptId, datum, wochenplanEintragId',
} as const;

export const CURRENT_SCHEMA_VERSION = 4;

export class KantineDB extends Dexie {
  lebensmittel!: Table<Lebensmittel, string>;
  rezepte!: Table<Rezept, string>;
  fotos!: Table<FotoRecord, string>;
  wochenplaene!: Table<Wochenplan, string>;
  einstellungen!: Table<Einstellungen, string>;
  einkaufsstatus!: Table<Einkaufsstatus, string>;
  lagerbewegungen!: Table<Lagerbewegung, string>;
  kochprotokoll!: Table<Kochprotokoll, string>;

  constructor(name: string = DB_NAME, options?: ConstructorParameters<typeof Dexie>[1]) {
    super(name, options);
    this.version(1).stores(SCHEMA_V1);
    this.version(2)
      .stores(SCHEMA_V2)
      .upgrade(async (tx) => {
        await tx
          .table('rezepte')
          .toCollection()
          .modify((r: Partial<Rezept>) => {
            if (!Array.isArray(r.tags)) r.tags = [];
          });
        await tx
          .table('lebensmittel')
          .toCollection()
          .modify((l: Lebensmittel) => {
            l.name = l.name.trim();
          });
      });
    this.version(3)
      .stores(SCHEMA_V3)
      .upgrade(async (tx) => {
        await tx
          .table('rezepte')
          .toCollection()
          .modify((r: Partial<Rezept>) => {
            if (typeof r.favorit !== 'boolean') r.favorit = false;
          });
      });
    this.version(4)
      .stores(SCHEMA_V3)
      .upgrade(async (tx) => {
        await tx
          .table('rezepte')
          .toCollection()
          .modify((r: Rezept) => {
            const neu = KATEGORIE_UMBENENNUNGEN[r.kategorie];
            if (neu) r.kategorie = neu;
          });
      });
  }
}
