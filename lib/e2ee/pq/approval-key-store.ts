/**
 * Each device's post-quantum approval key (D258(b), contract 1): a 48-byte
 * seed from `crypto.getRandomValues`, kept per profile and device key and
 * never sent anywhere. In IndexedDB the seed is sealed with AES-GCM under a
 * non-extractable key that lives in the same database, as `storage.ts` seals
 * the MLS state; the ciphertext is bound to its profile and device key.
 *
 * The database is separate from the engine's (`6529-e2ee-pq`, as backups
 * use `6529-e2ee-backup`), so adding it needs no upgrade of the engine
 * database; "Remove encrypted messages from this browser" deletes it too
 * (`local-data.ts`). The public key is derived from the seed by the signer
 * once and kept beside it (it is public), so loading the key needs no key
 * generation: a browser whose signing worker can't run keeps its key across
 * reloads without pausing the page.
 * Sealing and opening go through WebCrypto, which keeps its own copies of
 * the seed that no caller can wipe; the callers wipe theirs.
 *
 * `local-data.ts` loads this module with the page, so it imports no record
 * or signer code at runtime.
 */
import { bytesToHex, hexToBytes, keccak256 } from "viem";
import { randomBytes } from "../bytes";
import {
  generateSealingKey,
  openSealedBytes,
  sealBytes,
  type SealedState,
} from "../storage";
import { PQ_SEED_BYTES, type PqPublicKey } from "./records";
import type { PqCallOptions, PqSigner } from "./signer";

export const E2EE_PQ_DB_NAME = "6529-e2ee-pq";
const DB_VERSION = 1;
const S_KEYS = "keys";
const S_APPROVAL_KEYS = "approval-keys";

export interface PqApprovalKeyStore {
  readonly kind: "indexeddb" | "memory";
  /** The stored seed of this device's approval key, or null. */
  get(profileId: string, deviceKey: string): Promise<Uint8Array | null>;
  /** The public key kept beside the seed, or null when none is kept yet. */
  getPublicKey(
    profileId: string,
    deviceKey: string
  ): Promise<Uint8Array | null>;
  /** Keeps `publicKey` beside the stored seed; nothing without a seed. */
  setPublicKey(
    profileId: string,
    deviceKey: string,
    publicKey: Uint8Array
  ): Promise<void>;
  /**
   * Stores `seed` unless a seed is already stored for this device, and
   * returns the stored one: of two tabs racing, the first write wins.
   */
  putIfAbsent(
    profileId: string,
    deviceKey: string,
    seed: Uint8Array
  ): Promise<Uint8Array>;
  delete(profileId: string, deviceKey: string): Promise<void>;
  /** Deletes every approval key of the profile and its sealing key. */
  deleteProfile(profileId: string): Promise<void>;
}

/** An approval key ready to sign: its seed, public key and key hash. */
interface PqApprovalKey extends PqPublicKey {
  readonly seed: Uint8Array;
}

/** 48 bytes from `crypto.getRandomValues`. */
export const generateApprovalSeed = (): Uint8Array =>
  randomBytes(PQ_SEED_BYTES);

const lower = (value: string): string => value.toLowerCase();

/** Why a seed cannot be stored, or null. */
const seedProblem = (seed: Uint8Array): Error | null =>
  seed.length === PQ_SEED_BYTES
    ? null
    : new Error("An approval key seed is 48 bytes");

/**
 * The key with its public key: the one kept beside the seed, else derived
 * (in the worker only, for a `background` call) and kept. A kept key that
 * does not match its seed fails safe: `signKeyGrant` derives the key again
 * and refuses a grant whose signer hash differs.
 */
async function withPublicKey(
  store: PqApprovalKeyStore,
  signer: Pick<PqSigner, "publicKeyFromSeed">,
  ids: { readonly profileId: string; readonly deviceKey: string },
  seed: Uint8Array,
  options: PqCallOptions
): Promise<PqApprovalKey> {
  let publicKey = await store.getPublicKey(ids.profileId, ids.deviceKey);
  if (publicKey === null) {
    publicKey = await signer.publicKeyFromSeed(seed, options);
    await store.setPublicKey(ids.profileId, ids.deviceKey, publicKey);
  }
  return {
    seed,
    publicKey: bytesToHex(publicKey),
    keyHash: keccak256(publicKey),
  };
}

/**
 * This device's approval key, or null when it has none. A `background` load
 * of a key with no public key kept derives it only in the signing worker
 * (signer.ts).
 */
export async function loadApprovalKey(
  store: PqApprovalKeyStore,
  signer: Pick<PqSigner, "publicKeyFromSeed">,
  profileId: string,
  deviceKey: string,
  options: PqCallOptions = {}
): Promise<PqApprovalKey | null> {
  const seed = await store.get(profileId, deviceKey);
  return seed === null
    ? null
    : await withPublicKey(
        store,
        signer,
        { profileId, deviceKey },
        seed,
        options
      );
}

/**
 * This device's approval key, made and stored first when it has none (F1).
 * Announcing it to the server is the caller's next step. A `background`
 * call derives the public key only in the signing worker (signer.ts).
 */
export async function loadOrCreateApprovalKey(
  store: PqApprovalKeyStore,
  signer: Pick<PqSigner, "publicKeyFromSeed">,
  profileId: string,
  deviceKey: string,
  options: PqCallOptions = {}
): Promise<PqApprovalKey> {
  const existing = await loadApprovalKey(
    store,
    signer,
    profileId,
    deviceKey,
    options
  );
  if (existing !== null) {
    return existing;
  }
  const fresh = generateApprovalSeed();
  const seed = await store.putIfAbsent(profileId, deviceKey, fresh);
  if (seed !== fresh) {
    fresh.fill(0);
  }
  return await withPublicKey(
    store,
    signer,
    { profileId, deviceKey },
    seed,
    options
  );
}

// ---------------------------------------------------------------------------
// Memory
// ---------------------------------------------------------------------------

class MemoryPqApprovalKeyStore implements PqApprovalKeyStore {
  readonly kind = "memory" as const;
  private readonly seeds = new Map<string, Uint8Array>();
  private readonly publicKeys = new Map<string, Uint8Array>();

  private static key(profileId: string, deviceKey: string): string {
    return JSON.stringify([profileId, lower(deviceKey)]);
  }

  get(profileId: string, deviceKey: string): Promise<Uint8Array | null> {
    const seed = this.seeds.get(
      MemoryPqApprovalKeyStore.key(profileId, deviceKey)
    );
    return Promise.resolve(seed ? new Uint8Array(seed) : null);
  }

  getPublicKey(
    profileId: string,
    deviceKey: string
  ): Promise<Uint8Array | null> {
    const publicKey = this.publicKeys.get(
      MemoryPqApprovalKeyStore.key(profileId, deviceKey)
    );
    return Promise.resolve(publicKey ? new Uint8Array(publicKey) : null);
  }

  setPublicKey(
    profileId: string,
    deviceKey: string,
    publicKey: Uint8Array
  ): Promise<void> {
    const key = MemoryPqApprovalKeyStore.key(profileId, deviceKey);
    if (this.seeds.has(key)) {
      this.publicKeys.set(key, new Uint8Array(publicKey));
    }
    return Promise.resolve();
  }

  putIfAbsent(
    profileId: string,
    deviceKey: string,
    seed: Uint8Array
  ): Promise<Uint8Array> {
    // An async API: a wrong length rejects, as the IndexedDB store's does.
    const problem = seedProblem(seed);
    if (problem) {
      return Promise.reject(problem);
    }
    const key = MemoryPqApprovalKeyStore.key(profileId, deviceKey);
    const existing = this.seeds.get(key);
    if (existing) {
      return Promise.resolve(new Uint8Array(existing));
    }
    this.seeds.set(key, new Uint8Array(seed));
    return Promise.resolve(seed);
  }

  delete(profileId: string, deviceKey: string): Promise<void> {
    const key = MemoryPqApprovalKeyStore.key(profileId, deviceKey);
    this.seeds.get(key)?.fill(0);
    this.seeds.delete(key);
    this.publicKeys.delete(key);
    return Promise.resolve();
  }

  deleteProfile(profileId: string): Promise<void> {
    for (const [key, seed] of this.seeds) {
      const [owner] = JSON.parse(key) as [string, string];
      if (owner === profileId) {
        seed.fill(0);
        this.seeds.delete(key);
        this.publicKeys.delete(key);
      }
    }
    return Promise.resolve();
  }
}

/** In-memory store for tests and browsers without IndexedDB. */
export const createMemoryPqApprovalKeyStore = (): PqApprovalKeyStore =>
  new MemoryPqApprovalKeyStore();

// ---------------------------------------------------------------------------
// IndexedDB
// ---------------------------------------------------------------------------

interface KeyRecord {
  profileId: string;
  key: CryptoKey;
}

interface ApprovalKeyRecord extends SealedState {
  profileId: string;
  deviceKey: string;
  createdAt: number;
  /** The seed's public key, hex; kept once derived (not secret). */
  publicKey?: string;
}

/** Binds a ciphertext to its record: a swapped record does not open. */
const sealingContext = (profileId: string, deviceKey: string): string =>
  `6529-e2ee-pq-approval-key|${profileId}|${lower(deviceKey)}`;

function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    req.onsuccess = () => {
      resolve(req.result);
    };
    req.onerror = () => {
      reject(req.error ?? new Error("IndexedDB request failed"));
    };
  });
}

function done(tx: IDBTransaction): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => {
      resolve();
    };
    tx.onerror = () => {
      reject(tx.error ?? new Error("IndexedDB transaction failed"));
    };
    tx.onabort = () => {
      reject(tx.error ?? new Error("IndexedDB transaction aborted"));
    };
  });
}

function openDatabase(
  factory: IDBFactory,
  onClosed: () => void
): Promise<IDBDatabase> {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const req = factory.open(E2EE_PQ_DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(S_KEYS)) {
        db.createObjectStore(S_KEYS, { keyPath: "profileId" });
      }
      if (!db.objectStoreNames.contains(S_APPROVAL_KEYS)) {
        db.createObjectStore(S_APPROVAL_KEYS, {
          keyPath: ["profileId", "deviceKey"],
        });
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

class IndexedDbPqApprovalKeyStore implements PqApprovalKeyStore {
  readonly kind = "indexeddb" as const;
  private readonly factory: IDBFactory;
  private connection: Promise<IDBDatabase> | null = null;
  private readonly keys = new Map<string, Promise<CryptoKey>>();

  constructor(factory: IDBFactory) {
    this.factory = factory;
  }

  /** Opens on first use, and again after a failed open or a delete. */
  private open(): Promise<IDBDatabase> {
    if (!this.connection) {
      const opening = openDatabase(this.factory, () => {
        if (this.connection === opening) {
          this.connection = null;
        }
        // The sealing keys went with the database.
        this.keys.clear();
      });
      opening.catch(() => {
        if (this.connection === opening) {
          this.connection = null;
        }
      });
      this.connection = opening;
    }
    return this.connection;
  }

  private sealingKey(profileId: string): Promise<CryptoKey> {
    let key = this.keys.get(profileId);
    if (!key) {
      key = this.loadOrCreateKey(profileId);
      this.keys.set(profileId, key);
      key.catch(() => {
        this.keys.delete(profileId);
      });
    }
    return key;
  }

  /** Read and create in one transaction: two tabs end up with one key. */
  private async loadOrCreateKey(profileId: string): Promise<CryptoKey> {
    const fresh = await generateSealingKey();
    const db = await this.open();
    const tx = db.transaction(S_KEYS, "readwrite");
    const finished = done(tx);
    const store = tx.objectStore(S_KEYS);
    const read = store.get(profileId) as IDBRequest<KeyRecord | undefined>;
    const chosen = { key: fresh };
    read.onsuccess = () => {
      if (read.result) {
        chosen.key = read.result.key;
      } else {
        store.put({ profileId, key: fresh } satisfies KeyRecord);
      }
    };
    await finished;
    return chosen.key;
  }

  private async openRecord(record: ApprovalKeyRecord): Promise<Uint8Array> {
    return await openSealedBytes(
      await this.sealingKey(record.profileId),
      { iv: record.iv, ciphertext: record.ciphertext },
      sealingContext(record.profileId, record.deviceKey)
    );
  }

  async get(profileId: string, deviceKey: string): Promise<Uint8Array | null> {
    const db = await this.open();
    const record = await request(
      db
        .transaction(S_APPROVAL_KEYS, "readonly")
        .objectStore(S_APPROVAL_KEYS)
        .get([profileId, lower(deviceKey)]) as IDBRequest<
        ApprovalKeyRecord | undefined
      >
    );
    return record ? await this.openRecord(record) : null;
  }

  async getPublicKey(
    profileId: string,
    deviceKey: string
  ): Promise<Uint8Array | null> {
    const db = await this.open();
    const record = await request(
      db
        .transaction(S_APPROVAL_KEYS, "readonly")
        .objectStore(S_APPROVAL_KEYS)
        .get([profileId, lower(deviceKey)]) as IDBRequest<
        ApprovalKeyRecord | undefined
      >
    );
    return record?.publicKey === undefined
      ? null
      : hexToBytes(record.publicKey as `0x${string}`);
  }

  async setPublicKey(
    profileId: string,
    deviceKey: string,
    publicKey: Uint8Array
  ): Promise<void> {
    const db = await this.open();
    const tx = db.transaction(S_APPROVAL_KEYS, "readwrite");
    const finished = done(tx);
    const store = tx.objectStore(S_APPROVAL_KEYS);
    const read = store.get([profileId, lower(deviceKey)]) as IDBRequest<
      ApprovalKeyRecord | undefined
    >;
    read.onsuccess = () => {
      if (read.result) {
        store.put({
          ...read.result,
          publicKey: bytesToHex(publicKey),
        } satisfies ApprovalKeyRecord);
      }
    };
    await finished;
  }

  async putIfAbsent(
    profileId: string,
    deviceKey: string,
    seed: Uint8Array
  ): Promise<Uint8Array> {
    const problem = seedProblem(seed);
    if (problem) {
      throw problem;
    }
    const device = lower(deviceKey);
    // Seal first: a transaction must not span non-IndexedDB awaits.
    const sealed = await sealBytes(
      await this.sealingKey(profileId),
      seed,
      sealingContext(profileId, device)
    );
    const db = await this.open();
    const tx = db.transaction(S_APPROVAL_KEYS, "readwrite");
    const finished = done(tx);
    const store = tx.objectStore(S_APPROVAL_KEYS);
    const read = store.get([profileId, device]) as IDBRequest<
      ApprovalKeyRecord | undefined
    >;
    const outcome: { existing: ApprovalKeyRecord | null } = { existing: null };
    read.onsuccess = () => {
      if (read.result) {
        outcome.existing = read.result;
        return;
      }
      store.put({
        profileId,
        deviceKey: device,
        iv: sealed.iv,
        ciphertext: sealed.ciphertext,
        createdAt: Date.now(),
      } satisfies ApprovalKeyRecord);
    };
    await finished;
    return outcome.existing === null
      ? seed
      : await this.openRecord(outcome.existing);
  }

  async delete(profileId: string, deviceKey: string): Promise<void> {
    const db = await this.open();
    const tx = db.transaction(S_APPROVAL_KEYS, "readwrite");
    const finished = done(tx);
    tx.objectStore(S_APPROVAL_KEYS).delete([profileId, lower(deviceKey)]);
    await finished;
  }

  async deleteProfile(profileId: string): Promise<void> {
    const db = await this.open();
    const tx = db.transaction([S_KEYS, S_APPROVAL_KEYS], "readwrite");
    const finished = done(tx);
    tx.objectStore(S_APPROVAL_KEYS).delete(
      IDBKeyRange.bound([profileId], [profileId, []])
    );
    tx.objectStore(S_KEYS).delete(profileId);
    await finished;
    this.keys.delete(profileId);
  }
}

export function createIndexedDbPqApprovalKeyStore(
  factory: IDBFactory = globalThis.indexedDB
): PqApprovalKeyStore {
  return new IndexedDbPqApprovalKeyStore(factory);
}

let shared: PqApprovalKeyStore | null = null;

/** IndexedDB when available, otherwise memory (the key then lasts a session). */
export function getDefaultPqApprovalKeyStore(): PqApprovalKeyStore {
  shared ??=
    (globalThis.indexedDB as IDBFactory | undefined) === undefined
      ? createMemoryPqApprovalKeyStore()
      : createIndexedDbPqApprovalKeyStore(globalThis.indexedDB);
  return shared;
}
