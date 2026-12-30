/**
 * @jest-environment node
 *
 * Integration: real OpenMLS WASM engines + fake delivery service + fake
 * backup server. Turn on, incremental append, restore onto a fresh device,
 * rejoin through a normal MLS device add, new code, quota, turn off.
 */
import { base64ToBytes, utf8Encode } from "@/lib/e2ee/bytes";
import type { EngineContext } from "@/lib/e2ee/engine/context";
import { E2eeBackupManager } from "@/lib/e2ee/backup/manager";
import { createMemoryBackupStateStore } from "@/lib/e2ee/backup/state";
import { generateRecoveryCode } from "@/lib/e2ee/backup/recovery-code";
import {
  createFakeBackupServer,
  type FakeBackupServer,
} from "../support/fakeBackupServer";
import {
  addDevice,
  addUser,
  createWorld,
  settle,
  startDevice,
  stopDevice,
  texts,
  type TestDevice,
  type World,
} from "../support/harness";

jest.setTimeout(180_000);

const idleScheduler = {
  setTimeout: () => 0,
  clearTimeout: () => undefined,
};

function managerFor(
  world: World,
  server: FakeBackupServer,
  device: TestDevice
): E2eeBackupManager {
  return new E2eeBackupManager({
    profileId: device.profileId,
    engine: device.engine,
    api: server.clientFor(device.profileId),
    state: createMemoryBackupStateStore(),
    now: world.clock.now,
    scheduler: idleScheduler,
  });
}

/** A device's read position in `g`, from the engine's own records. */
const readSeqOf = (device: TestDevice, g: string): number | undefined =>
  (device.engine as unknown as { ctx: EngineContext }).ctx.store.groups.get(g)
    ?.record.readSeq;

const errorCode = async (promise: Promise<unknown>) => {
  try {
    await promise;
  } catch (error) {
    return (error as { code?: string }).code ?? "unknown";
  }
  return null;
};

/** Every string in a request body, plus base64 fields decoded to text. */
function requestText(server: FakeBackupServer): string {
  const parts: string[] = [];
  const visit = (value: unknown) => {
    if (typeof value === "string") {
      parts.push(value);
      try {
        parts.push(Buffer.from(base64ToBytes(value)).toString("latin1"));
      } catch {
        // not base64
      }
    } else if (value && typeof value === "object") {
      Object.values(value).forEach(visit);
    }
  };
  server.requests.forEach((request) => visit(request.body));
  return parts.join("\n");
}

describe("E2EE encrypted history backup", () => {
  it("keeps the activity of a saved batch when the rest of the restore fails", async () => {
    const world = await createWorld();
    const alice = await addUser(world, "alice");
    const bob = await addUser(world, "bob");
    const g = await alice.primary.engine.createConversation({
      profileIds: ["bob"],
      kind: "group",
      name: "Original",
    });
    await settle(world);
    const history = await alice.primary.engine.backupHistory();
    const notice = history.messages.find(
      (row) => row.g === g && row.kind === "notice"
    )!;
    const at = notice.serverTs;
    history.messages = Array.from({ length: 101 }, (_, index) => ({
      ...notice,
      seq: index + 1,
      id: `notice-${index}`,
      serverTs: at + index,
      notice: {
        ...notice.notice!,
        type: index === 1 || index === 100 ? "renamed" : "safety_code_changed",
      },
    }));
    history.groups.find((group) => group.g === g)!.lastActivityAt = at + 100;
    stopDevice(world, alice.primary);
    stopDevice(world, bob.primary);
    const fresh = await addDevice(world, alice);
    const storage = fresh.storage;
    const write = storage.writeBatch.bind(storage);
    const writes = jest
      .spyOn(storage, "writeBatch")
      .mockImplementationOnce(write)
      .mockRejectedValueOnce(new Error("disk full"));
    await expect(fresh.engine.importBackupHistory(history)).rejects.toThrow(
      "disk full"
    );
    writes.mockRestore();
    const saved = (await storage.listGroups("alice")).find(
      (group) => group.g === g
    )!;
    expect(saved.history?.count).toBe(100);
    expect(saved.lastActivityAt).toBe(at + 1);
    expect(fresh.engine.getConversation(g)?.updatedAt).toBe(at + 1);
    // A failed row cannot be picked up by an unrelated later checkpoint.
    const retry = await fresh.engine.importBackupHistory(history);
    expect(retry.messages).toBe(1);
    expect(fresh.engine.getConversation(g)?.updatedAt).toBe(at + 100);
  });

  it("keeps a completed chat's backup date if the next chat fails to save", async () => {
    const world = await createWorld();
    const alice = await addUser(world, "alice");
    const bob = await addUser(world, "bob");
    const engine = alice.primary.engine;
    const first = await engine.createConversation({
      profileIds: ["bob"],
      kind: "group",
      name: "First",
    });
    const second = await engine.createConversation({
      profileIds: ["bob"],
      kind: "group",
      name: "Second",
    });
    await settle(world);
    const history = await engine.backupHistory();
    const notice = history.messages.find(
      (row) => row.g === first && row.kind === "notice"
    )!;
    const at = notice.serverTs;
    const groups = [first, second].map(
      (g) => history.groups.find((row) => row.g === g)!
    );
    const messages = groups.flatMap(({ g }) =>
      Array.from({ length: 100 }, (_, index) => ({
        ...notice,
        g,
        id: `${g}-${index}`,
        seq: index + 1,
        serverTs: at + index,
      }))
    );
    // The last reaction is dated only in the group record.
    groups[0]!.lastActivityAt = at + 200;
    stopDevice(world, alice.primary);
    stopDevice(world, bob.primary);
    const fresh = await addDevice(world, alice);
    const write = fresh.storage.writeBatch.bind(fresh.storage);
    const writes = jest
      .spyOn(fresh.storage, "writeBatch")
      .mockImplementationOnce(write)
      .mockRejectedValueOnce(new Error("disk full"));
    await expect(
      fresh.engine.importBackupHistory({ groups, messages })
    ).rejects.toThrow("disk full");
    writes.mockRestore();
    const saved = await fresh.storage.listGroups("alice");
    expect(saved.find((row) => row.g === first)?.lastActivityAt).toBe(at + 200);
    expect(saved.find((row) => row.g === second)).toBeUndefined();
    expect(fresh.engine.getConversation(second)).toBeNull();
    const retry = await fresh.engine.importBackupHistory({ groups, messages });
    expect(retry).toMatchObject({ conversations: 1, messages: 100 });
  });

  it("publishes the restored activity date only after the history checkpoint succeeds", async () => {
    const world = await createWorld();
    const alice = await addUser(world, "alice");
    await addUser(world, "bob");
    const { engine, storage } = alice.primary;
    const g = await engine.createConversation({
      profileIds: ["bob"],
      kind: "dm",
    });
    await settle(world);
    const before = engine.getConversation(g)!.updatedAt;
    const history = await engine.backupHistory();
    const restored = history.groups.find((group) => group.g === g)!;
    world.clock.advance(1000);
    restored.lastActivityAt = world.clock.now();
    expect(restored.lastActivityAt).toBeGreaterThan(before);
    const writes = jest
      .spyOn(storage, "writeBatch")
      .mockRejectedValueOnce(new Error("disk full"));
    await expect(engine.importBackupHistory(history)).rejects.toThrow(
      "disk full"
    );
    writes.mockRestore();
    expect(engine.getConversation(g)?.updatedAt).toBe(before);
    expect(
      (await engine.backupHistory()).groups.find((group) => group.g === g)
        ?.lastActivityAt
    ).toBe(before);
    await engine.importBackupHistory(history);
    expect(engine.getConversation(g)?.updatedAt).toBe(restored.lastActivityAt);
  });

  it("backs up incrementally, restores onto a fresh device and rejoins through MLS", async () => {
    const world = await createWorld();
    const server = createFakeBackupServer(world.clock.now);
    const alice = await addUser(world, "alice");
    const bob = await addUser(world, "bobbackuppeer");
    const a = alice.primary.engine;
    const g = await a.createConversation({
      profileIds: ["bobbackuppeer"],
      kind: "dm",
    });
    await settle(world);
    await a.send(g, { text: "secret alpha" });
    await bob.primary.engine.send(g, { text: "secret bravo" });
    await settle(world);
    const edited = a.getMessages(g).find((m) => m.text === "secret alpha")!;
    await a.edit(g, edited.id, "secret alpha edited");
    await settle(world);

    // Turn on: the code is generated locally and nothing is sent until confirmed.
    const backupA = managerFor(world, server, alice.primary);
    await backupA.start();
    expect(backupA.getSnapshot().phase).toBe("off");
    const initialCheck = world.clock.now();
    expect(backupA.getSnapshot().statusCheckedAt).toBe(initialCheck);
    world.clock.advance(1_000);
    const prepared = await backupA.prepareBackup();
    expect(server.requests.filter((r) => r.method !== "GET")).toHaveLength(0);
    const progress: { done: number; total: number }[] = [];
    const stopWatching = backupA.subscribe(() => {
      const current = backupA.getSnapshot().progress;
      if (current) {
        progress.push(current);
      }
    });
    await backupA.confirmBackup(prepared);
    stopWatching();
    expect(backupA.getSnapshot()).toMatchObject({
      phase: "on",
      uploading: false,
      statusCheckedAt: world.clock.now(),
      lastError: null,
      progress: null,
      // One DM, its notices and the three messages (one of them edited).
      counts: { chats: 1 },
    });
    expect(progress.length).toBeGreaterThanOrEqual(1);
    expect(progress[0]).toMatchObject({ done: 0 });
    const messagesBackedUp = backupA.getSnapshot().counts?.messages ?? 0;
    expect(messagesBackedUp).toBeGreaterThanOrEqual(2);
    const [generation] = server.generations("alice");
    expect(generation).toMatchObject({ active: true });
    const firstChunks = generation!.chunk_count;
    expect(firstChunks).toBeGreaterThanOrEqual(1);

    // Incremental: only what changed is appended; an idle run appends nothing.
    await a.send(g, { text: "secret charlie" });
    await settle(world);
    const lastMessage = a.getConversation(g)!.lastMessage!;
    world.clock.advance(2000);
    await a.react(g, lastMessage.id, ":fire:", true);
    await settle(world);
    const activity = a.getConversation(g)!.updatedAt;
    expect(activity).toBeGreaterThan(lastMessage.serverTs);
    await backupA.backupNow();
    expect(server.generations("alice")[0]!.chunk_count).toBe(firstChunks + 1);
    expect(backupA.getSnapshot().counts?.messages).toBe(messagesBackedUp + 1);
    await backupA.backupNow();
    expect(server.generations("alice")[0]!.chunk_count).toBe(firstChunks + 1);

    // No plaintext ever leaves the client.
    const sent = requestText(server);
    for (const secret of [
      "secret",
      "alpha",
      "bravo",
      "charlie",
      "bobbackuppeer",
    ]) {
      expect(sent).not.toContain(secret);
    }
    expect(sent).not.toContain(prepared.code);
    for (const request of server.requests) {
      const data = (request.body as { data?: string } | null)?.data;
      if (data) {
        expect([4096, 16_384, 65_536, 262_144, 1_048_576]).toContain(
          base64ToBytes(data).length
        );
        expect(
          Buffer.from(base64ToBytes(data)).includes(
            Buffer.from(utf8Encode("secret"))
          )
        ).toBe(false);
      }
    }

    // Lose every device; a fresh device enrolls with empty storage. Bob is
    // offline meanwhile, so the restore happens before any MLS re-add.
    stopDevice(world, alice.primary);
    stopDevice(world, bob.primary);
    const fresh = await addDevice(world, alice);
    expect(fresh.engine.getConversation(g)).toBeNull();
    const backupB = managerFor(world, server, fresh);
    await backupB.start();
    expect(backupB.getSnapshot().phase).toBe("available");

    // Malformed and wrong codes fail cleanly and import nothing.
    await expect(errorCode(backupB.restore("ABCD-EFGH"))).resolves.toBe(
      "E2EE_BACKUP_CODE_FORMAT"
    );
    const wrong = await generateRecoveryCode();
    await expect(errorCode(backupB.restore(wrong.code))).resolves.toBe(
      "E2EE_BACKUP_WRONG_CODE"
    );
    expect(fresh.engine.getConversation(g)).toBeNull();
    expect(backupB.getSnapshot().phase).toBe("available");

    // The right code restores past history (read-only until re-added).
    const result = await backupB.restore(prepared.code.toLowerCase());
    expect(result.conversations).toBe(1);
    expect(result.messages).toBeGreaterThanOrEqual(3);
    expect(fresh.engine.getConversation(g)).toMatchObject({
      status: "restored",
      updatedAt: activity,
      kind: "dm",
    });
    expect(texts(fresh.engine.getMessages(g))).toEqual(
      expect.arrayContaining([
        "secret alpha edited",
        "secret bravo",
        "secret charlie",
      ])
    );
    expect(backupB.getSnapshot().phase).toBe("on");
    const lastBeforeRejoin = fresh.engine.getConversation(g)?.lastMessage;
    expect(lastBeforeRejoin).not.toBeNull();
    const lookup = jest
      .spyOn(fresh.options.api, "getGroup")
      .mockRejectedValueOnce(new Error("offline"));
    // The old device disappears between the Welcome and the first roster.
    // The remaining device's join epoch alone cannot prove a new invitation.
    const getLog = fresh.options.api.getLog.bind(fresh.options.api);
    const log = jest
      .spyOn(fresh.options.api, "getLog")
      .mockImplementationOnce(async (...args) => {
        const page = await getLog(...args);
        return {
          ...page,
          group: {
            ...page.group,
            epoch: page.group.epoch + 1,
            roster: page.group.roster.filter(
              (member) =>
                member.profile_id !== alice.profileId ||
                member.device_key === args[1].deviceKey
            ),
          },
        };
      });

    // Bob comes back; his device adds the new device through a normal MLS
    // device add. The restored history stays and new messages arrive.
    const bobAgain = await startDevice(world, "bobbackuppeer", bob.account, {
      storage: bob.primary.storage,
    });
    bob.devices.push(bobAgain);
    bob.primary = bobAgain;
    bobAgain.engine.setOpenConversation(g);
    await settle(world);
    expect(fresh.engine.getConversation(g)?.status).toBe("active");
    expect(lookup).toHaveBeenCalledWith(g, expect.any(String));
    lookup.mockRestore();
    expect(log).toHaveBeenCalledWith(g, expect.any(Object));
    log.mockRestore();
    expect(fresh.engine.getConversation(g)?.updatedAt).toBe(activity);
    expect(fresh.engine.getConversation(g)?.lastMessage).toEqual(
      lastBeforeRejoin
    );
    await bobAgain.engine.send(g, { text: "secret delta" });
    await settle(world);
    expect(texts(fresh.engine.getMessages(g))).toEqual(
      expect.arrayContaining([
        "secret alpha edited",
        "secret bravo",
        "secret charlie",
        "secret delta",
      ])
    );

    // The restored device keeps the same backup going (incremental).
    const before = server.generations("alice")[0]!.chunk_count;
    await backupB.backupNow();
    expect(server.generations("alice")[0]!.chunk_count).toBeGreaterThan(before);

    // New recovery code: a new generation replaces the old one; the old code
    // no longer opens anything.
    const rotated = await backupB.prepareBackup();
    await backupB.confirmBackup(rotated);
    const generations = server.generations("alice");
    expect(generations).toHaveLength(1);
    expect(generations[0]!.backup_id).not.toBe(generation!.backup_id);
    const third = await addDevice(world, alice);
    const backupC = managerFor(world, server, third);
    await backupC.start();
    await expect(errorCode(backupC.restore(prepared.code))).resolves.toBe(
      "E2EE_BACKUP_WRONG_CODE"
    );
    // Restored either as a read-only chat or merged into one it already joined.
    await expect(backupC.restore(rotated.code)).resolves.toMatchObject({
      messages: expect.any(Number),
    });
    expect(texts(third.engine.getMessages(g))).toEqual(
      expect.arrayContaining(["secret delta"])
    );

    // Quota: the server refuses and the error is surfaced, nothing breaks.
    server.quotaBytes = server.generations("alice")[0]!.size;
    await bob.primary.engine.send(g, { text: "secret echo" });
    await settle(world);
    await expect(errorCode(backupB.backupNow())).resolves.toBe(
      "E2EE_BACKUP_QUOTA"
    );
    expect(backupB.getSnapshot().lastError).toBe("E2EE_BACKUP_QUOTA");
    server.quotaBytes = 256 * 1024 * 1024;
    await backupB.backupNow();
    expect(backupB.getSnapshot().lastError).toBeNull();

    // Turn off (revoke the code): everything is deleted on the server; the
    // other connected device notices on its next run.
    await backupB.turnOff();
    expect(server.generations("alice")).toHaveLength(0);
    expect(backupB.getSnapshot().phase).toBe("off");
    await expect(errorCode(backupC.backupNow())).resolves.toBe(
      "E2EE_BACKUP_REPLACED"
    );
    expect(backupC.getSnapshot().phase).toBe("off");
    await expect(errorCode(backupC.restore(rotated.code))).resolves.toBe(
      "E2EE_BACKUP_NONE"
    );
  });

  it("keeps a first upload that failed in the background, with the same code", async () => {
    const world = await createWorld();
    const server = createFakeBackupServer(world.clock.now);
    const alice = await addUser(world, "alice");
    await addUser(world, "bobbackupretry");
    const g = await alice.primary.engine.createConversation({
      profileIds: ["bobbackupretry"],
      kind: "dm",
    });
    await settle(world);
    await alice.primary.engine.send(g, { text: "kept for later" });
    await settle(world);

    const backup = managerFor(world, server, alice.primary);
    await backup.start();
    const prepared = await backup.prepareBackup();
    // The generation is created, then the first upload fails: recorded and
    // retried like a failed queued run, not rejected.
    server.quotaBytes = 1;
    await expect(backup.confirmBackup(prepared)).resolves.toBe(false);
    expect(backup.getSnapshot()).toMatchObject({
      phase: "on",
      uploading: true,
      busy: false,
      lastError: "E2EE_BACKUP_QUOTA",
      progress: null,
    });

    // It carries on from there, with no new code.
    server.quotaBytes = 256 * 1024 * 1024;
    await backup.backupNow();
    expect(backup.getSnapshot()).toMatchObject({
      phase: "on",
      uploading: false,
      lastError: null,
      counts: { chats: 1 },
    });
    expect(server.generations("alice")).toHaveLength(1);
  });

  it("imports nothing if the active backup disappears during restore", async () => {
    const world = await createWorld();
    const server = createFakeBackupServer(world.clock.now);
    const alice = await addUser(world, "alice");
    const original = managerFor(world, server, alice.primary);
    await original.start();
    const prepared = await original.prepareBackup();
    await original.confirmBackup(prepared);
    const fresh = await addDevice(world, alice);
    const api = server.clientFor("alice");
    const read = api.listChunks;
    api.listChunks = async (...args) => {
      const page = await read(...args);
      if (page.next_after_seq === null) {
        await api.deleteAll();
      }
      return page;
    };
    const state = createMemoryBackupStateStore();
    const restoring = new E2eeBackupManager({
      profileId: "alice",
      engine: fresh.engine,
      api,
      state,
      now: world.clock.now,
      scheduler: idleScheduler,
    });
    await restoring.start();
    const imported = jest.spyOn(fresh.engine, "importBackupHistory");
    await expect(errorCode(restoring.restore(prepared.code))).resolves.toBe(
      "E2EE_BACKUP_REPLACED"
    );
    expect(imported).not.toHaveBeenCalled();
    expect(await state.get("alice")).toBeNull();
    restoring.dispose();
    original.dispose();
  });

  it("unlocks the recovery secret of the active backup without restoring (D258(b))", async () => {
    const world = await createWorld();
    const server = createFakeBackupServer(world.clock.now);
    const alice = await addUser(world, "alice");
    const backup = managerFor(world, server, alice.primary);
    await backup.start();
    await expect(errorCode(backup.unlockRecoverySecret("ABCD"))).resolves.toBe(
      "E2EE_BACKUP_CODE_FORMAT"
    );
    const prepared = await backup.prepareBackup();
    // No backup yet: nothing to check the code against.
    await expect(
      errorCode(backup.unlockRecoverySecret(prepared.code))
    ).resolves.toBe("E2EE_BACKUP_NONE");
    await backup.confirmBackup(prepared);
    const listed = server.requests.length;

    await expect(
      backup.unlockRecoverySecret(prepared.code.toLowerCase())
    ).resolves.toEqual({
      secret: prepared.secret,
      backupId: server.generations("alice")[0]!.backup_id,
    });
    const wrong = await generateRecoveryCode();
    await expect(
      errorCode(backup.unlockRecoverySecret(wrong.code))
    ).resolves.toBe("E2EE_BACKUP_WRONG_CODE");
    // Only the status was read: no chunk downloaded, nothing written.
    expect(
      server.requests
        .slice(listed)
        .every(
          (request) => request.method === "GET" && !/chunk/.test(request.path)
        )
    ).toBe(true);
  });

  it("restores pins and unpins from incremental encrypted backups", async () => {
    const world = await createWorld();
    const server = createFakeBackupServer(world.clock.now);
    const alice = await addUser(world, "alice");
    const bob = await addUser(world, "bob");
    const engine = alice.primary.engine;
    const dm = await engine.createConversation({
      profileIds: [bob.profileId],
      kind: "dm",
    });
    const group = await engine.createConversation({
      profileIds: [bob.profileId],
      kind: "group",
    });
    await settle(world);
    await engine.setConversationPinned(dm, true);

    const backup = managerFor(world, server, alice.primary);
    await backup.start();
    const prepared = await backup.prepareBackup();
    await backup.confirmBackup(prepared);

    await engine.setConversationPinned(dm, false);
    await engine.setConversationPinned(group, true);
    await backup.backupNow();
    stopDevice(world, alice.primary);
    stopDevice(world, bob.primary);

    const fresh = await startDevice(world, alice.profileId, alice.account);
    const restore = managerFor(world, server, fresh);
    await restore.start();
    await restore.restore(prepared.code);
    expect(fresh.engine.getConversation(dm)).toBeDefined();
    expect(fresh.engine.getConversation(dm)?.pinned).toBeUndefined();
    expect(fresh.engine.getConversation(group)?.pinned).toBe(true);
  });

  it("backs up a change to pin order on its own", async () => {
    const world = await createWorld();
    const server = createFakeBackupServer(world.clock.now);
    const alice = await addUser(world, "alice");
    const bob = await addUser(world, "bob");
    const engine = alice.primary.engine;
    const dm = await engine.createConversation({
      profileIds: [bob.profileId],
      kind: "dm",
    });
    const group = await engine.createConversation({
      profileIds: [bob.profileId],
      kind: "group",
    });
    await settle(world);
    await engine.setConversationPinned(dm, true);
    await engine.setConversationPinned(group, true);

    const backup = managerFor(world, server, alice.primary);
    await backup.start();
    const prepared = await backup.prepareBackup();
    await backup.confirmBackup(prepared);
    await engine.moveConversationPin(`group:${group}`, `dm:${bob.profileId}`);
    await backup.backupNow();
    stopDevice(world, alice.primary);
    stopDevice(world, bob.primary);

    const fresh = await startDevice(world, alice.profileId, alice.account);
    const restore = managerFor(world, server, fresh);
    await restore.start();
    await restore.restore(prepared.code);
    expect(fresh.engine.getConversation(group)?.pinPosition).toBe(0);
    expect(fresh.engine.getConversation(dm)?.pinPosition).toBe(1);
  });

  it("backs up read positions with other changes, alone at most every 6 h, and restores them (P60 §5)", async () => {
    const world = await createWorld();
    const server = createFakeBackupServer(world.clock.now);
    const alice = await addUser(world, "alice", { readSync: true });
    const bob = await addUser(world, "bobreadspeer");
    const a = alice.primary.engine;
    const g = await a.createConversation({
      profileIds: ["bobreadspeer"],
      kind: "dm",
    });
    await settle(world);
    await bob.primary.engine.send(g, { text: "one" });
    await bob.primary.engine.send(g, { text: "two" });
    await settle(world);
    a.markRead(g);
    bob.primary.engine.markRead(g);
    await settle(world);
    // Only a device with read-state sync on backs up read positions.
    expect((await a.backupHistory()).reads?.[g]).toBeGreaterThan(0);
    expect((await bob.primary.engine.backupHistory()).reads).toBeUndefined();

    const backupA = managerFor(world, server, alice.primary);
    await backupA.start();
    const prepared = await backupA.prepareBackup();
    await backupA.confirmBackup(prepared);
    const chunks = () => server.generations("alice")[0]!.chunk_count;
    const afterOn = chunks();

    // A new message goes up; a read alone waits.
    await bob.primary.engine.send(g, { text: "three" });
    await settle(world);
    await backupA.backupNow();
    expect(chunks()).toBe(afterOn + 1);
    a.markRead(g);
    await settle(world);
    expect(a.getConversation(g)?.unread).toBe(0);
    await backupA.backupNow();
    expect(chunks()).toBe(afterOn + 1);
    // Six hours later the read goes up on its own, once.
    world.clock.advance(6 * 60 * 60_000 + 1_000);
    await backupA.backupNow();
    expect(chunks()).toBe(afterOn + 2);
    await backupA.backupNow();
    expect(chunks()).toBe(afterOn + 2);

    // One more message, unread, then the device is lost.
    await bob.primary.engine.send(g, { text: "four" });
    await settle(world);
    await backupA.backupNow();
    stopDevice(world, alice.primary);
    stopDevice(world, bob.primary);

    const fresh = await startDevice(world, "alice", alice.account, {
      extra: { readSync: true },
    });
    alice.devices.push(fresh);
    const backupB = managerFor(world, server, fresh);
    await backupB.start();
    await backupB.restore(prepared.code);
    // Read up to "three" before; only "four" is unread after the restore.
    expect(texts(fresh.engine.getMessages(g))).toEqual(
      expect.arrayContaining(["one", "two", "three", "four"])
    );
    expect(fresh.engine.getConversation(g)?.unread).toBe(1);
  });

  it("never restores a read position past the chat's latest known message (prxt)", async () => {
    const world = await createWorld();
    const alice = await addUser(world, "alice", { readSync: true });
    const bob = await addUser(world, "bobcappeer");
    const a = alice.primary.engine;
    const g = await a.createConversation({
      profileIds: ["bobcappeer"],
      kind: "dm",
    });
    await settle(world);
    await bob.primary.engine.send(g, { text: "one" });
    await bob.primary.engine.send(g, { text: "two" });
    await settle(world);
    const history = await a.backupHistory();
    const lastRestored = Math.max(...history.messages.map((m) => m.seq));
    // The backup claims a read position far past what it holds.
    history.reads = { [g]: lastRestored + 20 };

    // A chat restored from the backup: capped at the last restored message.
    stopDevice(world, alice.primary);
    stopDevice(world, bob.primary);
    const fresh = await startDevice(world, "alice", alice.account, {
      extra: { readSync: true },
    });
    alice.devices.push(fresh);
    await fresh.engine.importBackupHistory(history);
    expect(fresh.engine.getConversation(g)?.status).toBe("restored");
    expect(readSeqOf(fresh, g)).toBe(lastRestored);
  });

  it("caps a backed-up position at the server's last_seq for a chat already on the device (prxt)", async () => {
    const world = await createWorld();
    const alice = await addUser(world, "alice", { readSync: true });
    const bob = await addUser(world, "bobcappeer2");
    const a = alice.primary.engine;
    const g = await a.createConversation({
      profileIds: ["bobcappeer2"],
      kind: "dm",
    });
    await settle(world);
    await bob.primary.engine.send(g, { text: "seen" });
    await settle(world);
    const history = await a.backupHistory();
    const cursor = Math.max(...history.messages.map((m) => m.seq));
    history.reads = { [g]: cursor + 50 };
    expect(readSeqOf(alice.primary, g)).toBe(0);

    await a.importBackupHistory(history);
    // Moved to what the server lists for the chat, not to the backup's 50
    // past it, so the next message still counts as unread.
    const position = readSeqOf(alice.primary, g) ?? 0;
    expect(position).toBeGreaterThanOrEqual(cursor);
    expect(position).toBeLessThan(cursor + 50);
    expect(a.getConversation(g)?.unread).toBe(0);
    await bob.primary.engine.send(g, { text: "after the restore" });
    await settle(world);
    expect(a.getConversation(g)?.unread).toBe(1);
  });
});
