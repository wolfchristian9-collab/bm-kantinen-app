import type {
  Einkaufsstatus,
  Einstellungen,
  Foto,
  ID,
  ISODate,
  Lagerbewegung,
  Lebensmittel,
  Rezept,
  Wochenplan,
} from '../../domain/types';
import type { Lagerbestand } from '../../domain/shopping';

/**
 * Repository-Interfaces. Die UI kennt ausschließlich diese Interfaces –
 * die Dexie-Implementierung kann später durch eine Sync-fähige ersetzt/ergänzt werden.
 */

export type DataTopic =
  | 'lebensmittel'
  | 'rezepte'
  | 'fotos'
  | 'wochenplaene'
  | 'einstellungen'
  | 'einkaufsstatus'
  | 'lagerbewegungen';

export interface ChangeNotifier {
  /** Registriert einen Listener für Datenänderungen. Gibt eine Abmeldefunktion zurück. */
  subscribe(listener: (topics: ReadonlySet<DataTopic>) => void): () => void;
}

export interface LebensmittelRepository {
  list(): Promise<Lebensmittel[]>;
  get(id: ID): Promise<Lebensmittel | undefined>;
  findByName(name: string): Promise<Lebensmittel | undefined>;
  save(lm: Lebensmittel): Promise<void>;
  delete(id: ID): Promise<void>;
  /** Anzahl der Rezepte, die das Lebensmittel verwenden. */
  usageCount(id: ID): Promise<number>;
}

export interface RezeptRepository {
  list(): Promise<Rezept[]>;
  get(id: ID): Promise<Rezept | undefined>;
  save(rezept: Rezept): Promise<void>;
  /** Löscht Rezept, zugehöriges Foto und entfernt Wochenplan-Einträge. */
  delete(id: ID): Promise<void>;
  duplicate(id: ID): Promise<Rezept>;
  /** Anzahl der Wochenplan-Einträge, die das Rezept verwenden. */
  usageCount(id: ID): Promise<number>;
}

export interface FotoRepository {
  get(id: ID): Promise<Foto | undefined>;
  save(foto: Foto): Promise<void>;
  delete(id: ID): Promise<void>;
}

export interface WochenplanRepository {
  list(): Promise<Wochenplan[]>;
  get(id: ID): Promise<Wochenplan | undefined>;
  getByStartdatum(montag: ISODate): Promise<Wochenplan | undefined>;
  /** Liefert den Plan der Woche oder legt ihn (leer) an. */
  getOrCreate(montag: ISODate): Promise<Wochenplan>;
  save(plan: Wochenplan): Promise<void>;
}

export interface EinstellungenRepository {
  get(): Promise<Einstellungen>;
  update(patch: Partial<Omit<Einstellungen, 'id'>>): Promise<Einstellungen>;
}

export interface EinkaufsstatusRepository {
  get(wochenplanId: ID): Promise<Einkaufsstatus>;
  save(status: Einkaufsstatus): Promise<void>;
}

/** Vorbereitet für die Lagerverwaltung – noch ohne UI. */
export interface LagerRepository {
  listBewegungen(lebensmittelId?: ID): Promise<Lagerbewegung[]>;
  buchen(bewegung: Lagerbewegung): Promise<void>;
  loeschen(id: ID): Promise<void>;
  /** Aktueller Bestand (Summe der Bewegungen) je Lebensmittel und Einheiten-Dimension. */
  bestand(): Promise<Lagerbestand>;
}

export type ImportModus = 'ersetzen' | 'zusammenfuehren';

export interface BackupVorschau {
  exportiertAm: string;
  schemaVersion: number;
  anzahl: {
    lebensmittel: number;
    rezepte: number;
    fotos: number;
    wochenplaene: number;
    lagerbewegungen: number;
  };
}

export interface BackupService {
  /** Erzeugt die komplette Sicherung inkl. Fotos als JSON-Text. */
  exportieren(): Promise<string>;
  /** Prüft eine Sicherungsdatei und liefert eine Vorschau. Wirft bei ungültigem Inhalt. */
  vorschau(json: string): BackupVorschau;
  importieren(json: string, modus: ImportModus): Promise<void>;
}

export interface Repositories {
  lebensmittel: LebensmittelRepository;
  rezepte: RezeptRepository;
  fotos: FotoRepository;
  wochenplaene: WochenplanRepository;
  einstellungen: EinstellungenRepository;
  einkaufsstatus: EinkaufsstatusRepository;
  lager: LagerRepository;
  backup: BackupService;
  changes: ChangeNotifier;
}
