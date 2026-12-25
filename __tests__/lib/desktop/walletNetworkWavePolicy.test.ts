import { sha256, stringToBytes, type Hex } from "viem";
import { sameChatReview } from "@/lib/desktop/wallet-network/adminChat";
import { NETWORK_FEE_ASSET } from "@/lib/desktop/wallet-network/table";
import { setTestPublicEnv } from "@/__tests__/helpers/testPublicEnv";
import { docBytes as writtenBytes } from "@/lib/chain-waves/docs";
import { editWaveDocument } from "@/lib/chain-waves/waveDocument";
import { canonicalJson } from "@/lib/device-signing/canonical-json";
import {
  readWavePolicyChange,
  type WavePolicySigned,
} from "@/lib/desktop/wallet-network/names";

jest.mock("@/config/env", () => {
  const actual = jest.requireActual("@/config/env");
  return {
    ...actual,
    get publicEnv() {
      return {
        ...actual.publicEnv,
        ...(globalThis as { __testPublicEnv?: object }).__testPublicEnv,
      };
    },
  };
});

const ZERO: Hex = `0x${"00".repeat(32)}`;
const WAVE: Hex = `0x${"05".repeat(32)}`;
const ADMIN: Hex = `0x${"41".repeat(32)}`;

/** A wave document as the website writes it: canonical JSON and a newline. */
const docBytes = (doc: object): Uint8Array =>
  stringToBytes(`${canonicalJson(doc)}\n`);
const cidOf = (bytes: Uint8Array): Hex => `0x01551220${sha256(bytes).slice(2)}`;

const CURRENT = {
  admin_drop_deletion_enabled: false,
  chat: {
    enabled: true,
    links_disabled: false,
    replies: { collapsed: false, open: false },
  },
  kind: "wave",
  name: "Garden Wave",
  v: 1,
};
const CURRENT_BYTES = docBytes(CURRENT);
const CURRENT_CID = cidOf(CURRENT_BYTES);

const signedFor = (
  metadataCid: Hex,
  expectedVersion = 1
): WavePolicySigned => ({
  waveId: WAVE,
  expectedVersion,
  readGroup: { groupId: ZERO, version: 0 },
  postGroup: { groupId: ZERO, version: 0 },
  adminGroup: { groupId: ADMIN, version: 0 },
  metadataCid,
});

const chainWave = (over: Record<string, unknown> = {}) => ({
  data: {
    waveId: WAVE,
    status: "open",
    version: 1,
    readGroup: { groupId: ZERO, version: 0 },
    postGroup: { groupId: ZERO, version: 0 },
    adminGroup: { groupId: ADMIN, version: 0 },
    metadataCid: CURRENT_CID,
    ...over,
  },
});

/** The gateway: the wave at its head, and documents by CID. */
function gateway(wave: unknown, docs: Record<string, Uint8Array>): void {
  globalThis.fetch = jest.fn(async (input: RequestInfo | URL) => {
    const url = new URL(String(input));
    if (url.pathname === `/v1/waves/${WAVE}`) {
      return { ok: wave !== null, json: async () => wave ?? {} };
    }
    const doc = docs[url.pathname.replace("/v1/docs/", "")];
    return {
      ok: doc !== undefined,
      arrayBuffer: async () => (doc ?? new Uint8Array()).slice().buffer,
    };
  }) as unknown as typeof fetch;
}

const read = (signed: WavePolicySigned) =>
  readWavePolicyChange(signed, new AbortController().signal);

describe("a wave settings change on the browser wallet page", () => {
  beforeEach(() => {
    setTestPublicEnv({
      NEXT_PUBLIC_CHAIN_GATEWAY_URL: "https://gateway.example",
    });
  });
  afterAll(() => setTestPublicEnv({}));

  it("lists what the new document changes", async () => {
    const next = docBytes({
      ...CURRENT,
      admin_drop_deletion_enabled: true,
      chat: {
        ...CURRENT.chat,
        slow_mode_cooldown_ms: 30_000,
        replies: { collapsed: false, open: true },
      },
      name: "Garden Wave 2",
    });
    gateway(chainWave(), {
      [CURRENT_CID]: CURRENT_BYTES,
      [cidOf(next)]: next,
    });
    await expect(read(signedFor(cidOf(next)))).resolves.toEqual({
      kind: "changes",
      changes: [
        { field: "name", before: "Garden Wave", after: "Garden Wave 2" },
        { field: "adminDropDeletion", before: false, after: true },
        { field: "repliesOpen", before: false, after: true },
        { field: "slowMode", before: null, after: 30_000 },
      ],
    });
  });

  /** The page's answer for a new document given as bytes. */
  const answerFor = async (next: Uint8Array) => {
    gateway(chainWave(), {
      [CURRENT_CID]: CURRENT_BYTES,
      [cidOf(next)]: next,
    });
    return read(signedFor(cidOf(next)));
  };
  const withChat = (chat: Record<string, unknown>) => ({
    ...CURRENT,
    admin_drop_deletion_enabled: true,
    chat: { ...CURRENT.chat, ...chat },
  });

  it.each([
    ["a string slow mode", withChat({ slow_mode_cooldown_ms: "31536000000" })],
    [
      "a slow mode in a list",
      withChat({ slow_mode_cooldown_ms: [31_536_000_000] }),
    ],
    // 2^60 is past a safe integer: the page and 6529.io could read it apart.
    ["a huge slow mode", withChat({ slow_mode_cooldown_ms: 2 ** 60 })],
    ["a zero slow mode", withChat({ slow_mode_cooldown_ms: 0 })],
    // 6529.io takes slow mode from one second.
    ["a slow mode under a second", withChat({ slow_mode_cooldown_ms: 999 })],
    ["a string flag", withChat({ links_disabled: "true" })],
    ["a number flag", { ...CURRENT, admin_drop_deletion_enabled: 1 }],
    ["replies that aren't an object", withChat({ replies: true })],
    ["a chat that is a list", { ...CURRENT, chat: [] }],
    ["a chat that is null", { ...CURRENT, chat: null }],
    ["an empty name", { ...CURRENT, name: " " }],
    ["a name over 250 characters", { ...CURRENT, name: "x".repeat(251) }],
  ])(
    "doesn't describe a document with %s, so nothing is signed",
    async (_name, doc) => {
      await expect(answerFor(docBytes(doc))).resolves.toEqual({
        kind: "other",
      });
    }
  );

  it("doesn't describe a document that isn't canonical", async () => {
    const doc = { ...CURRENT, admin_drop_deletion_enabled: true };
    await expect(
      answerFor(stringToBytes(`${JSON.stringify(doc, null, 1)}\n`))
    ).resolves.toEqual({ kind: "other" });
  });

  it("doesn't describe a document with a byte-order mark", async () => {
    const doc = docBytes({ ...CURRENT, admin_drop_deletion_enabled: true });
    const withBom = new Uint8Array([0xef, 0xbb, 0xbf, ...doc]);
    await expect(answerFor(withBom)).resolves.toEqual({ kind: "other" });
  });

  it.each([
    ["a no-break space", "Garden\u00a0Wave"],
    ["a doubled space", "Garden  Wave"],
    ["a word joiner", "Garden\u2060 Wave"],
    ["a soft hyphen", "Gar\u00adden Wave"],
    // Kept in a shown name, but on their own they show nothing.
    ["a zero-width joiner", "Garden\u200d Wave"],
    ["a presentation selector", "Garden Wave\ufe0f"],
  ])(
    "refuses a rename that would look the same, with %s",
    async (_label, name) => {
      await expect(answerFor(docBytes({ ...CURRENT, name }))).resolves.toEqual({
        kind: "other",
      });
    }
  );

  it("refuses a new name with a bidirectional control", async () => {
    await expect(
      answerFor(docBytes({ ...CURRENT, name: "Garden Wave \u202e2" }))
    ).resolves.toEqual({ kind: "other" });
  });

  it.each([
    ["a zero-width joiner", "Garden Wave 👩\u200d🌾"],
    ["an emoji presentation selector", "Garden Wave ❤\ufe0f"],
  ])(
    "shows a new name with an emoji that uses %s, as 6529.io shows it",
    async (_label, name) => {
      // The name shown is the name signed: the joiner or selector stays.
      await expect(answerFor(docBytes({ ...CURRENT, name }))).resolves.toEqual({
        kind: "changes",
        changes: [{ field: "name", before: "Garden Wave", after: name }],
      });
    }
  );

  it("doesn't describe a document with a __proto__ key", async () => {
    // Canonical, and JSON.parse keeps the key as the document's own.
    const rest = canonicalJson({
      ...CURRENT,
      admin_drop_deletion_enabled: true,
    });
    const source = `{"__proto__":{"links_disabled":true},${rest.slice(1)}\n`;
    await expect(answerFor(stringToBytes(source))).resolves.toEqual({
      kind: "other",
    });
  });

  it("refuses a rename that would look the same, such as a hidden character", async () => {
    await expect(
      answerFor(docBytes({ ...CURRENT, name: "Garden\u200b Wave" }))
    ).resolves.toEqual({ kind: "other" });
  });

  it("shows a long rename in full", async () => {
    const name = `Garden Wave ${"x".repeat(120)}`;
    await expect(answerFor(docBytes({ ...CURRENT, name }))).resolves.toEqual({
      kind: "changes",
      changes: [{ field: "name", before: "Garden Wave", after: name }],
    });
  });

  it("refuses a key that appears with the same meaning on 6529.io", async () => {
    // 6529.io reads an absent slow mode and a null one alike: off.
    await expect(
      answerFor(docBytes(withChat({ slow_mode_cooldown_ms: null })))
    ).resolves.toEqual({ kind: "other" });
  });

  it("shows a reply setting the document didn't hold as not set", async () => {
    const before = {
      ...CURRENT,
      chat: { enabled: true, links_disabled: false },
    };
    const beforeBytes = docBytes(before);
    const next = docBytes({
      ...before,
      chat: { ...before.chat, replies: { open: false } },
    });
    gateway(chainWave({ metadataCid: cidOf(beforeBytes) }), {
      [cidOf(beforeBytes)]: beforeBytes,
      [cidOf(next)]: next,
    });
    await expect(read(signedFor(cidOf(next)))).resolves.toEqual({
      kind: "changes",
      changes: [{ field: "repliesOpen", before: null, after: false }],
    });
  });

  it.each([
    [
      "links",
      { links_disabled: true },
      { field: "linksDisabled", before: false, after: true },
    ],
    [
      "slow mode",
      { slow_mode_cooldown_ms: 5000 },
      { field: "slowMode", before: null, after: 5000 },
    ],
    [
      "reply",
      { replies: { open: true } },
      { field: "repliesOpen", before: null, after: true },
    ],
  ])(
    "shows a %s setting added to a document without chat",
    async (_name, chat, change) => {
      const { chat: _chat, ...before } = CURRENT;
      const beforeBytes = docBytes(before);
      const next = docBytes({ ...before, chat });
      gateway(chainWave({ metadataCid: cidOf(beforeBytes) }), {
        [cidOf(beforeBytes)]: beforeBytes,
        [cidOf(next)]: next,
      });
      await expect(read(signedFor(cidOf(next)))).resolves.toEqual({
        kind: "changes",
        changes: [change],
      });
    }
  );

  it.each([
    [
      { linksDisabled: true },
      { field: "linksDisabled", before: false, after: true },
    ],
    [
      { slowModeCooldownMs: 5000 },
      { field: "slowMode", before: null, after: 5000 },
    ],
    [
      { repliesOpen: true },
      { field: "repliesOpen", before: null, after: true },
    ],
    [
      { repliesCollapsed: true },
      { field: "repliesCollapsed", before: null, after: true },
    ],
  ])(
    "shows the website's own edit %j of a document without chat",
    async (edit, change) => {
      const { chat: _chat, ...before } = CURRENT;
      const beforeBytes = docBytes(before);
      const edited = editWaveDocument(before, edit);
      if (edited === null) throw new Error("the edit changed nothing");
      const next = writtenBytes(edited);
      gateway(chainWave({ metadataCid: cidOf(beforeBytes) }), {
        [cidOf(beforeBytes)]: beforeBytes,
        [cidOf(next)]: next,
      });
      await expect(read(signedFor(cidOf(next)))).resolves.toEqual({
        kind: "changes",
        changes: [change],
      });
    }
  );

  it.each([
    ["a setting and anything else", { enabled: true, links_disabled: true }],
    ["nothing", {}],
    [
      "a reply setting and anything else",
      { replies: { open: true, extra: 1 } },
    ],
    ["a links setting and anything else", { links_disabled: true, other: 1 }],
  ])("refuses a chat added holding %s", async (_name, chat) => {
    const { chat: _chat, ...before } = CURRENT;
    const beforeBytes = docBytes(before);
    const next = docBytes({ ...before, chat });
    gateway(chainWave({ metadataCid: cidOf(beforeBytes) }), {
      [cidOf(beforeBytes)]: beforeBytes,
      [cidOf(next)]: next,
    });
    await expect(read(signedFor(cidOf(next)))).resolves.toEqual({
      kind: "other",
    });
  });

  it("refuses a change to anything else in the document", async () => {
    const next = docBytes({ ...CURRENT, picture: "https://example.com/p.png" });
    gateway(chainWave(), {
      [CURRENT_CID]: CURRENT_BYTES,
      [cidOf(next)]: next,
    });
    await expect(read(signedFor(cidOf(next)))).resolves.toEqual({
      kind: "other",
    });
  });

  it("refuses a document that doesn't hash to its CID", async () => {
    const next = docBytes({ ...CURRENT, admin_drop_deletion_enabled: true });
    gateway(chainWave(), {
      [CURRENT_CID]: CURRENT_BYTES,
      [cidOf(next)]: docBytes({ ...CURRENT, name: "Swapped" }),
    });
    await expect(read(signedFor(cidOf(next)))).resolves.toEqual({
      kind: "unavailable",
    });
  });

  it.each([
    ["a newer version", chainWave({ version: 2 })],
    [
      "another admin group",
      chainWave({ adminGroup: { groupId: ZERO, version: 0 } }),
    ],
    ["a closed wave", chainWave({ status: "closed" })],
  ])("refuses %s than the change signs", async (_name, wave) => {
    const next = docBytes({ ...CURRENT, admin_drop_deletion_enabled: true });
    gateway(wave, { [CURRENT_CID]: CURRENT_BYTES, [cidOf(next)]: next });
    await expect(read(signedFor(cidOf(next)))).resolves.toEqual({
      kind: "stale",
    });
  });

  it("says when the wave can't be read", async () => {
    gateway(null, {});
    await expect(read(signedFor(CURRENT_CID))).resolves.toEqual({
      kind: "unavailable",
    });
  });
});

describe("current admin chat from the Desktop browser request", () => {
  const network: Hex = ("0x" + "52".repeat(32)) as Hex;
  const principal: Hex = ("0x" + "aa".repeat(32)) as Hex;
  const wallet = "0x" + "bb".repeat(20);
  const actor = { wallet, principal, maxFee: 20n };
  const signed = {
    ...signedFor(CURRENT_CID),
    postGroup: { groupId: ADMIN, version: 0 },
  };
  const proof = (actorOverride = actor) =>
    readWavePolicyChange(signed, new AbortController().signal, actorOverride);
  const fixture = (
    predicateMode: string | number = "list_only",
    clauses: readonly unknown[] = []
  ) => {
    const read = {
      at: "head",
      root: WAVE,
      network,
      height: 10,
      headHeight: 10,
      finalizedHeight: 9,
      time: 100,
    };
    const group = {
      groupId: ADMIN,
      version: 3,
      activeFrom: 95,
      visibility: "public",
      definition: {
        version: 3,
        predicateMode,
        defHash: ADMIN,
        clauses,
      },
    };
    return {
      wave: {
        read,
        ...chainWave(),
        data: { ...chainWave().data, controller: ADMIN },
      },
      group: { read: { ...read }, data: group },
      member: {
        read,
        data: {
          groupId: ADMIN,
          version: 3,
          principalId: principal,
          member: true,
          active: true,
        },
      },
      identity: { read, data: { principalId: principal, status: "active" } },
      ops: { read, data: { currencyAsset: NETWORK_FEE_ASSET } },
    };
  };
  let facts = fixture();
  let revoked = false;
  let moving = 0;
  let missing = "";
  const original = globalThis.fetch;
  beforeEach(() => {
    setTestPublicEnv({
      NEXT_PUBLIC_CHAIN_GATEWAY_URL: "https://gateway.example",
      NEXT_PUBLIC_CHAIN_NETWORK_ID: network,
    });
    facts = fixture();
    revoked = false;
    moving = 0;
    missing = "";
    globalThis.fetch = jest.fn(async (input: RequestInfo | URL) => {
      const path = new URL(String(input)).pathname;
      if (path === "/v1/docs/" + CURRENT_CID)
        return {
          ok: true,
          arrayBuffer: async () => CURRENT_BYTES.slice().buffer,
        };
      const map = new Map<string, unknown>([
        ["/v1/ops", facts.ops],
        ["/v1/waves/" + WAVE, facts.wave],
        ["/v1/groups/" + ADMIN, facts.group],
        ["/v1/groups/" + ADMIN + "/members/" + principal, facts.member],
        ["/v1/identities/by-wallet/" + wallet, facts.identity],
      ]);
      if (path === missing) return { ok: false, status: 503 };
      const response = map.get(path);
      if (new URL(String(input)).searchParams.get("at") !== "finalized") {
        if (path === "/v1/groups/" + ADMIN && moving > 0) {
          moving -= 1;
          return {
            ok: true,
            json: async () => ({
              ...facts.group,
              read: {
                ...facts.group.read,
                height: 9,
                headHeight: 9,
                time: 98,
                root: ADMIN,
              },
            }),
          };
        }
        return { ok: map.has(path), json: async () => response };
      }
      const data =
        path.includes("/members/") && revoked
          ? { ...facts.member.data, member: false }
          : (response as { data: unknown } | undefined)?.data;
      return {
        ok: map.has(path),
        json: async () => ({
          read: {
            ...facts.wave.read,
            at: "finalized",
            height: 9,
            root: ADMIN,
            time: 98,
          },
          data,
        }),
      };
    }) as unknown as typeof fetch;
  });
  afterEach(() => {
    globalThis.fetch = original;
    setTestPublicEnv({});
  });
  it.each(["list_only", "LIST_ONLY", 1])(
    "keeps list mode %s restricted to an empty clause list",
    async (mode) => {
      facts = fixture(mode);
      expect((await proof()).kind).toBe("changes");
      facts = fixture(mode, [{ metric: "tdh", min: "1", max: "20" }]);
      expect((await proof()).kind).toBe("stale");
    }
  );
  it.each(["all_clauses", "ALL_CLAUSES", 2])(
    "requires a valid clause for mode %s",
    async (mode) => {
      facts = fixture(mode, [{ metric: "tdh", min: "1", max: "20" }]);
      expect((await proof()).kind).toBe("changes");
      facts = fixture(mode);
      expect((await proof()).kind).toBe("stale");
    }
  );
  it.each([
    ["-0002", "003"],
    [-2, 3],
    ["-2", 3],
    [0, "0"],
    ["-9223372036854775808", "9223372036854775807"],
    [Number.MIN_SAFE_INTEGER, Number.MAX_SAFE_INTEGER],
  ])("accepts exact bounds %p through %p", async (min, max) => {
    facts = fixture(2, [{ metric: "rep", min, max }]);
    expect((await proof()).kind).toBe("changes");
  });
  it.each([
    [Number.MIN_SAFE_INTEGER - 1, 0],
    [0, Number.MAX_SAFE_INTEGER + 1],
    ["-9223372036854775809", 0],
    [0, "9223372036854775808"],
    ["9007199254740993", "9007199254740992"],
    [2, "1"],
    [null, 2],
    [1, 1.5],
    ["", 0],
    [1, "2e3"],
    [" 1", 2],
  ])("refuses invalid bounds %p through %p", async (min, max) => {
    facts = fixture(2, [{ metric: "rep", min, max }]);
    expect((await proof()).kind).toBe("stale");
  });
  it("refuses a pinned read group with matching references", async () => {
    const readGroup = { groupId: ADMIN, version: 3 };
    facts.wave.data.readGroup = readGroup;
    const result = await readWavePolicyChange(
      { ...signed, readGroup },
      new AbortController().signal,
      actor
    );
    expect(result.kind).toBe("stale");
  });
  it.each(["", "1", "2", "other", 0, 3])(
    "refuses unknown mode %s",
    async (mode) => {
      facts = fixture(mode);
      expect((await proof()).kind).toBe("stale");
      facts = fixture(mode, [{ metric: "tdh", min: "1", max: "20" }]);
      expect((await proof()).kind).toBe("stale");
    }
  );
  it("rejects a replaced block or a rollback between checks", async () => {
    const result = await proof();
    const first = result.kind === "changes" && result.changes[0];
    if (!first || first.field !== "postGroup")
      throw new Error("Missing chat review");
    expect(sameChatReview(first, first)).toBe(true);
    const nextHead = { key: "next", height: 11, time: 102 };
    expect(
      sameChatReview(first, { ...first, head: nextHead, finalized: first.head })
    ).toBe(true);
    expect(
      sameChatReview(first, {
        ...first,
        head: nextHead,
        finalized: { ...first.head, key: "replacement" },
      })
    ).toBe(false);
    expect(
      sameChatReview(first, {
        ...first,
        head: { ...first.head, key: "replacement" },
      })
    ).toBe(false);
    expect(
      sameChatReview(first, {
        ...first,
        finalized: { ...first.finalized, height: 8 },
      })
    ).toBe(false);
    expect(
      sameChatReview(first, {
        ...first,
        head: { key: "next", height: 11, time: 102 },
      })
    ).toBe(true);
  });
  it.each([
    "/v1/ops",
    "/v1/groups/" + ADMIN,
    "/v1/identities/by-wallet/" + wallet,
  ])("allows another check after a failed read of %s", async (path) => {
    missing = path;
    expect((await proof()).kind).toBe("unavailable");
    missing = "";
    expect((await proof()).kind).toBe("changes");
  });
  it("rechecks one moving snapshot before showing the change", async () => {
    moving = 1;
    expect((await proof()).kind).toBe("changes");
  });
  it("offers a retry instead of authorizing persistently mixed snapshots", async () => {
    moving = 3;
    expect((await proof()).kind).toBe("unavailable");
    expect(moving).toBe(1);
  });
  it("never retries a revoked membership during block movement", async () => {
    revoked = true;
    moving = 2;
    expect((await proof()).kind).toBe("stale");
    expect(moving).toBe(1);
  });
  it("refuses head-only authority", async () => {
    revoked = true;
    expect((await proof()).kind).not.toBe("changes");
  });
  it("refuses a held identity", async () => {
    facts.identity.data.status = "held";
    expect((await proof()).kind).not.toBe("changes");
  });
  it("accepts a manager with current proof", async () => {
    expect(await proof()).toMatchObject({
      kind: "changes",
      changes: [
        {
          field: "postGroup",
          before: ZERO,
          after: ADMIN,
          groupVersion: 3,
          waveVersion: 1,
        },
      ],
    });
  });
  it("also permits the controller with a restricted admin group", async () => {
    facts.member.data.member = false;
    facts.wave.data.controller = principal;
    expect((await proof()).kind).toBe("changes");
  });
  it.each([
    "different identity",
    "different snapshot",
    "unknown version",
    "open group",
    "not manager",
    "inactive",
    "old definition",
    "wrong fee asset",
    "future group",
    "pinned read",
    "pinned admin",
    "pinned post",
    "no fee",
  ])("refuses %s", async (why) => {
    if (why === "different identity") facts.identity.data.principalId = ADMIN;
    if (why === "different snapshot") facts.group.read.root = ADMIN;
    if (why === "unknown version") facts.member.data.version = 4;
    if (why === "open group")
      facts.group.data.definition.predicateMode = "all_clauses";
    if (why === "not manager") facts.member.data.member = false;
    if (why === "inactive") facts.member.data.active = false;
    if (why === "old definition") facts.group.data.definition.version = 2;
    if (why === "wrong fee asset") facts.ops.data.currencyAsset = ADMIN;
    if (why === "future group") facts.group.data.activeFrom = 101;
    if (why === "pinned read") facts.wave.data.readGroup.version = 2;
    if (why === "pinned admin") facts.wave.data.adminGroup.version = 2;
    if (why === "pinned post") facts.wave.data.postGroup.version = 2;
    const maxFee = why === "no fee" ? 0n : actor.maxFee;
    expect((await proof({ ...actor, maxFee })).kind).not.toBe("changes");
  });
});
