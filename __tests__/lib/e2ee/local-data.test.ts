/**
 * @jest-environment node
 */
import {
  createMemoryBackupStateStore,
  E2EE_BACKUP_DB_NAME,
  type BackupLocalState,
  type getDefaultBackupStateStore,
} from "@/lib/e2ee/backup/state";
import {
  removeAllE2eeLocalData,
  removeE2eeProfileLocalData,
} from "@/lib/e2ee/local-data";
import {
  createIndexedDbE2eeStorage,
  createMemoryE2eeStorage,
  E2EE_DB_NAME,
} from "@/lib/e2ee/storage";
import type { StoredDevice } from "@/lib/e2ee/records";
import { createMemoryPqApprovalKeyStore } from "@/lib/e2ee/pq/approval-key-store";
import { createFakeIndexedDb } from "./support/fakeIndexedDb";
import { createFakeLocks } from "./support/fakeLocks";

describe("removing encrypted messages from this browser", () => {
  it("sign out of all deletes the engine and backup databases", async () => {
    const fake = createFakeIndexedDb();
    const uninstall = fake.install();
    try {
      const storage = createIndexedDbE2eeStorage(fake.factory);
      await storage.writeBatch("p1", {
        expectedVersion: 0,
        wasmState: new Uint8Array([1]),
      });
      // The backup state database exists too.
      const backupOpen = fake.factory.open(E2EE_BACKUP_DB_NAME, 1);
      backupOpen.onsuccess = () => {
        backupOpen.result.onversionchange = () => backupOpen.result.close();
      };
      await new Promise((resolve) => setTimeout(resolve, 5));
      expect(fake.has(E2EE_DB_NAME)).toBe(true);
      expect(fake.has(E2EE_BACKUP_DB_NAME)).toBe(true);

      await removeAllE2eeLocalData(fake.factory);

      expect(fake.has(E2EE_DB_NAME)).toBe(false);
      expect(fake.has(E2EE_BACKUP_DB_NAME)).toBe(false);
      // The open connection closed and reopens empty, keyless.
      expect(await storage.getWasmState("p1")).toBeNull();
      expect(await storage.getStateVersion("p1")).toBe(0);
    } finally {
      uninstall();
    }
  });

  it("a normal sign-out removes one profile under its engine lock", async () => {
    const storage = createMemoryE2eeStorage();
    const backupState = createMemoryBackupStateStore();
    await storage.writeBatch("p1", { wasmState: new Uint8Array([1]) });
    await storage.writeBatch("p2", { wasmState: new Uint8Array([2]) });
    await backupState.put({ profileId: "p1" } as BackupLocalState);

    await removeE2eeProfileLocalData("p1", {
      storage,
      backupState,
      locks: createFakeLocks(),
    });

    expect(await storage.getWasmState("p1")).toBeNull();
    expect(await storage.getWasmState("p2")).toEqual(new Uint8Array([2]));
    expect(await backupState.get("p1")).toBeNull();
    // Any engine that loaded p1 before the removal is now stale.
    expect(await storage.getStateVersion("p1")).toBe(1);
  });

  it("removes the profile's post-quantum approval keys (D258(b))", async () => {
    const pqApprovalKeys = createMemoryPqApprovalKeyStore();
    const seed = new Uint8Array(48).fill(1);
    await pqApprovalKeys.putIfAbsent("p1", "0xaa", seed);
    await pqApprovalKeys.putIfAbsent("p1", "0xbb", seed);
    await pqApprovalKeys.putIfAbsent("p2", "0xaa", seed);

    // A revoked device's key goes alone; a replacement device's stays.
    await removeE2eeProfileLocalData("p1", {
      storage: createMemoryE2eeStorage(),
      backupState: createMemoryBackupStateStore(),
      pqApprovalKeys,
      locks: createFakeLocks(),
      onlyDeviceKey: "0xAA",
    });
    expect(await pqApprovalKeys.get("p1", "0xaa")).toBeNull();
    expect(await pqApprovalKeys.get("p1", "0xbb")).toEqual(seed);

    await removeE2eeProfileLocalData("p1", {
      storage: createMemoryE2eeStorage(),
      backupState: createMemoryBackupStateStore(),
      pqApprovalKeys,
      locks: createFakeLocks(),
    });
    expect(await pqApprovalKeys.get("p1", "0xbb")).toBeNull();
    expect(await pqApprovalKeys.get("p2", "0xaa")).toEqual(seed);
  });
});

describe("removing a revoked device's data", () => {
  const storedDevice = (deviceKey: string) =>
    ({ profileId: "p1", deviceKey }) as unknown as StoredDevice;
  const backupOf = (deviceKey: string) =>
    ({ profileId: "p1", deviceKey }) as BackupLocalState;

  it("removes the backup state on a retry after the device was already cleared", async () => {
    // The first attempt cleared the device, then failed on the backup state.
    const storage = createMemoryE2eeStorage();
    const backupState = createMemoryBackupStateStore();
    await backupState.put(backupOf("0xaa"));
    await expect(
      removeE2eeProfileLocalData("p1", {
        storage,
        backupState,
        locks: createFakeLocks(),
        onlyDeviceKey: "0xAA",
      })
    ).resolves.toBe(true);
    expect(await backupState.get("p1")).toBeNull();
  });

  it("keeps a replacement device's backup state", async () => {
    const storage = createMemoryE2eeStorage();
    const backupState = createMemoryBackupStateStore();
    await backupState.put(backupOf("0xbb"));
    await expect(
      removeE2eeProfileLocalData("p1", {
        storage,
        backupState,
        locks: createFakeLocks(),
        onlyDeviceKey: "0xaa",
      })
    ).resolves.toBe(false);
    expect((await backupState.get("p1"))?.deviceKey).toBe("0xbb");
  });

  it("checks the backup state's device in the same IndexedDB write as its delete", async () => {
    const fake = createFakeIndexedDb();
    const uninstall = fake.install();
    try {
      let store: ReturnType<typeof getDefaultBackupStateStore> | null = null;
      jest.isolateModules(() => {
        store = (
          jest.requireActual("@/lib/e2ee/backup/state") as {
            getDefaultBackupStateStore: typeof getDefaultBackupStateStore;
          }
        ).getDefaultBackupStateStore();
      });
      const backupState = store!;
      await backupState.put(backupOf("0xbb"));
      await expect(backupState.deleteIfDevice("p1", "0xaa")).resolves.toBe(
        false
      );
      expect((await backupState.get("p1"))?.deviceKey).toBe("0xbb");
      await expect(backupState.deleteIfDevice("p1", "0xBB")).resolves.toBe(
        true
      );
      expect(await backupState.get("p1")).toBeNull();
    } finally {
      uninstall();
    }
  });

  it("removes it while that device is still the one stored here", async () => {
    const storage = createMemoryE2eeStorage();
    await storage.writeBatch("p1", {
      device: storedDevice("0xAA"),
      wasmState: new Uint8Array([1]),
    });
    await expect(
      removeE2eeProfileLocalData("p1", {
        storage,
        backupState: createMemoryBackupStateStore(),
        locks: createFakeLocks(),
        onlyDeviceKey: "0xaa",
      })
    ).resolves.toBe(true);
    expect(await storage.getWasmState("p1")).toBeNull();
  });

  it("checks the device in the same IndexedDB write as the clear, also without Web Locks", async () => {
    const fake = createFakeIndexedDb();
    const uninstall = fake.install();
    try {
      const storage = createIndexedDbE2eeStorage(fake.factory);
      const backupState = createMemoryBackupStateStore();
      // A replacement device (and its backup state) was stored after the
      // revoked device's key was read.
      await storage.writeBatch("p1", {
        expectedVersion: 0,
        device: storedDevice("0xbb"),
        wasmState: new Uint8Array([3]),
      });
      await backupState.put(backupOf("0xbb"));
      await expect(
        removeE2eeProfileLocalData("p1", {
          storage,
          backupState,
          locks: null,
          onlyDeviceKey: "0xaa",
        })
      ).resolves.toBe(false);
      expect((await storage.getDevice("p1"))?.deviceKey).toBe("0xbb");
      expect(await storage.getWasmState("p1")).toEqual(new Uint8Array([3]));
      expect(await backupState.get("p1")).not.toBeNull();

      // The revoked device itself is cleared, with its backup state.
      await expect(
        removeE2eeProfileLocalData("p1", {
          storage,
          backupState,
          locks: null,
          onlyDeviceKey: "0xBB",
        })
      ).resolves.toBe(true);
      expect(await storage.getDevice("p1")).toBeNull();
      expect(await backupState.get("p1")).toBeNull();
    } finally {
      uninstall();
    }
  });

  it("keeps a device set up after the key was checked, under the lock", async () => {
    // Checked against 0xaa, but before the lock is held this browser set
    // up a new device: its data must not be removed.
    const storage = createMemoryE2eeStorage();
    await storage.writeBatch("p1", {
      device: storedDevice("0xbb"),
      wasmState: new Uint8Array([2]),
    });
    await expect(
      removeE2eeProfileLocalData("p1", {
        storage,
        backupState: createMemoryBackupStateStore(),
        locks: createFakeLocks(),
        onlyDeviceKey: "0xaa",
      })
    ).resolves.toBe(false);
    expect(await storage.getWasmState("p1")).toEqual(new Uint8Array([2]));
    expect((await storage.getDevice("p1"))?.deviceKey).toBe("0xbb");
  });
});

describe("removing all encrypted messages while another tab holds the database", () => {
  function blockingFactory(succeedAfterBlock: boolean): IDBFactory {
    return {
      deleteDatabase: () => {
        const req = {} as IDBOpenDBRequest;
        setTimeout(() => {
          req.onblocked?.({} as IDBVersionChangeEvent);
          if (succeedAfterBlock) {
            setTimeout(() => req.onsuccess?.({} as Event), 100);
          }
        }, 0);
        return req;
      },
    } as unknown as IDBFactory;
  }

  afterEach(() => {
    jest.useRealTimers();
  });

  it("fails instead of reporting success while the delete stays blocked", async () => {
    jest.useFakeTimers();
    const removal = removeAllE2eeLocalData(blockingFactory(false));
    const outcome = removal.then(
      () => "removed",
      () => "failed"
    );
    await jest.advanceTimersByTimeAsync(5000);
    await expect(outcome).resolves.toBe("failed");
  });

  it("succeeds once the other tab lets the delete finish", async () => {
    jest.useFakeTimers();
    const removal = removeAllE2eeLocalData(blockingFactory(true));
    await jest.advanceTimersByTimeAsync(200);
    await expect(removal).resolves.toBeUndefined();
  });
});
