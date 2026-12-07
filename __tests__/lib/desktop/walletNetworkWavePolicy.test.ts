import { sha256, stringToBytes, type Hex } from "viem";
import { setTestPublicEnv } from "@/__tests__/helpers/testPublicEnv";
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
  stringToBytes(`${JSON.stringify(doc)}\n`);
const cidOf = (bytes: Uint8Array): Hex =>
  `0x01551220${sha256(bytes).slice(2)}`;

const CURRENT = {
  admin_drop_deletion_enabled: false,
  chat: {
    enabled: true,
    links_disabled: false,
    replies: { collapsed: false, open: false },
  },
  kind: "wave",
  name: "Casa NUA",
  v: 1,
};
const CURRENT_BYTES = docBytes(CURRENT);
const CURRENT_CID = cidOf(CURRENT_BYTES);

const signedFor = (metadataCid: Hex, expectedVersion = 1): WavePolicySigned => ({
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
function gateway(
  wave: unknown,
  docs: Record<string, Uint8Array>
): void {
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
      name: "Casa NUA 2",
    });
    gateway(chainWave(), {
      [CURRENT_CID]: CURRENT_BYTES,
      [cidOf(next)]: next,
    });
    await expect(read(signedFor(cidOf(next)))).resolves.toEqual({
      kind: "changes",
      changes: [
        { field: "name", before: "Casa NUA", after: "Casa NUA 2" },
        { field: "adminDropDeletion", before: false, after: true },
        { field: "repliesOpen", before: false, after: true },
        { field: "slowMode", before: null, after: 30_000 },
      ],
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
    ["another admin group", chainWave({ adminGroup: { groupId: ZERO, version: 0 } })],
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
