/**
 * @jest-environment node
 *
 * Each device's post-quantum approval key (D258(b), contract 1): a 48-byte
 * random seed per profile and device key, sealed in IndexedDB with a
 * non-extractable AES-GCM key, and the public key derived by the signer.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { bytesToHex, hexToBytes, keccak256 } from "viem";

import { removeAllE2eeLocalData } from "@/lib/e2ee/local-data";
import {
  generateApprovalSeed,
  loadApprovalKey,
  loadOrCreateApprovalKey,
} from "@/lib/e2ee/pq/approval-key";
import {
  createIndexedDbPqApprovalKeyStore,
  createMemoryPqApprovalKeyStore,
  E2EE_PQ_DB_NAME,
  type PqApprovalKeyStore,
} from "@/lib/e2ee/pq/approval-key-store";
import { PqSigner } from "@/lib/e2ee/pq/signer";
import { PQ_WASM_MANIFEST } from "@/lib/e2ee/pq/wasm";
import { createFakeIndexedDb } from "../support/fakeIndexedDb";

const DEVICE = `0x${"ab".repeat(32)}`;
const OTHER_DEVICE = `0x${"cd".repeat(32)}`;

/** Stands in for the signer: the "public key" is the seed's first 32 bytes. */
const stubSigner = {
  publicKeyFromSeed: jest.fn(async (seed: Uint8Array) => seed.slice(0, 32)),
};

const seedOf = (byte: number) => new Uint8Array(48).fill(byte);

function readRaw(
  factory: IDBFactory,
  store: string,
  key: IDBValidKey
): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const open = factory.open(E2EE_PQ_DB_NAME);
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const get = db.transaction(store, "readonly").objectStore(store).get(key);
      get.onerror = () => reject(get.error);
      get.onsuccess = () => {
        db.close();
        resolve(get.result);
      };
    };
  });
}

function writeRaw(
  factory: IDBFactory,
  store: string,
  value: unknown
): Promise<void> {
  return new Promise((resolve, reject) => {
    const open = factory.open(E2EE_PQ_DB_NAME);
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction(store, "readwrite");
      tx.objectStore(store).put(value);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => reject(tx.error);
    };
  });
}

describe("generateApprovalSeed", () => {
  it("draws 48 fresh random bytes", () => {
    const first = generateApprovalSeed();
    const second = generateApprovalSeed();
    expect(first).toHaveLength(48);
    expect(second).toHaveLength(48);
    expect(bytesToHex(first)).not.toBe(bytesToHex(second));
  });
});

/** The behaviour both stores share. */
function storeContract(name: string, make: () => PqApprovalKeyStore) {
  describe(`${name} store`, () => {
    let store: PqApprovalKeyStore;
    beforeEach(() => {
      store = make();
    });

    it("stores a seed once per profile and device; the first write wins", async () => {
      await expect(store.get("p1", DEVICE)).resolves.toBeNull();
      const first = seedOf(1);
      await expect(store.putIfAbsent("p1", DEVICE, first)).resolves.toEqual(
        first
      );
      await expect(
        store.putIfAbsent(
          "p1",
          DEVICE.toUpperCase().replace("0X", "0x"),
          seedOf(2)
        )
      ).resolves.toEqual(first);
      await expect(store.get("p1", DEVICE)).resolves.toEqual(first);
      await expect(store.get("p1", OTHER_DEVICE)).resolves.toBeNull();
      await expect(store.get("p2", DEVICE)).resolves.toBeNull();
    });

    it("refuses a seed that is not 48 bytes", async () => {
      await expect(
        store.putIfAbsent("p1", DEVICE, new Uint8Array(32))
      ).rejects.toThrow("An approval key seed is 48 bytes");
    });

    it("keeps a public key beside a stored seed only", async () => {
      const publicKey = new Uint8Array(32).fill(4);
      await store.setPublicKey("p1", DEVICE, publicKey);
      await expect(store.getPublicKey("p1", DEVICE)).resolves.toBeNull();
      await store.putIfAbsent("p1", DEVICE, seedOf(1));
      await expect(store.getPublicKey("p1", DEVICE)).resolves.toBeNull();
      await store.setPublicKey("p1", DEVICE, publicKey);
      await expect(store.getPublicKey("p1", DEVICE)).resolves.toEqual(
        publicKey
      );
      await store.delete("p1", DEVICE);
      await expect(store.getPublicKey("p1", DEVICE)).resolves.toBeNull();
    });

    it("hands out copies", async () => {
      await store.putIfAbsent("p1", DEVICE, seedOf(3));
      const read = await store.get("p1", DEVICE);
      read?.fill(0);
      await expect(store.get("p1", DEVICE)).resolves.toEqual(seedOf(3));
    });

    it("deletes one device's key, or every key of a profile", async () => {
      await store.putIfAbsent("p1", DEVICE, seedOf(4));
      await store.putIfAbsent("p1", OTHER_DEVICE, seedOf(5));
      await store.putIfAbsent("p2", DEVICE, seedOf(6));
      await store.delete("p1", DEVICE);
      await expect(store.get("p1", DEVICE)).resolves.toBeNull();
      await expect(store.get("p1", OTHER_DEVICE)).resolves.toEqual(seedOf(5));
      await store.deleteProfile("p1");
      await expect(store.get("p1", OTHER_DEVICE)).resolves.toBeNull();
      await expect(store.get("p2", DEVICE)).resolves.toEqual(seedOf(6));
      // A new key after the profile's removal works again.
      await store.putIfAbsent("p1", DEVICE, seedOf(7));
      await expect(store.get("p1", DEVICE)).resolves.toEqual(seedOf(7));
    });

    it("makes, keeps and loads a device's approval key", async () => {
      await expect(
        loadApprovalKey(store, stubSigner, "p1", DEVICE)
      ).resolves.toBeNull();
      const made = await loadOrCreateApprovalKey(
        store,
        stubSigner,
        "p1",
        DEVICE
      );
      expect(made.seed).toHaveLength(48);
      expect(made.publicKey).toBe(bytesToHex(made.seed.slice(0, 32)));
      expect(made.keyHash).toBe(keccak256(made.seed.slice(0, 32)));
      const again = await loadOrCreateApprovalKey(
        store,
        stubSigner,
        "p1",
        DEVICE
      );
      expect(again).toEqual(made);
      await expect(
        loadApprovalKey(store, stubSigner, "p1", DEVICE)
      ).resolves.toEqual(made);
    });
  });
}

storeContract("memory", createMemoryPqApprovalKeyStore);

describe("IndexedDB", () => {
  let fake: ReturnType<typeof createFakeIndexedDb>;
  let uninstall: () => void;
  beforeEach(() => {
    fake = createFakeIndexedDb();
    uninstall = fake.install();
  });
  afterEach(() => {
    uninstall();
  });

  storeContract("IndexedDB", () =>
    createIndexedDbPqApprovalKeyStore(fake.factory)
  );

  it("keeps only ciphertext under a non-extractable key", async () => {
    const store = createIndexedDbPqApprovalKeyStore(fake.factory);
    const seed = seedOf(9);
    await store.putIfAbsent("p1", DEVICE, seed);
    const record = (await readRaw(fake.factory, "approval-keys", [
      "p1",
      DEVICE,
    ])) as Record<string, unknown>;
    expect(Object.keys(record).sort()).toEqual(
      ["ciphertext", "createdAt", "deviceKey", "iv", "profileId"].sort()
    );
    const ciphertext = new Uint8Array(record["ciphertext"] as ArrayBuffer);
    // 48 bytes and the 16-byte GCM tag; nothing of the seed in the clear.
    expect(ciphertext).toHaveLength(64);
    expect(
      Buffer.from(ciphertext).includes(Buffer.from(seed.slice(0, 8)))
    ).toBe(false);
    const keyRecord = (await readRaw(fake.factory, "keys", "p1")) as {
      key: CryptoKey;
    };
    expect(keyRecord.key.extractable).toBe(false);
    expect(keyRecord.key.algorithm).toMatchObject({
      name: "AES-GCM",
      length: 256,
    });
  });

  it("opens the seed again from a new connection (another tab)", async () => {
    await createIndexedDbPqApprovalKeyStore(fake.factory).putIfAbsent(
      "p1",
      DEVICE,
      seedOf(10)
    );
    await expect(
      createIndexedDbPqApprovalKeyStore(fake.factory).get("p1", DEVICE)
    ).resolves.toEqual(seedOf(10));
  });

  it("refuses a record moved to another device key", async () => {
    const store = createIndexedDbPqApprovalKeyStore(fake.factory);
    await store.putIfAbsent("p1", DEVICE, seedOf(11));
    const record = (await readRaw(fake.factory, "approval-keys", [
      "p1",
      DEVICE,
    ])) as Record<string, unknown>;
    await writeRaw(fake.factory, "approval-keys", {
      ...record,
      deviceKey: OTHER_DEVICE,
    });
    await expect(
      createIndexedDbPqApprovalKeyStore(fake.factory).get("p1", OTHER_DEVICE)
    ).rejects.toThrow();
  });

  it("two tabs creating keys at once end up with one seed", async () => {
    const left = createIndexedDbPqApprovalKeyStore(fake.factory);
    const right = createIndexedDbPqApprovalKeyStore(fake.factory);
    const [a, b] = await Promise.all([
      left.putIfAbsent("p1", DEVICE, seedOf(12)),
      right.putIfAbsent("p1", DEVICE, seedOf(13)),
    ]);
    expect(a).toEqual(b);
    await expect(left.get("p1", DEVICE)).resolves.toEqual(a);
    await expect(right.get("p1", DEVICE)).resolves.toEqual(a);
  });

  it("goes with 'Remove encrypted messages from this browser'", async () => {
    const store = createIndexedDbPqApprovalKeyStore(fake.factory);
    await store.putIfAbsent("p1", DEVICE, seedOf(14));
    expect(fake.has(E2EE_PQ_DB_NAME)).toBe(true);
    await removeAllE2eeLocalData(fake.factory);
    expect(fake.has(E2EE_PQ_DB_NAME)).toBe(false);
    await expect(store.get("p1", DEVICE)).resolves.toBeNull();
  });
});

describe("with the SLH-DSA signer", () => {
  it("returns the public key of the stored seed", async () => {
    const vectors = JSON.parse(
      readFileSync(
        join(process.cwd(), "__tests__/fixtures/e2ee-pq-vectors.json"),
        "utf8"
      )
    ) as { keys: Record<string, string> };
    const signer = new PqSigner({
      wasmBytes: new Uint8Array(
        readFileSync(join(process.cwd(), "public", PQ_WASM_MANIFEST.file))
      ),
      useWorker: false,
    });
    const store = createMemoryPqApprovalKeyStore();
    const seed = hexToBytes(vectors.keys["approval_1_seed"] as `0x${string}`);
    await store.putIfAbsent("p1", DEVICE, seed);
    await expect(
      loadApprovalKey(store, signer, "p1", DEVICE)
    ).resolves.toMatchObject({
      publicKey: vectors.keys["approval_1_public_key"],
      keyHash: vectors.keys["approval_1_key_hash"],
    });
  });
});
