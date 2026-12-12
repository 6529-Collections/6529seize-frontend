import type { Hex } from "viem";
import { chainGateway, type ChainDraft } from "@/lib/chain-identity/gateway";
import { readGrant } from "@/lib/chain-identity/state";
import {
  dropPendingSessionKey,
  forgetSessionKey,
  keepPendingSessionKey,
  promotePendingSessionKey,
  settlePendingSessionKey,
  usableSessionKey,
  type SessionPlan,
} from "@/lib/chain-identity/session";
import type {
  PendingSessionKey,
  StoredSessionKey,
} from "@/lib/chain-identity/sessionKey";

const mockKeys = new Map<string, StoredSessionKey>();
const mockPending = new Map<string, PendingSessionKey>();
jest.mock("@/lib/chain-identity/sessionKey", () => ({
  ...jest.requireActual("@/lib/chain-identity/sessionKey"),
  sessionKeyStore: {
    read: async (principalId: string) =>
      mockKeys.get(principalId.toLowerCase()) ?? null,
    write: async (record: StoredSessionKey) => {
      mockKeys.set(record.principalId.toLowerCase(), record);
    },
    remove: async (principalId: string) => {
      mockKeys.delete(principalId.toLowerCase());
    },
    readPending: async (principalId: string) =>
      mockPending.get(principalId.toLowerCase()) ?? null,
    writePending: async (record: PendingSessionKey) => {
      mockPending.set(record.principalId.toLowerCase(), record);
    },
    removePending: async (principalId: string) => {
      mockPending.delete(principalId.toLowerCase());
    },
  },
}));
jest.mock("@/lib/chain-identity/gateway", () => ({
  ...jest.requireActual("@/lib/chain-identity/gateway"),
  chainGateway: { getTx: jest.fn() },
}));
jest.mock("@/lib/chain-identity/state", () => ({
  ...jest.requireActual("@/lib/chain-identity/state"),
  readGrant: jest.fn(),
}));

const getTx = chainGateway.getTx as jest.Mock;
const readGrantMock = readGrant as jest.Mock;
const P: Hex = `0x${"0a".repeat(32)}`;
const NOW = Date.UTC(2026, 11, 7, 2, 0);
const GRANT_EXPIRES = NOW + 10 * 60 * 1000;
const HOUR = 60 * 60 * 1000;

const planFor = (keyId: Hex): SessionPlan => ({
  feeBudget: 1n,
  expiresAtMs: NOW + 30 * 24 * HOUR,
  currencyAsset: `0x${"00".repeat(32)}`,
  ops: [],
  pair: {
    keyId,
    publicKeyHex: `0x${"02".repeat(32)}`,
    keyPair: {} as CryptoKeyPair,
  },
});
const grantDraft = (txId: Hex) =>
  ({
    txId,
    typedData: {
      primaryType: "CapabilityGrant",
      message: { header: { expiresAt: String(GRANT_EXPIRES) } },
    },
  }) as unknown as ChainDraft;

const OLD: Hex = `0x${"01".repeat(32)}`;
const NEW: Hex = `0x${"03".repeat(32)}`;
const GRANT: Hex = `0x${"0c".repeat(32)}`;

const keepOld = () =>
  mockKeys.set(P.toLowerCase(), {
    principalId: P,
    keyId: OLD,
    publicKeyHex: `0x${"04".repeat(32)}`,
    keyPair: {} as CryptoKeyPair,
    grantId: `0x${"05".repeat(32)}`,
    expiresAtMs: NOW + 20 * 24 * HOUR,
  });

beforeEach(() => {
  mockKeys.clear();
  mockPending.clear();
  getTx.mockReset();
  readGrantMock.mockReset();
  readGrantMock.mockResolvedValue(null);
});

describe("a session key kept while its grant isn't final", () => {
  it("is kept as pending, signs nothing, and leaves the current key in use", async () => {
    keepOld();
    await keepPendingSessionKey(P, planFor(NEW), grantDraft(GRANT));
    expect(mockPending.get(P.toLowerCase())).toMatchObject({
      keyId: NEW,
      grantTxId: GRANT,
      pendingUntilMs: GRANT_EXPIRES,
    });
    expect((await usableSessionKey(P, NOW))?.keyId).toBe(OLD);
  });

  it("is no key at all when there was none before", async () => {
    await keepPendingSessionKey(P, planFor(NEW), grantDraft(GRANT));
    expect(await usableSessionKey(P, NOW)).toBeNull();
  });

  it("becomes the key once its grant is final, and only that key", async () => {
    keepOld();
    await keepPendingSessionKey(P, planFor(NEW), grantDraft(GRANT));
    await promotePendingSessionKey(P, OLD);
    expect((await usableSessionKey(P, NOW))?.keyId).toBe(OLD);
    await promotePendingSessionKey(P, NEW);
    const key = await usableSessionKey(P, NOW);
    expect(key?.keyId).toBe(NEW);
    expect(key).not.toHaveProperty("grantTxId");
    expect(mockPending.size).toBe(0);
  });

  it("is dropped once a final block refuses its grant, keeping the current key", async () => {
    keepOld();
    await keepPendingSessionKey(P, planFor(NEW), grantDraft(GRANT));
    await dropPendingSessionKey(P, OLD);
    expect(mockPending.size).toBe(1);
    await dropPendingSessionKey(P, NEW);
    expect(mockPending.size).toBe(0);
    expect((await usableSessionKey(P, NOW))?.keyId).toBe(OLD);
  });

  it("goes with the current key when the key is turned off", async () => {
    keepOld();
    await keepPendingSessionKey(P, planFor(NEW), grantDraft(GRANT));
    await forgetSessionKey(P);
    expect(mockKeys.size).toBe(0);
    expect(mockPending.size).toBe(0);
  });
});

describe("checking a pending key when the page loads", () => {
  beforeEach(async () => {
    await keepPendingSessionKey(P, planFor(NEW), grantDraft(GRANT));
  });

  it("makes it the key once its grant is final", async () => {
    getTx.mockResolvedValue({ status: "final", height: 9 });
    expect(await settlePendingSessionKey(P, NOW)).toBeNull();
    expect((await usableSessionKey(P, NOW))?.keyId).toBe(NEW);
    expect(getTx).toHaveBeenCalledWith(GRANT, undefined);
  });

  it("keeps it pending while a block not final holds the grant, or refuses it", async () => {
    getTx.mockResolvedValue({ status: "in_block", final: false, height: 9 });
    expect(await settlePendingSessionKey(P, NOW)).toMatchObject({
      keyId: NEW,
    });
    getTx.mockResolvedValue({ status: "failed", final: false, height: 9 });
    expect(await settlePendingSessionKey(P, NOW)).toMatchObject({
      keyId: NEW,
    });
    expect(await usableSessionKey(P, NOW)).toBeNull();
  });

  it("drops it once a final block refuses the grant", async () => {
    getTx.mockResolvedValue({ status: "failed", final: true, height: 9 });
    expect(await settlePendingSessionKey(P, NOW)).toBeNull();
    expect(mockPending.size).toBe(0);
    expect(await usableSessionKey(P, NOW)).toBeNull();
  });

  it("drops it only well past the grant's time when no node knows the grant", async () => {
    getTx.mockResolvedValue(null);
    expect(await settlePendingSessionKey(P, GRANT_EXPIRES + HOUR / 2)).not.toBe(
      null
    );
    expect(await settlePendingSessionKey(P, GRANT_EXPIRES + 2 * HOUR)).toBe(
      null
    );
    expect(mockPending.size).toBe(0);
  });

  it("makes it the key when no node knows the grant's transaction but the chain holds the grant", async () => {
    getTx.mockResolvedValue(null);
    readGrantMock.mockResolvedValue({
      active: true,
      version: 1,
      expiresAtMs: NOW + 30 * 24 * HOUR,
    });
    expect(
      await settlePendingSessionKey(P, GRANT_EXPIRES + 2 * HOUR)
    ).toBeNull();
    expect((await usableSessionKey(P, NOW))?.keyId).toBe(NEW);
  });

  it("keeps it pending when the grant can't be read", async () => {
    getTx.mockResolvedValue(null);
    readGrantMock.mockRejectedValue(new Error("busy"));
    expect(
      await settlePendingSessionKey(P, GRANT_EXPIRES + 2 * HOUR)
    ).toMatchObject({ keyId: NEW });
  });

  it("keeps it pending when the read fails", async () => {
    getTx.mockRejectedValue(new Error("busy"));
    expect(await settlePendingSessionKey(P, NOW)).toMatchObject({
      keyId: NEW,
    });
  });
});
