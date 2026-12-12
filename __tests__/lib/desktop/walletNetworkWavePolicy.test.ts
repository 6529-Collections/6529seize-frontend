import { sha256, stringToBytes, type Hex } from "viem";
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

  it("gets no edit from the website for slow mode turned off on a document without chat", () => {
    const { chat: _chat, ...before } = CURRENT;
    expect(editWaveDocument(before, { slowModeCooldownMs: null })).toBeNull();
  });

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
