import type { BackupChainState } from "./chain";

/**
 * Local backup state per profile. Lives in its own IndexedDB database so it
 * never touches the engine's schema. The chunk key is a non-extractable
 * CryptoKey; the raw backup key and the recovery code are never stored.
 */
export interface BackupLocalState {
  profileId: string;
  /** The enrolled device this state belongs to (a re-enrolled device drops it). */
  deviceKey: string;
  backupId: string;
  chunkKey: CryptoKey;
  /** False until the server made this generation the active one. */
  activated: boolean;
  createdAt: number;
  lastBackupAt: number | null;
  /** Compaction in progress: delete chunks <= this seq once re-uploaded. */
  compactThroughSeq: number | null;
  /** Hash chain position, so a restarted device continues the chain. */
  chain: BackupChainState;
  /** Fingerprints of what this device already uploaded. */
  groupPrints: Record<string, string>;
  messagePrints: Record<string, string>;
  /** Read positions this device already uploaded (D175, P60 §5). */
  readsSent?: Record<string, number>;
  /** When read positions last went up (ms). */
  readsAt?: number;
  /** Latest uploaded pin and rank decision IDs. Rank keys are prefixed. */
  pinIds?: Record<string, string>;
  /**
   * What the backup holds, as of the last completed run. Kept apart from
   * the prints, which a compaction resets before it re-uploads.
   */
  counts?: { readonly chats: number; readonly messages: number };
}

export interface BackupStateStore {
  get(profileId: string): Promise<BackupLocalState | null>;
  put(state: BackupLocalState): Promise<void>;
  delete(profileId: string): Promise<void>;
  /**
   * delete, only while the state belongs to `deviceKey`: checked in the same
   * write, so a replacement device's state stays. True when it was deleted.
   */
  deleteIfDevice(profileId: string, deviceKey: string): Promise<boolean>;
}

const sameKey = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

class MemoryBackupStateStore implements BackupStateStore {
  private readonly states = new Map<string, BackupLocalState>();

  get(profileId: string): Promise<BackupLocalState | null> {
    const state = this.states.get(profileId);
    return Promise.resolve(
      state
        ? {
            ...state,
            chain: { ...state.chain },
            groupPrints: { ...state.groupPrints },
            messagePrints: { ...state.messagePrints },
            readsSent: { ...state.readsSent },
            pinIds: { ...state.pinIds },
          }
        : null
    );
  }

  put(state: BackupLocalState): Promise<void> {
    this.states.set(state.profileId, {
      ...state,
      chain: { ...state.chain },
      groupPrints: { ...state.groupPrints },
      messagePrints: { ...state.messagePrints },
      readsSent: { ...state.readsSent },
      pinIds: { ...state.pinIds },
    });
    return Promise.resolve();
  }

  delete(profileId: string): Promise<void> {
    this.states.delete(profileId);
    return Promise.resolve();
  }

  deleteIfDevice(profileId: string, deviceKey: string): Promise<boolean> {
    const state = this.states.get(profileId);
    if (!state || !sameKey(state.deviceKey, deviceKey)) {
      return Promise.resolve(false);
    }
    this.states.delete(profileId);
    return Promise.resolve(true);
  }
}

export const createMemoryBackupStateStore = (): BackupStateStore =>
  new MemoryBackupStateStore();

export const E2EE_BACKUP_DB_NAME = "6529-e2ee-backup";
const DB_NAME = E2EE_BACKUP_DB_NAME;
const DB_VERSION = 1;
const STORE = "state";

function openDb(
  factory: IDBFactory,
  onClosed: () => void
): Promise<IDBDatabase> {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const req = factory.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) {
        req.result.createObjectStore(STORE, { keyPath: "profileId" });
      }
    };
    req.onsuccess = () => {
      const db = req.result;
      // Close when the database is deleted (sign-out removal); reopen later.
      db.onversionchange = () => {
        db.close();
        onClosed();
      };
      resolve(db);
    };
    req.onerror = () => {
      reject(req.error ?? new Error("IndexedDB open failed"));
    };
    req.onblocked = () => {
      reject(new Error("IndexedDB open blocked"));
    };
  });
}

class IndexedDbBackupStateStore implements BackupStateStore {
  private readonly factory: IDBFactory;
  private db: Promise<IDBDatabase> | null = null;

  constructor(factory: IDBFactory) {
    this.factory = factory;
  }

  /** Opens the database on first use (and again after a failed open or delete). */
  private open(): Promise<IDBDatabase> {
    if (!this.db) {
      const opening = openDb(this.factory, () => {
        if (this.db === opening) {
          this.db = null;
        }
      });
      opening.catch(() => {
        if (this.db === opening) {
          this.db = null;
        }
      });
      this.db = opening;
    }
    return this.db;
  }

  private async run<T>(
    mode: IDBTransactionMode,
    fn: (store: IDBObjectStore) => IDBRequest<T>
  ): Promise<T> {
    const db = await this.open();
    // A successful request can still be followed by a transaction abort.
    // Report a saved restore point only after IndexedDB commits it.
    const tx = db.transaction(STORE, mode);
    const request = fn(tx.objectStore(STORE));
    return new Promise<T>((resolve, reject) => {
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = () =>
        reject(tx.error ?? new Error("IndexedDB transaction aborted"));
    });
  }

  async get(profileId: string): Promise<BackupLocalState | null> {
    const state = await this.run<BackupLocalState | undefined>(
      "readonly",
      (store) =>
        store.get(profileId) as IDBRequest<BackupLocalState | undefined>
    );
    return state ?? null;
  }

  async put(state: BackupLocalState): Promise<void> {
    await this.run("readwrite", (store) => store.put(state));
  }

  async delete(profileId: string): Promise<void> {
    await this.run("readwrite", (store) => store.delete(profileId));
  }

  async deleteIfDevice(profileId: string, deviceKey: string): Promise<boolean> {
    const db = await this.open();
    const tx = db.transaction(STORE, "readwrite");
    const store = tx.objectStore(STORE);
    const read = store.get(profileId) as IDBRequest<
      BackupLocalState | undefined
    >;
    // Set from the request callback below.
    const outcome = { deleted: false };
    read.onsuccess = () => {
      if (read.result && sameKey(read.result.deviceKey, deviceKey)) {
        store.delete(profileId);
        outcome.deleted = true;
      }
    };
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () =>
        reject(tx.error ?? new Error("IndexedDB write failed"));
      tx.onabort = () =>
        reject(tx.error ?? new Error("IndexedDB write aborted"));
    });
    return outcome.deleted;
  }
}

let shared: BackupStateStore | null = null;

/** IndexedDB when available, otherwise memory (state then lasts a session). */
export function getDefaultBackupStateStore(): BackupStateStore {
  shared ??=
    (globalThis.indexedDB as IDBFactory | undefined) === undefined
      ? createMemoryBackupStateStore()
      : new IndexedDbBackupStateStore(globalThis.indexedDB);
  return shared;
}
