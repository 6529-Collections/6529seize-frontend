import type { ApiE2eeDevice } from "@/lib/e2ee/api-types";
import {
  deriveNamedCommitNotices,
  NOTICE_LOOKUP_TIMEOUT_MS,
  noticeDeviceInfo,
} from "@/lib/e2ee/engine/notice-devices";
import { noticeDeviceKeys } from "@/lib/e2ee/engine/notices";
import type { GroupMetadata } from "@/lib/e2ee/wasm-types";

const record = (
  deviceKey: string,
  overrides: Partial<Record<keyof ApiE2eeDevice, unknown>> = {}
): ApiE2eeDevice =>
  ({
    device_key: deviceKey,
    profile_id: "bob",
    label: `${deviceKey} label`,
    platform: "web",
    ...overrides,
  }) as ApiE2eeDevice;

/** A directory and a scheduler whose timers fire only when the test says. */
function lookupContext(options: {
  cached?: Record<string, ApiE2eeDevice>;
  fetch?: (deviceKey: string) => Promise<ApiE2eeDevice | null>;
}) {
  const timers = new Map<number, () => void>();
  let nextTimer = 1;
  const getDevice = jest.fn(
    options.fetch ?? (async (key: string) => record(key))
  );
  const ctx = {
    directory: {
      cached: (key: string) => options.cached?.[key] ?? null,
      getDevice,
    },
    scheduler: {
      setTimeout: (callback: () => void, ms: number) => {
        expect(ms).toBe(NOTICE_LOOKUP_TIMEOUT_MS);
        const id = nextTimer++;
        timers.set(id, callback);
        return id;
      },
      clearTimeout: (id: unknown) => {
        timers.delete(id as number);
      },
    },
  };
  const fireTimers = () => {
    for (const [id, callback] of [...timers]) {
      timers.delete(id);
      callback();
    }
  };
  return {
    ctx: ctx as unknown as Parameters<typeof noticeDeviceInfo>[0],
    getDevice,
    timers,
    fireTimers,
  };
}

describe("noticeDeviceInfo (D258)", () => {
  it("uses cached records and looks up the rest once each, in parallel", async () => {
    const pending: (() => void)[] = [];
    const { ctx, getDevice, timers } = lookupContext({
      cached: { a: record("a", { label: "Chrome on Windows" }) },
      fetch: (key) =>
        new Promise((resolve) => {
          pending.push(() => resolve(record(key)));
        }),
    });
    const result = noticeDeviceInfo(ctx, ["a", "b", "c", "b"]);
    await Promise.resolve();
    // Both lookups started before either answered; "b" only once.
    expect(getDevice.mock.calls.map(([key]) => key)).toEqual(["b", "c"]);
    for (const answer of pending) {
      answer();
    }
    expect(await result).toEqual(
      new Map([
        ["a", { label: "Chrome on Windows", platform: "web" }],
        ["b", { label: "b label", platform: "web" }],
        ["c", { label: "c label", platform: "web" }],
      ])
    );
    // Answered lookups clear their deadlines.
    expect(timers.size).toBe(0);
  });

  it("leaves out a device whose lookup fails or finds nothing", async () => {
    const { ctx } = lookupContext({
      fetch: async (key) => {
        if (key === "gone") return null;
        throw new Error("network");
      },
    });
    expect(await noticeDeviceInfo(ctx, ["gone", "broken"])).toEqual(new Map());
  });

  it("names a device as unknown when the directory misses the deadline", async () => {
    const { ctx, fireTimers } = lookupContext({
      fetch: () => new Promise(() => undefined),
    });
    const result = noticeDeviceInfo(ctx, ["slow"]);
    await Promise.resolve();
    fireTimers();
    expect(await result).toEqual(new Map());
  });

  it("keeps a string name cut by visible character, and only a known platform", async () => {
    const smile = String.fromCodePoint(0x1f600);
    const { ctx } = lookupContext({
      cached: {
        a: record("a", { label: 7, platform: null }),
        b: record("b", {
          label: `${"x".repeat(47)}${smile}tail`,
          platform: "constructor",
        }),
        c: record("c", { platform: "desktop" }),
      },
    });
    expect(await noticeDeviceInfo(ctx, ["a", "b", "c"])).toEqual(
      new Map([
        ["a", { label: "", platform: "" }],
        ["b", { label: `${"x".repeat(47)}${smile}`, platform: "" }],
        ["c", { label: "c label", platform: "desktop" }],
      ])
    );
  });
});

describe("noticeDeviceInfo with hostile records", () => {
  it("ignores a record for another device and bounds a marked name", async () => {
    const strike = String.fromCodePoint(0x336);
    const { ctx } = lookupContext({
      fetch: async (key) =>
        key === "asked"
          ? record("someone-else")
          : record(key, { label: `a${strike.repeat(500)}`.repeat(60) }),
    });
    const result = await noticeDeviceInfo(ctx, ["asked", "marked"]);
    expect(result.has("asked")).toBe(false);
    const label = result.get("marked")?.label ?? "";
    expect(label.length).toBeLessThanOrEqual(160);
    expect(label.startsWith(`a${strike.repeat(3)}a`)).toBe(true);
  });
});

describe("noticeDeviceKeys", () => {
  const roster = {
    membersBefore: [
      { deviceKey: "a1", profileId: "alice" },
      { deviceKey: "b1", profileId: "bob" },
      { deviceKey: "b2", profileId: "bob" },
      { deviceKey: "c1", profileId: "carol" },
    ],
    added: [
      { deviceKey: "b3", profileId: "bob" },
      { deviceKey: "d1", profileId: "dave" },
    ],
    removed: [
      { deviceKey: "b2", profileId: "bob" },
      { deviceKey: "c1", profileId: "carol" },
    ],
    creation: false,
  };

  it("names only devices of members who were there and stay", () => {
    // dave joins and carol leaves: their devices get no device notice.
    expect(noticeDeviceKeys(roster)).toEqual(["b3", "b2"]);
  });

  it("names nothing on the creation commit", () => {
    expect(noticeDeviceKeys({ ...roster, creation: true })).toEqual([]);
  });
});

describe("deriveNamedCommitNotices", () => {
  const meta: GroupMetadata = {
    v: 1,
    g: `0x${"aa".repeat(32)}`,
    kind: "group",
    name: "Team",
    admins: ["alice"],
    created_by: "alice",
    history: "from_join",
  };

  it("looks up nothing for a self group, which has no timeline", async () => {
    const { ctx, getDevice } = lookupContext({});
    const self = { ...meta, kind: "self" } as GroupMetadata;
    await deriveNamedCommitNotices(ctx, {
      committerProfileId: "bob",
      membersBefore: [{ deviceKey: "b1", profileId: "bob" }],
      added: [{ deviceKey: "b2", profileId: "bob" }],
      removed: [],
      metadataBefore: self,
      metadataAfter: self,
      leaving: new Set(),
      creation: false,
    });
    expect(getDevice).not.toHaveBeenCalled();
  });

  it("looks up only the named devices and puts their names in the notice", async () => {
    const { ctx, getDevice } = lookupContext({});
    const notices = await deriveNamedCommitNotices(ctx, {
      committerProfileId: "bob",
      membersBefore: [
        { deviceKey: "a1", profileId: "alice" },
        { deviceKey: "b1", profileId: "bob" },
      ],
      added: [
        { deviceKey: "b2", profileId: "bob" },
        { deviceKey: "c1", profileId: "carol" },
      ],
      removed: [],
      metadataBefore: meta,
      metadataAfter: meta,
      leaving: new Set(),
      creation: false,
    });
    expect(getDevice.mock.calls.map(([key]) => key)).toEqual(["b2"]);
    expect(notices).toEqual([
      { type: "joined", actorProfileId: "bob", targetProfileIds: ["carol"] },
      {
        type: "device_added",
        actorProfileId: "bob",
        targetProfileIds: ["bob"],
        devices: [{ label: "b2 label", platform: "web" }],
      },
    ]);
  });
});
