import type { EntityBase } from "./entity.ts";

export const DB_NAME = "inficraft";
export const IDB_VERSION = 2;
export const META_STORE = "meta";
export const ENTITIES_STORE = "entities";
export const SCHEMA_VERSION_KEY = "schemaVersion";
export const WORLD_TIME_KEY = "worldTime";

export interface WorldTimeRecord {
  tick: number;
  updatedAt: number;
  genesisAt: number;
}

export interface MigrationContext {
  tx: IDBTransaction;
  get<T = unknown>(storeName: string, key: IDBValidKey): Promise<T | undefined>;
  set(storeName: string, key: IDBValidKey, value: unknown): Promise<void>;
  del(storeName: string, key: IDBValidKey): Promise<void>;
}

export type Migration = (ctx: MigrationContext) => Promise<void> | void;

export interface DbInitResult {
  db: IDBDatabase;
  schemaVersion: number;
  issue: string | null;
}

export const migrations: Migration[] = [
  async (ctx) => {
    const existing = await ctx.get<WorldTimeRecord>(META_STORE, WORLD_TIME_KEY);
    if (!existing) {
      const now = Date.now();
      await ctx.set(META_STORE, WORLD_TIME_KEY, {
        tick: 0,
        updatedAt: now,
        genesisAt: now,
      } satisfies WorldTimeRecord);
    }
  },
];

function toPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB request failed"));
  });
}

function createTxContext(tx: IDBTransaction): MigrationContext {
  return {
    tx,
    get<T = unknown>(storeName: string, key: IDBValidKey): Promise<T | undefined> {
      return toPromise(tx.objectStore(storeName).get(key) as IDBRequest<T | undefined>);
    },
    async set(storeName: string, key: IDBValidKey, value: unknown): Promise<void> {
      await toPromise(tx.objectStore(storeName).put(value, key));
    },
    async del(storeName: string, key: IDBValidKey): Promise<void> {
      await toPromise(tx.objectStore(storeName).delete(key));
    },
  };
}

function waitForTransaction(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("IndexedDB transaction failed"));
    tx.onabort = () => reject(tx.error ?? new Error("IndexedDB transaction aborted"));
  });
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, IDB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(META_STORE)) {
        db.createObjectStore(META_STORE);
      }
      if (!db.objectStoreNames.contains(ENTITIES_STORE)) {
        db.createObjectStore(ENTITIES_STORE, { keyPath: "id" });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Failed to open IndexedDB"));
  });
}

async function readSchemaVersion(db: IDBDatabase): Promise<number | undefined> {
  const tx = db.transaction(META_STORE, "readonly");
  const value = await toPromise(tx.objectStore(META_STORE).get(SCHEMA_VERSION_KEY) as IDBRequest<unknown>);
  await waitForTransaction(tx);
  return typeof value === "number" ? value : undefined;
}

async function writeSchemaVersion(db: IDBDatabase, version: number): Promise<void> {
  const tx = db.transaction(META_STORE, "readwrite");
  await toPromise(tx.objectStore(META_STORE).put(version, SCHEMA_VERSION_KEY));
  await waitForTransaction(tx);
}

async function runMigrationStep(db: IDBDatabase, nextVersion: number, migrate: Migration): Promise<void> {
  const storeNames = Array.from(db.objectStoreNames);
  const tx = db.transaction(storeNames, "readwrite");
  const done = waitForTransaction(tx);
  const ctx = createTxContext(tx);

  try {
    await migrate(ctx);
    await ctx.set(META_STORE, SCHEMA_VERSION_KEY, nextVersion);
    await done;
  } catch (error) {
    try {
      tx.abort();
    } catch {}
    await done.catch(() => undefined);
    throw error;
  }
}

export async function runMigrations(db: IDBDatabase, steps: readonly Migration[] = migrations): Promise<DbInitResult> {
  const saved = await readSchemaVersion(db);
  let current: number;
  if (saved === undefined) {
    current = 0;
    await writeSchemaVersion(db, current);
  } else {
    current = saved;
  }

  const target = steps.length;

  if (current > target) {
    return {
      db,
      schemaVersion: current,
      issue: `DB schemaVersion (${current}) is newer than app target (${target}).`,
    };
  }

  while (current < target) {
    const step = steps[current];
    const nextVersion = current + 1;
    try {
      await runMigrationStep(db, nextVersion, step);
      current = nextVersion;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return {
        db,
        schemaVersion: current,
        issue: `Migration ${current} -> ${nextVersion} failed: ${message}`,
      };
    }
  }

  return { db, schemaVersion: current, issue: null };
}

export async function initDb(steps: readonly Migration[] = migrations): Promise<DbInitResult> {
  const db = await openDatabase();
  return runMigrations(db, steps);
}

export async function loadWorldTime(db: IDBDatabase): Promise<WorldTimeRecord | undefined> {
  const tx = db.transaction(META_STORE, "readonly");
  const value = await toPromise(tx.objectStore(META_STORE).get(WORLD_TIME_KEY) as IDBRequest<unknown>);
  await waitForTransaction(tx);
  if (
    value &&
    typeof value === "object" &&
    "tick" in value &&
    "updatedAt" in value &&
    "genesisAt" in value &&
    typeof value.tick === "number" &&
    typeof value.updatedAt === "number" &&
    typeof value.genesisAt === "number"
  ) {
    return value as WorldTimeRecord;
  }
  return undefined;
}

export async function saveWorldTime(db: IDBDatabase, record: WorldTimeRecord): Promise<void> {
  const tx = db.transaction(META_STORE, "readwrite");
  await toPromise(tx.objectStore(META_STORE).put(record, WORLD_TIME_KEY));
  await waitForTransaction(tx);
}

export async function loadEntity<T extends EntityBase>(db: IDBDatabase, id: string): Promise<T | undefined> {
  const tx = db.transaction(ENTITIES_STORE, "readonly");
  const value = await toPromise(tx.objectStore(ENTITIES_STORE).get(id) as IDBRequest<T | undefined>);
  await waitForTransaction(tx);
  return value;
}

export async function saveEntity<T extends EntityBase>(db: IDBDatabase, entity: T): Promise<void> {
  const tx = db.transaction(ENTITIES_STORE, "readwrite");
  await toPromise(tx.objectStore(ENTITIES_STORE).put(entity));
  await waitForTransaction(tx);
}

export function createPersister(
  persist: () => Promise<void>,
  onError: (error: unknown) => void = (error) => {
    console.error("[World Issue][DB]", error);
  },
): () => void {
  let saving = false;
  let pending = false;

  const run = () => {
    if (saving) {
      pending = true;
      return;
    }
    saving = true;
    persist()
      .catch(onError)
      .finally(() => {
        saving = false;
        if (pending) {
          pending = false;
          run();
        }
      });
  };

  return run;
}
