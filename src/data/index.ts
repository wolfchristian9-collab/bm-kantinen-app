import { KantineDB } from './db';
import { createBackupService } from './backup';
import { createDexieRepositories } from './repositories/dexie';
import type { Repositories } from './repositories/interfaces';

export type * from './repositories/interfaces';

/** Erzeugt alle Repositories für eine Datenbank-Instanz. */
export function createRepositories(db: KantineDB): Repositories {
  const base = createDexieRepositories(db);
  return { ...base, backup: createBackupService(db, base.notifier) };
}

let instance: Repositories | undefined;
let dbInstance: KantineDB | undefined;

/** App-weite Repository-Instanz (lazy). Die UI verwendet ausschließlich diese Interfaces. */
export function repos(): Repositories {
  if (!instance) {
    dbInstance = new KantineDB();
    instance = createRepositories(dbInstance);
  }
  return instance;
}
