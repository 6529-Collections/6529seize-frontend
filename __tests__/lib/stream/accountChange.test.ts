/**
 * @jest-environment node
 */
import { getAddress, hashTypedData, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";

import { identityChangeTypedData, readArtistAccount, stagePayoutChange, type ArtistIdentity } from "@/lib/stream/accountChange";

const mockClient = { readContract: jest.fn(), getBlock: jest.fn() };
jest.mock("@/lib/stream/clientSource", () => ({
  getStreamClient: () => mockClient,
  getStreamLogClient: () => mockClient,
  STREAM_CHAIN: { id: 11_155_111 },
}));
jest.mock("@/lib/stream/chainTime", () => ({ chainDeadline: () => Promise.resolve(1_800_003_600n) }));

// Throwaway test keys (not funded anywhere): the account's root and a wallet consolidated with it.
const root = privateKeyToAccount(`0x${"0a".repeat(32)}`);
const consolidated = privateKeyToAccount(`0x${"0b".repeat(32)}`);
const stranger = privateKeyToAccount(`0x${"0c".repeat(32)}`);
const ARTIST_ID = BigInt(root.address);
const NEW_PAYOUT = getAddress("0x8ad6488f23176914FA2B43ccfd4FA99B07d50fa7");

const shown: ArtistIdentity = {
  root: root.address,
  payout: root.address,
  profileId: `0x${"11".repeat(32)}`,
  profileDocHash: `0x${"22".repeat(32)}`,
};

function chain(
  options: { identity?: ArtistIdentity; wallets?: string[]; allowed?: boolean; pendingKind?: number; contestedAt?: number; digestOff?: boolean; consolidated?: string[] } = {}
) {
  mockClient.readContract.mockImplementation(({ functionName, args }: { functionName: string; args: readonly unknown[] }) => {
    switch (functionName) {
      case "artistIdOf":
        return Promise.resolve(args[0] === root.address ? ARTIST_ID : 0n);
      case "artist":
        return Promise.resolve([options.identity ?? shown, 0]);
      case "isWallet":
        return Promise.resolve((options.wallets ?? [root.address, consolidated.address]).includes(args[1] as string));
      case "isPayoutAllowed":
        return Promise.resolve(options.allowed ?? true);
      case "pendingChange":
        return Promise.resolve({ kind: options.pendingKind ?? 0, executableAt: 0, contestedAt: options.contestedAt ?? 0, next: shown });
      case "isConsolidated":
        return Promise.resolve((options.consolidated ?? [consolidated.address]).includes(args[1] as string));
      case "changeNonce":
        return Promise.resolve(3n);
      case "changeDigest": {
        const [artistId, next, nonce, deadline] = args as [bigint, ArtistIdentity, bigint, bigint];
        const digest = hashTypedData(identityChangeTypedData({ artistId, next, nonce, deadline }));
        return Promise.resolve(options.digestOff ? (`0x${"00".repeat(32)}` as Hex) : digest);
      }
      default:
        return Promise.reject(new Error(`unexpected read ${functionName}`));
    }
  });
}

function wallet(signer: typeof root) {
  return {
    account: signer.address,
    send: jest.fn().mockResolvedValue({ logs: [] }),
    signTypedData: jest.fn((data: unknown) => signer.signTypedData(data as never)),
  };
}

beforeEach(() => {
  mockClient.readContract.mockReset();
  mockClient.getBlock.mockReset();
  mockClient.getBlock.mockResolvedValue({ timestamp: 1_800_000_000n });
});

describe("readArtistAccount", () => {
  it("reads the viewer's own account, or the account rooted at another wallet for a consolidated wallet", async () => {
    chain();
    await expect(readArtistAccount(root.address)).resolves.toMatchObject({ artistId: ARTIST_ID, viewerIsWallet: true, pending: null });
    await expect(readArtistAccount(consolidated.address)).resolves.toBeNull();
    await expect(readArtistAccount(consolidated.address, root.address)).resolves.toMatchObject({ artistId: ARTIST_ID, viewerIsWallet: true });
    await expect(readArtistAccount(stranger.address, root.address)).resolves.toMatchObject({ viewerIsWallet: false });
  });
});

describe("stagePayoutChange", () => {
  it("a consolidated wallet signs only the payout address changed, and sends it with its wallet proof", async () => {
    chain();
    const io = wallet(consolidated);
    await expect(stagePayoutChange({ artistId: ARTIST_ID, shown, payout: NEW_PAYOUT, io })).resolves.toBe(true);
    const request = io.send.mock.calls[0]![0] as { functionName: string; args: readonly unknown[] };
    expect(request.functionName).toBe("stageChange");
    expect(request.args[0]).toBe(ARTIST_ID);
    expect(request.args[1]).toEqual({ ...shown, payout: NEW_PAYOUT });
    expect((request.args[3] as string).slice(0, 42)).toBe(consolidated.address.toLowerCase());
  });

  it.each([
    ["a wallet that is not the account's", { wallets: [root.address] }, "wrongAccount"],
    ["a payout address the network does not allow", { allowed: false }, "invalidPayout"],
    ["a change already waiting", { pendingKind: 1 }, "changePending"],
    ["an account that changed since the page showed it", { identity: { ...shown, payout: stranger.address } }, "accountChanged"],
    ["Accounts computing another digest", { digestOff: true }, "digestMismatch"],
  ])("refuses %s before anything is signed", async (_label, options, errorName) => {
    chain(options);
    const io = wallet(consolidated);
    await expect(stagePayoutChange({ artistId: ARTIST_ID, shown, payout: NEW_PAYOUT, io })).rejects.toMatchObject({ errorName });
    expect(io.signTypedData).not.toHaveBeenCalled();
    expect(io.send).not.toHaveBeenCalled();
  });

  it("keeps the signature after a failed send, so Continue does not ask the wallet again", async () => {
    chain();
    const io = wallet(root);
    io.send.mockRejectedValueOnce(Object.assign(new Error("rejected"), { errorName: "rejected" }));
    const keep = {};
    await expect(stagePayoutChange({ artistId: ARTIST_ID, shown, payout: NEW_PAYOUT, io, keep })).rejects.toThrow("rejected");
    await expect(stagePayoutChange({ artistId: ARTIST_ID, shown, payout: NEW_PAYOUT, io, keep })).resolves.toBe(true);
    expect(io.signTypedData).toHaveBeenCalledTimes(1);
  });

  it("does nothing when the payout address is already that one", async () => {
    chain();
    const io = wallet(root);
    await expect(stagePayoutChange({ artistId: ARTIST_ID, shown, payout: root.address, io })).resolves.toBe(false);
    expect(io.signTypedData).not.toHaveBeenCalled();
  });
});

describe("readArtistAccount during a network replacement", () => {
  // While a replacement is pending, isWallet answers false for every wallet, the root included.
  const replacing = { wallets: [] as string[], pendingKind: 2 };

  it("lets the root and a consolidated wallet contest it, checked as cancelChange does", async () => {
    chain(replacing);
    await expect(readArtistAccount(root.address)).resolves.toMatchObject({ viewerIsWallet: false, viewerCanCancel: true, pending: { kind: "replacement" } });
    await expect(readArtistAccount(consolidated.address, root.address)).resolves.toMatchObject({ viewerIsWallet: false, viewerCanCancel: true });
  });

  it("does not let any other wallet contest it", async () => {
    chain(replacing);
    await expect(readArtistAccount(stranger.address, root.address)).resolves.toMatchObject({ viewerCanCancel: false });
  });

  it("reports when it was contested", async () => {
    chain({ ...replacing, contestedAt: 1_800_000_000 });
    await expect(readArtistAccount(root.address)).resolves.toMatchObject({ pending: { kind: "replacement", contestedAt: 1_800_000_000 } });
  });
});
