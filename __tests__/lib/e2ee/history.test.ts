/** @jest-environment node */
import { IDBFactory, IDBKeyRange } from "fake-indexeddb";
import { createIndexedDbE2eeStorage, E2EE_DB_NAME } from "@/lib/e2ee/storage";
import { historyKey, emptyHistorySummary } from "@/lib/e2ee/history-order";
import { newRuntime } from "@/lib/e2ee/engine/groups";
import {
  confirmOutboxActivity,
  inheritActivity,
  inboxTime,
  mergeBackupActivity,
  recoverActivity,
  restoredActivity,
} from "@/lib/e2ee/engine/inbox-activity";
import {
  cacheMessage,
  historyAround,
  loadHistoryPage,
  updateHistorySummary,
  trimHistory,
} from "@/lib/e2ee/engine/history";
import type {
  StoredGroup,
  StoredMessage,
  StoredOutboxItem,
} from "@/lib/e2ee/records";
import type { EngineContext } from "@/lib/e2ee/engine/context";
import { checkpoint } from "@/lib/e2ee/engine/context";
import { EngineStore } from "@/lib/e2ee/engine/store";
import type { DeviceDirectory } from "@/lib/e2ee/engine/directory";

const message = (
  seq: number,
  changes: Partial<StoredMessage> = {}
): StoredMessage => ({
  id: `m-${seq}`,
  g: "g",
  seq,
  kind: "message",
  senderProfileId: "other",
  senderDeviceKey: null,
  ts: seq,
  serverTs: seq,
  text: `message ${seq}`,
  mentions: [],
  reply: null,
  attachments: [],
  editedAt: null,
  deleted: false,
  reactions: {},
  sigOk: true,
  undecryptable: false,
  pending: false,
  epoch: null,
  body: null,
  sig: null,
  ...changes,
});

beforeAll(() => {
  globalThis.IDBKeyRange = IDBKeyRange;
});

describe("inbox dates", () => {
  function notice(
    seq: number,
    type: NonNullable<StoredMessage["notice"]>["type"]
  ) {
    return message(seq, {
      kind: "notice",
      notice: { type, actorProfileId: "other", targetProfileIds: ["p"] },
    });
  }

  it("finds a rename behind paged device notices, then uses the saved time", async () => {
    const storage = createIndexedDbE2eeStorage(new IDBFactory());
    const ctx = { storage, profileId: "p" } as EngineContext;
    const rows = [
      message(1),
      notice(2, "renamed"),
      ...Array.from({ length: 42 }, (_, index) =>
        notice(index + 3, "device_added")
      ),
      notice(45, "safety_code_changed"),
      notice(46, "security_keys_changed"),
    ];
    await storage.writeBatch("p", { messages: rows });
    const history = await storage.historySummary("p", "g", 0);
    const record = {
      g: "g",
      metadata: { kind: "group" },
      history,
      updatedAt: 45,
    } as StoredGroup;
    const pages = jest.spyOn(storage, "pageMessages");
    await recoverActivity(ctx, record);
    expect(record.lastActivityAt).toBe(2);
    expect(record.updatedAt).toBe(45);
    expect(pages).toHaveBeenCalledTimes(2);
    await recoverActivity(ctx, record);
    expect(pages).toHaveBeenCalledTimes(2);
    expect(restoredActivity(undefined, rows, "p")).toBe(2);
    expect(restoredActivity(39, rows, "p")).toBe(39);
    expect(restoredActivity(1, rows, "p")).toBe(2);
  });

  it("retries a failed read and finds a departure at the same sequence as device cleanup", async () => {
    const storage = createIndexedDbE2eeStorage(new IDBFactory());
    const ctx = { storage, profileId: "p" } as EngineContext;
    await storage.writeBatch("p", {
      messages: [
        message(1),
        { ...notice(2, "left"), id: "notice-0" },
        { ...notice(2, "device_removed"), id: "notice-1" },
      ],
    });
    const record = {
      g: "g",
      metadata: { kind: "group" },
      history: await storage.historySummary("p", "g", 0),
    } as StoredGroup;
    expect(record.history?.tail?.id).toBe("notice-1");
    jest
      .spyOn(storage, "pageMessages")
      .mockRejectedValueOnce(new Error("busy"));
    await recoverActivity(ctx, record);
    expect(record.lastActivityAt).toBeUndefined();
    await recoverActivity(ctx, record);
    expect(record.lastActivityAt).toBe(2);
  });

  it.each([1, 4])(
    "retries an interrupted local scan after backup dated %i and a device rejoin",
    async (saved) => {
      const storage = createIndexedDbE2eeStorage(new IDBFactory());
      const ctx = { storage, profileId: "p" } as EngineContext;
      await storage.writeBatch("p", {
        messages: [
          message(1),
          notice(2, "renamed"),
          notice(5, "safety_code_changed"),
        ],
      });
      const record = {
        g: "g",
        metadata: { kind: "group" },
        history: await storage.historySummary("p", "g", 0),
      } as StoredGroup;
      const pages = jest
        .spyOn(storage, "pageMessages")
        .mockRejectedValueOnce(new Error("busy"))
        .mockRejectedValueOnce(new Error("still busy"));
      await recoverActivity(ctx, record);
      await mergeBackupActivity(ctx, record, saved);
      expect(record.lastActivityAt).toBeUndefined();
      const joined = { ...record, lastActivityAt: 0 };
      delete joined.pendingActivityAt;
      inheritActivity(joined, record);
      expect(joined.lastActivityAt).toBeUndefined();
      await recoverActivity(ctx, joined);
      expect(joined.lastActivityAt).toBe(Math.max(2, saved));
      expect(joined.pendingActivityAt).toBeUndefined();
      await mergeBackupActivity(ctx, joined, 1);
      expect(joined.lastActivityAt).toBe(Math.max(2, saved));
      expect(pages).toHaveBeenCalledTimes(3);
    }
  );

  it("keeps local history recoverable when an older message arrives during a read failure", async () => {
    const storage = createIndexedDbE2eeStorage(new IDBFactory());
    const ctx = { storage, profileId: "p" } as EngineContext;
    await storage.writeBatch("p", {
      messages: [
        message(20),
        notice(25, "renamed"),
        notice(30, "safety_code_changed"),
      ],
    });
    const record = {
      g: "g",
      metadata: { kind: "group" },
      history: await storage.historySummary("p", "g", 0),
    } as StoredGroup;
    jest
      .spyOn(storage, "pageMessages")
      .mockRejectedValueOnce(new Error("busy"));
    await recoverActivity(ctx, record);
    const imported = message(40, {
      imported: { at: 10 } as NonNullable<StoredMessage["imported"]>,
    });
    confirmOutboxActivity(
      record,
      {
        payload: { t: "msg", imp: imported.imported },
      } as StoredOutboxItem,
      40
    );
    expect(record.lastActivityAt).toBeUndefined();
    expect(inboxTime(record, imported)).toBe(20);
    await storage.writeBatch("p", { messages: [imported] });
    record.history = await storage.historySummary("p", "g", 0);
    await recoverActivity(ctx, record);
    expect(record.lastActivityAt).toBe(25);
    expect(record.pendingActivityAt).toBeUndefined();
  });

  it("ignores maintenance, unknown device joins and the time of a history import", () => {
    const maintenance = [
      notice(3, "joined"),
      notice(4, "device_removed"),
      notice(5, "removed"),
      notice(6, "safety_code_changed"),
    ];
    expect(restoredActivity(undefined, maintenance, "p")).toBe(0);
    const imported = message(7, {
      imported: { at: 1 } as NonNullable<StoredMessage["imported"]>,
    });
    expect(
      restoredActivity(undefined, [message(2), ...maintenance, imported], "p")
    ).toBe(2);
    expect(restoredActivity(undefined, [imported], "p")).toBe(1);
    const record = { lastActivityAt: 2 } as StoredGroup;
    expect(inboxTime(record, { ...imported, pending: true })).toBe(2);
    expect(inboxTime(record, message(8, { pending: true }))).toBe(8);
    expect(inboxTime(record, null)).toBe(2);
    expect(inboxTime(record, message(9, { undecryptable: true }))).toBe(2);
    expect(inboxTime(record, message(10, { sigOk: false }))).toBe(2);
    expect(inboxTime(record, message(11, { ts: 9e15 }))).toBe(11);
  });

  it("counts a confirmed change once and ignores a redundant reaction", () => {
    const record = { lastActivityAt: 2 } as StoredGroup;
    const entry = {
      payload: { t: "react" },
      changedTarget: true,
    } as StoredOutboxItem;
    confirmOutboxActivity(record, entry, 10);
    confirmOutboxActivity(record, entry, 10);
    confirmOutboxActivity(record, { ...entry, changedTarget: false }, 13);
    expect(record.lastActivityAt).toBe(10);
    delete entry.changedTarget;
    confirmOutboxActivity(record, entry, 15);
    expect(record.lastActivityAt).toBe(15);
    confirmOutboxActivity(
      record,
      { payload: { t: "poll-vote" } } as StoredOutboxItem,
      16
    );
    expect(record.lastActivityAt).toBe(15);
  });
});

it("does not double unread or history counts when an atomic write is retried", async () => {
  const storage = createIndexedDbE2eeStorage(new IDBFactory());
  const runtime = newRuntime({
    g: "g",
    readSeq: 0,
    history: emptyHistorySummary(),
  } as StoredGroup);
  await storage.writeBatch("p", { groups: [runtime.record] });
  const ctx = {
    storage,
    profileId: "p",
    store: { touch: jest.fn() },
    mls: null,
    stateVersion: 0,
    persistChain: Promise.resolve(),
    disposed: false,
    options: {},
  } as unknown as EngineContext;
  const incoming = message(1, { mentions: ["p"] });
  runtime.messages.set(incoming.id, incoming);
  runtime.dirty.add(incoming.id);
  jest
    .spyOn(storage, "writeBatch")
    .mockRejectedValueOnce(new Error("Storage temporarily unavailable"));
  await expect(
    checkpoint(ctx, { groups: [runtime], skipWasm: true })
  ).rejects.toThrow("Storage temporarily unavailable");
  expect(runtime.record.history).toMatchObject({
    count: 0,
    unread: 0,
    mentions: 0,
  });
  await checkpoint(ctx, { groups: [runtime], skipWasm: true });
  expect((await storage.listGroups("p"))[0]?.history).toMatchObject({
    count: 1,
    unread: 1,
    mentions: 1,
  });
  expect(await storage.listMessages("p", "g")).toHaveLength(1);
});

it("pages equal-sequence notices, pending messages and profiles without gaps or repeats", async () => {
  const storage = createIndexedDbE2eeStorage(new IDBFactory());
  const rows = [
    message(1),
    message(2),
    message(2, { id: "notice-2", kind: "notice" }),
    message(0, { id: "pending", pending: true, ts: 10 }),
  ];
  await storage.writeBatch("p", { messages: rows });
  await storage.writeBatch("q", { messages: [message(99)] });
  const latest = await storage.pageMessages("p", "g", { limit: 2 });
  expect(latest.map((row) => row.id)).toEqual(["m-2", "pending"]);
  const older = await storage.pageMessages("p", "g", {
    before: historyKey(latest[0]!),
    limit: 2,
  });
  expect(older.map((row) => row.id)).toEqual(["m-1", "notice-2"]);
  expect(
    (
      await storage.pageMessages("p", "g", {
        after: historyKey(older.at(-1)!),
        limit: 2,
      })
    ).map((row) => row.id)
  ).toEqual(["m-2", "pending"]);
  expect(await storage.getMessage("q", "g", "m-1")).toBeNull();
});

it("indexes imports and updates deletion/reimport and unread summaries", async () => {
  const storage = createIndexedDbE2eeStorage(new IDBFactory());
  const imp = { w: "wave", d: "drop", p: 0 } as NonNullable<
    StoredMessage["imported"]
  >;
  const first = message(1, { imported: imp, mentions: ["p"] });
  await storage.writeBatch("p", {
    messages: [first, message(2, { senderProfileId: "p" })],
  });
  expect(
    (await storage.findImported("p", "g", imp)).map((row) => row.id)
  ).toEqual([first.id]);
  expect(await storage.historySummary("p", "g", 0)).toMatchObject({
    count: 2,
    unread: 1,
    mentions: 1,
  });
  await storage.writeBatch("p", {
    messages: [{ ...first, deleted: true }, message(3, { imported: imp })],
  });
  expect(
    (await storage.findImported("p", "g", imp)).map((row) => row.id)
  ).toEqual(["m-3"]);
  expect(await storage.historySummary("p", "g", 3)).toMatchObject({
    count: 3,
    unread: 0,
    mentions: 0,
  });
});

it("upgrades a v1 database in place without losing history, device or checkpoint", async () => {
  const factory = new IDBFactory();
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const req = factory.open(E2EE_DB_NAME, 1);
    req.onupgradeneeded = () => {
      const messages = req.result.createObjectStore("messages", {
        keyPath: ["profileId", "g", "id"],
      });
      messages.createIndex("group", ["profileId", "g"]);
      messages.createIndex("profile", "profileId");
      for (let seq = 1; seq <= 2050; seq++)
        messages.put({ ...message(seq), profileId: "p" });
      const groups = req.result.createObjectStore("groups", {
        keyPath: ["profileId", "g"],
      });
      groups.createIndex("profile", "profileId");
      groups.put({ g: "g", profileId: "p", readSeq: 6 });
      const wasm = req.result.createObjectStore("wasm", {
        keyPath: "profileId",
      });
      wasm.put({ profileId: "p", version: 42 });
      req.result
        .createObjectStore("devices", { keyPath: "profileId" })
        .put({ profileId: "p", deviceKey: "device" });
    };
    req.onerror = () => reject(req.error);
    req.onsuccess = () => resolve(req.result);
  });
  db.close();
  const storage = createIndexedDbE2eeStorage(factory);
  expect(await storage.getStateVersion("p")).toBe(42);
  expect(await storage.getDevice("p")).toMatchObject({ deviceKey: "device" });
  expect(await storage.pageMessages("p", "g", { limit: 1 })).toEqual([
    message(2050),
  ]);
  expect(await storage.listMessages("p", "g")).toHaveLength(2050);
  expect((await storage.listGroups("p"))[0]?.history).toMatchObject({
    count: 2050,
    unread: 2044,
    mentions: 0,
    maxSeq: 2050,
  });
}, 30_000);

it("upgrades an indexed v2 checkpoint without rewriting its history", async () => {
  const factory = new IDBFactory();
  const row = message(1);
  const history = {
    ...emptyHistorySummary(),
    count: 1,
    maxSeq: 1,
    last: row,
    tail: row,
  };
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const req = factory.open(E2EE_DB_NAME, 2);
    req.onupgradeneeded = () => {
      const messages = req.result.createObjectStore("messages", {
        keyPath: ["profileId", "g", "id"],
      });
      messages.createIndex("group", ["profileId", "g"]);
      messages.createIndex("profile", "profileId");
      for (const [name, field] of [
        ["history-order", "historyOrder"],
        ["last-message", "lastOrder"],
        ["import-source", "importSource"],
        ["unread-seq", "unreadSeq"],
        ["mention-seq", "mentionSeq"],
      ])
        messages.createIndex(name!, ["profileId", "g", field!]);
      messages.put({
        ...row,
        profileId: "p",
        historyOrder: historyKey(row),
        lastOrder: historyKey(row),
      });
      const groups = req.result.createObjectStore("groups", {
        keyPath: ["profileId", "g"],
      });
      groups.createIndex("profile", "profileId");
      groups.put({ g: "g", profileId: "p", readSeq: 1, history });
      req.result.createObjectStore("wasm", { keyPath: "profileId" }).put({
        profileId: "p",
        version: 37,
      });
    };
    req.onerror = () => reject(req.error);
    req.onsuccess = () => resolve(req.result);
  });
  db.close();
  const storage = createIndexedDbE2eeStorage(factory);
  expect(await storage.getStateVersion("p")).toBe(37);
  expect(await storage.getMessage("p", "g", row.id)).toEqual(row);
  expect((await storage.listGroups("p"))[0]?.history).toEqual(history);
  const current = await new Promise<IDBDatabase>((resolve, reject) => {
    const req = factory.open(E2EE_DB_NAME);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  expect(current.version).toBe(3);
  const indexes = current
    .transaction("messages")
    .objectStore("messages").indexNames;
  expect([...indexes]).toHaveLength(5);
  expect(indexes.contains("group")).toBe(false);
  expect(indexes.contains("profile")).toBe(false);
  current.close();
});

// The 1,500-message IndexedDB fixture and nine page reads need extra time under coverage.
it("retains at most two pages while browsing and preserves offscreen summary counts", async () => {
  const storage = createIndexedDbE2eeStorage(new IDBFactory());
  const rows = Array.from({ length: 1500 }, (_, i) => message(i + 1));
  await storage.writeBatch("p", { messages: rows });
  const runtime = newRuntime({
    g: "g",
    readSeq: 0,
    history: await storage.historySummary("p", "g", 0),
  } as StoredGroup);
  const ctx = {
    storage,
    profileId: "p",
    store: { touch: jest.fn() },
  } as unknown as EngineContext;
  runtime.historyError = true;
  await loadHistoryPage(ctx, runtime);
  expect(runtime.historyError).toBe(false);
  expect(runtime.messages.size).toBe(100);
  for (let i = 0; i < 8; i++) {
    const first = [...runtime.messages.values()].sort(
      (a, b) => a.seq - b.seq
    )[0]!;
    await loadHistoryPage(ctx, runtime, { before: historyKey(first) });
    expect(runtime.messages.size).toBeLessThanOrEqual(200);
  }
  const evicted = await storage.getMessage("p", "g", "m-1500");
  expect(evicted).not.toBeNull();
  const target = message(100, { deleted: true });
  cacheMessage(runtime, message(100));
  runtime.messages.set(target.id, target);
  runtime.dirty.add(target.id);
  updateHistorySummary(ctx, runtime);
  expect(runtime.record.history).toMatchObject({ count: 1500, unread: 1499 });
}, 30_000);

it("keeps the incoming notification cursor behind pending sends and outside the history window", async () => {
  const store = new EngineStore("p", { version: 0 } as DeviceDirectory);
  const runtime = newRuntime({
    g: "g",
    status: "active",
    readSeq: 0,
    members: [],
    leaving: [],
    epochFp: "0".repeat(16),
    metadata: { admins: [], kind: "dm", name: null, created_by: "p" },
    history: emptyHistorySummary(),
  } as unknown as StoredGroup);
  store.groups.set("g", runtime);
  const storage = createIndexedDbE2eeStorage(new IDBFactory());
  const ctx = { profileId: "p", storage } as EngineContext;
  const rows = [
    message(1),
    message(2, { senderProfileId: "p" }),
    message(3, {
      imported: { w: "old", d: "drop", p: 0 } as NonNullable<
        StoredMessage["imported"]
      >,
    }),
    message(4, { kind: "notice" }),
    message(5, { deleted: true }),
    message(0, { pending: true, senderProfileId: "p" }),
  ];
  for (const row of rows) {
    runtime.messages.set(row.id, row);
    runtime.dirty.add(row.id);
  }
  runtime.windowIds = new Set(["m-0"]);
  const visible = store.getConversation("g");
  expect(visible?.lastMessage?.pending).toBe(true);
  expect(visible?.lastIncomingSeq).toBe(1);
  // The checkpoint persists the cursor before old-window eviction drops the
  // incoming record. A later snapshot still has it without loading history.
  updateHistorySummary(ctx, runtime);
  await storage.writeBatch("p", { groups: [runtime.record] });
  runtime.dirty.clear();
  trimHistory(runtime, true);
  expect(runtime.messages.has("m-1")).toBe(false);
  store.touch("g");
  expect(store.getConversation("g")?.lastIncomingSeq).toBe(1);
  expect((await storage.listGroups("p"))[0]?.history?.lastIncomingSeq).toBe(1);
});

it("silently baselines old checkpoints before importing history", () => {
  const runtime = newRuntime({
    g: "g",
    readSeq: 0,
    history: { ...emptyHistorySummary(), maxSeq: 10 },
  } as StoredGroup);
  const imported = message(11, {
    imported: { w: "old", d: "drop", p: 0 } as NonNullable<
      StoredMessage["imported"]
    >,
  });
  runtime.messages.set(imported.id, imported);
  runtime.dirty.add(imported.id);
  updateHistorySummary({ profileId: "p" } as EngineContext, runtime);
  expect(runtime.record.history).toMatchObject({
    maxSeq: 11,
    lastIncomingSeq: 10,
  });
});

it("refreshes dirty snapshots while unchanged messages retain their identity", () => {
  const store = new EngineStore("p", {} as DeviceDirectory);
  const runtime = newRuntime({ g: "g" } as StoredGroup);
  const changing = message(1);
  runtime.messages.set(changing.id, changing);
  runtime.messages.set("m-2", message(2));
  store.groups.set("g", runtime);
  const before = store.getMessages("g");
  changing.text = "edited before checkpoint";
  runtime.dirty.add(changing.id);
  store.touch("g");
  const after = store.getMessages("g");
  expect(after[0]?.text).toBe("edited before checkpoint");
  expect(before[0]?.text).toBe("message 1");
  expect(after[1]).toBe(before[1]);
});

it("retains offscreen dirty edits without inserting them into a selected history window", async () => {
  const storage = createIndexedDbE2eeStorage(new IDBFactory());
  await storage.writeBatch("p", {
    messages: Array.from({ length: 300 }, (_, i) => message(i + 1)),
  });
  const runtime = newRuntime({ g: "g", readSeq: 0 } as StoredGroup);
  const store = new EngineStore("p", {} as DeviceDirectory);
  store.groups.set("g", runtime);
  const ctx = { storage, profileId: "p", store } as unknown as EngineContext;
  await loadHistoryPage(ctx, runtime);
  cacheMessage(runtime, message(1));
  runtime.messages.set("m-1", message(1, { text: "unsaved old edit" }));
  runtime.dirty.add("m-1");
  await loadHistoryPage(ctx, runtime, { before: historyKey(message(201)) });
  expect(store.getMessages("g")).toHaveLength(200);
  expect(store.getMessages("g").some((row) => row.id === "m-1")).toBe(false);
  expect(runtime.messages.get("m-1")?.text).toBe("unsaved old edit");
  runtime.messages.set("m-150", message(150, { text: "unsaved visible edit" }));
  runtime.dirty.add("m-150");
  await historyAround(ctx, runtime, "m-220");
  expect(store.getMessages("g")).toHaveLength(100);
  expect(store.getMessages("g").some((row) => row.id === "m-150")).toBe(false);
  expect(runtime.messages.get("m-150")?.text).toBe("unsaved visible edit");
  await historyAround(ctx, runtime, "m-1");
  expect(store.getMessages("g").find((row) => row.id === "m-1")?.text).toBe(
    "unsaved old edit"
  );
  expect((await storage.getMessage("p", "g", "m-1"))?.text).toBe("message 1");
});

it("keeps a read marker advanced during a failed checkpoint when retrying summary deltas", async () => {
  const storage = createIndexedDbE2eeStorage(new IDBFactory());
  const runtime = newRuntime({
    g: "g",
    readSeq: 0,
    history: { ...emptyHistorySummary(), count: 1, unread: 1 },
  } as StoredGroup);
  await storage.writeBatch("p", {
    groups: [runtime.record],
    messages: [message(1)],
  });
  runtime.messages.set("m-2", message(2, { mentions: ["p"] }));
  runtime.dirty.add("m-2");
  const ctx = {
    storage,
    profileId: "p",
    store: { touch: jest.fn() },
    mls: null,
    stateVersion: 0,
    persistChain: Promise.resolve(),
    disposed: false,
    options: {},
  } as unknown as EngineContext;
  jest.spyOn(storage, "writeBatch").mockImplementationOnce(async () => {
    runtime.record.readSeq = 2;
    throw new Error("Write unavailable");
  });
  await expect(
    checkpoint(ctx, { groups: [runtime], skipWasm: true })
  ).rejects.toThrow("Write unavailable");
  expect(runtime.record.history).toMatchObject({
    count: 1,
    unread: 0,
    mentions: 0,
  });
  await checkpoint(ctx, { groups: [runtime], skipWasm: true });
  expect((await storage.listGroups("p"))[0]?.history).toMatchObject({
    count: 2,
    unread: 0,
    mentions: 0,
  });
});
