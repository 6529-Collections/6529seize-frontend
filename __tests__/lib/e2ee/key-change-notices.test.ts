import type { StoredMessage } from "@/lib/e2ee/records";
import type { PqKeyChange } from "@/lib/e2ee/pq/key-change";
import { recordPqKeyChangeNotices } from "@/lib/e2ee/engine/notices";
import { checkpoint } from "@/lib/e2ee/engine/context";

jest.mock("@/lib/e2ee/engine/context", () => ({
  checkpoint: jest.fn(async () => undefined),
}));

const mockCheckpoint = jest.mocked(checkpoint);

interface FakeRuntime {
  record: {
    g: string;
    status: string;
    metadata: { kind: string };
    members: { deviceKey: string; profileId: string | null }[];
    cursor: number;
    history?: { maxSeq: number };
  };
  messages: Map<string, StoredMessage>;
  dirty: Set<string>;
}

const runtime = (
  g: string,
  overrides: Partial<FakeRuntime["record"]> = {}
): FakeRuntime => ({
  record: {
    g,
    status: "active",
    metadata: { kind: "group" },
    members: [
      { deviceKey: "s1", profileId: "self" },
      { deviceKey: "a1", profileId: "alice" },
    ],
    cursor: 10,
    ...overrides,
  },
  messages: new Map(),
  dirty: new Set(),
});

function engineContext(
  runtimes: FakeRuntime[],
  stored: (g: string, id: string) => StoredMessage | null = () => null
) {
  const touch = jest.fn();
  const getMessage = jest.fn(async (_profile: string, g: string, id: string) =>
    stored(g, id)
  );
  const ctx = {
    profileId: "self",
    store: {
      groups: new Map(runtimes.map((item) => [item.record.g, item])),
      touch,
    },
    storage: { getMessage },
  };
  return {
    ctx: ctx as unknown as Parameters<typeof recordPqKeyChangeNotices>[0],
    touch,
    getMessage,
  };
}

const change: PqKeyChange = {
  profileId: "alice",
  kind: "replaced",
  enrolmentId: `0x${"AB".repeat(32)}`,
  rootKeyHash: `0x${"cd".repeat(32)}`,
  at: Date.UTC(2026, 11, 7, 9, 30),
};
const lineId = `pq-keys-${String(change.at).padStart(16, "0")}-alice-0x${"ab".repeat(32)}`;

describe("recordPqKeyChangeNotices (D258)", () => {
  beforeEach(() => mockCheckpoint.mockClear());

  it("writes one line into each active chat that has the person", async () => {
    const shared = runtime("g1", { cursor: 10, history: { maxSeq: 12 } });
    const dm = runtime("g2", { metadata: { kind: "dm" }, cursor: 4 });
    const left = runtime("g3", { status: "left" });
    const self = runtime("g4", { metadata: { kind: "self" } });
    const other = runtime("g5", {
      members: [{ deviceKey: "s1", profileId: "self" }],
    });
    const { ctx, touch } = engineContext([shared, dm, left, self, other]);

    await recordPqKeyChangeNotices(ctx, change);

    for (const [item, seq] of [
      [shared, 12],
      [dm, 4],
    ] as const) {
      expect(item.messages.get(lineId)).toMatchObject({
        id: lineId,
        g: item.record.g,
        kind: "notice",
        seq,
        ts: change.at,
        serverTs: change.at,
        notice: {
          type: "security_keys_changed",
          actorProfileId: "alice",
          targetProfileIds: ["alice"],
          detail: "replaced",
        },
      });
      expect(item.dirty.has(lineId)).toBe(true);
    }
    for (const item of [left, self, other]) {
      expect(item.messages.size).toBe(0);
    }
    expect(touch.mock.calls.map(([g]) => g)).toEqual(["g1", "g2"]);
    expect(mockCheckpoint).toHaveBeenCalledWith(ctx, {
      groups: [shared, dm],
      skipWasm: true,
    });
  });

  it("adds nothing for a change it already wrote, in memory or on disk", async () => {
    const inMemory = runtime("g1");
    const onDisk = runtime("g2");
    const { ctx } = engineContext([inMemory, onDisk], (g, id) =>
      g === "g2" && id === lineId ? ({ id } as StoredMessage) : null
    );
    await recordPqKeyChangeNotices(ctx, change);
    expect(onDisk.messages.size).toBe(0);
    mockCheckpoint.mockClear();

    await recordPqKeyChangeNotices(ctx, change);
    expect(inMemory.messages.size).toBe(1);
    expect(mockCheckpoint).not.toHaveBeenCalled();
  });

  it("retries all chats after a failed write without showing a partial change", async () => {
    const chats = [runtime("g1"), runtime("g2")];
    const { ctx, touch } = engineContext(chats);
    mockCheckpoint.mockRejectedValueOnce(new Error("quota"));
    await expect(recordPqKeyChangeNotices(ctx, change)).rejects.toThrow(
      "quota"
    );
    expect(touch).not.toHaveBeenCalled();
    for (const chat of chats) {
      expect(chat.messages.size).toBe(0);
      expect(chat.dirty.size).toBe(0);
    }
    await recordPqKeyChangeNotices(ctx, change);
    expect(touch).toHaveBeenCalledTimes(2);
  });

  it("records one line per enrolment even if a retry labels it differently", async () => {
    const chat = runtime("g1");
    const { ctx } = engineContext([chat]);
    await recordPqKeyChangeNotices(ctx, { ...change, kind: "enrolled" });
    await recordPqKeyChangeNotices(ctx, change);
    expect(chat.messages.size).toBe(1);
    await recordPqKeyChangeNotices(ctx, {
      ...change,
      enrolmentId: change.enrolmentId.replace("AB", "CD"),
    });
    expect(
      [...chat.messages.values()].map((message) => message.notice?.detail)
    ).toEqual(["enrolled", "replaced"]);
  });
});
