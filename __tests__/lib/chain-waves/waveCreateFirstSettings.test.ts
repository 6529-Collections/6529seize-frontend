import { bytesToString, sha256, stringToBytes, type Hex } from "viem";
import { setTestPublicEnv } from "@/__tests__/helpers/testPublicEnv";
import { docBytes } from "@/lib/chain-waves/docs";
import { newWaveDocument } from "@/lib/chain-waves/waveCreateDocument";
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
const NO_GROUP = { groupId: ZERO, version: 0 };
const cidOf = (bytes: Uint8Array): Hex => `0x01551220${sha256(bytes).slice(2)}`;

/** A new wave's document as the Create Wave form writes it. */
const created = newWaveDocument({
  name: "Card talk",
  picture: null,
  description: [{ content: "A place to talk about the cards", media: [] }],
  chatEnabled: true,
  linksDisabled: false,
  adminDropDeletionEnabled: false,
  parentWave: null,
  metadata: null,
  createdAt: 1_765_540_000_000,
});

const signedFor = (metadataCid: Hex): WavePolicySigned => ({
  waveId: WAVE,
  expectedVersion: 1,
  readGroup: NO_GROUP,
  postGroup: NO_GROUP,
  adminGroup: NO_GROUP,
  metadataCid,
});

/** The gateway: the new wave at its head, and documents by CID. */
function gateway(current: Uint8Array, next: Uint8Array): void {
  const docs: Record<string, Uint8Array> = {
    [cidOf(current)]: current,
    [cidOf(next)]: next,
  };
  globalThis.fetch = jest.fn(async (input: RequestInfo | URL) => {
    const url = new URL(String(input));
    if (url.pathname === `/v1/waves/${WAVE}`) {
      return {
        ok: true,
        json: async () => ({
          data: {
            waveId: WAVE,
            status: "open",
            version: 1,
            readGroup: NO_GROUP,
            postGroup: NO_GROUP,
            adminGroup: NO_GROUP,
            metadataCid: cidOf(current),
          },
        }),
      };
    }
    const doc = docs[url.pathname.replace("/v1/docs/", "")];
    return {
      ok: doc !== undefined,
      arrayBuffer: async () => (doc ?? new Uint8Array()).slice().buffer,
    };
  }) as unknown as typeof fetch;
}

/** The browser wallet page's answer to the first settings change. */
async function firstChangeOf(current: Uint8Array) {
  const edited = editWaveDocument(JSON.parse(bytesToString(current)), {
    repliesOpen: true,
    slowModeCooldownMs: 30_000,
  });
  if (edited === null) throw new Error("the edit changed nothing");
  const next = docBytes(edited);
  gateway(current, next);
  return readWavePolicyChange(
    signedFor(cidOf(next)),
    new AbortController().signal
  );
}

describe("a new wave's first settings change on the browser wallet page", () => {
  const realFetch = globalThis.fetch;
  beforeEach(() => {
    setTestPublicEnv({
      NEXT_PUBLIC_CHAIN_GATEWAY_URL: "https://gateway.example",
    });
  });
  afterAll(() => {
    setTestPublicEnv({});
    globalThis.fetch = realFetch;
  });

  it("lists the change to a document the Create Wave form wrote", async () => {
    await expect(firstChangeOf(created.bytes)).resolves.toEqual({
      kind: "changes",
      changes: [
        { field: "repliesOpen", before: null, after: true },
        { field: "slowMode", before: null, after: 30_000 },
      ],
    });
  });

  it("can't describe it for a document with the nulls an earlier writer wrote", async () => {
    const withNulls = stringToBytes(
      `${canonicalJson({
        ...JSON.parse(bytesToString(created.bytes)),
        chat: {
          enabled: true,
          links_disabled: null,
          replies: { collapsed: null, open: null },
          slow_mode_cooldown_ms: null,
        },
      })}\n`
    );
    await expect(firstChangeOf(withNulls)).resolves.toEqual({ kind: "other" });
  });
});
