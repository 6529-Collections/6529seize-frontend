/**
 * @jest-environment node
 */
import { decodeAbiParameters, encodeAbiParameters, getAddress, hashTypedData, toHex, zeroAddress, type Address, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";

import { getStreamInstance } from "@/lib/stream/instances";
import {
  findMyReleases,
  findSignedReleases,
  releaseAuthorizationTypedData,
  signReleaseAuthorization,
  vaultAddressOf,
  type ReleaseAuthorization,
} from "@/lib/stream/release";

const mockClient = { readContract: jest.fn(), simulateContract: jest.fn(), getBlock: jest.fn() };
jest.mock("@/lib/stream/client", () => ({
  getStreamClient: () => mockClient,
  getStreamLogClient: () => mockClient,
  STREAM_CHAIN: { id: 11_155_111 },
}));
const mockLogs = jest.fn();
jest.mock("@/lib/stream/reads", () => ({ scanLogs: () => mockLogs() }));
const mockStoreFile = jest.fn();
jest.mock("@/lib/stream/chainTime", () => ({ chainDeadline: () => Promise.resolve(1_800_604_800n) }));
jest.mock("@/lib/stream/create", () => ({ storeFile: (...args: unknown[]) => mockStoreFile(...args) }));

// Throwaway test keys (not funded anywhere): the artist (paid by account) and a collaborator (paid at its address).
const artist = privateKeyToAccount(`0x${"0a".repeat(32)}`);
const collaborator = privateKeyToAccount(`0x${"0b".repeat(32)}`);
const stranger = privateKeyToAccount(`0x${"0c".repeat(32)}`);
const ARTIST_ID = BigInt(artist.address);
const NOW = 1_800_000_000n;
const RELEASE_MIME = "application/vnd.6529.stream-release";

const payees = [
  { artistId: 0n, account: collaborator.address, share: 30_000 },
  { artistId: ARTIST_ID, account: zeroAddress, share: 70_000 },
] as const;

const PAYEES_PARAM = {
  type: "tuple[]",
  components: [
    { name: "artistId", type: "uint256" },
    { name: "account", type: "address" },
    { name: "share", type: "uint32" },
  ],
} as const;
const AUTHORIZATION_PARAM = {
  type: "tuple",
  components: ["wallet", "asset", "payee", "account", "recipient", "amount", "nonce", "deadline"].map((name) => ({
    name,
    type: ["wallet", "asset", "account", "recipient"].includes(name) ? "address" : "uint256",
  })),
} as const;

function vault(list: readonly (typeof payees)[number][] = payees): Address {
  const instance = getStreamInstance();
  return vaultAddressOf(instance.addresses.splitLedger, instance.naming.vaultInitCodeHash!, list);
}

async function signed(overrides: Partial<ReleaseAuthorization> = {}, signer = artist, list: readonly (typeof payees)[number][] = payees) {
  const authorization: ReleaseAuthorization = {
    wallet: vault(list),
    asset: zeroAddress,
    payee: 1n,
    account: artist.address,
    recipient: artist.address,
    amount: 2n ** 256n - 1n,
    nonce: 7n,
    deadline: NOW + 3_600n,
    ...overrides,
  };
  const signature = await signer.signTypedData(releaseAuthorizationTypedData(authorization) as never);
  return { authorization, signature, list };
}

function file(release: Awaited<ReturnType<typeof signed>>, signature: Hex = release.signature): Hex {
  return encodeAbiParameters([PAYEES_PARAM, AUTHORIZATION_PARAM, { type: "bytes" }], [release.list, release.authorization as never, signature]);
}

/** v rewritten to 0/1: viem recovers it, the contracts refuse it. */
function lowV(signature: Hex): Hex {
  return `${signature.slice(0, 130)}${(Number.parseInt(signature.slice(130), 16) - 27).toString(16).padStart(2, "0")}` as Hex;
}

/** The same signature in ERC-2098 compact form, 64 bytes `r || vs`; the contracts accept it too. */
function compact(signature: Hex): Hex {
  const s: bigint = BigInt(`0x${signature.slice(66, 130)}`);
  const yParity = BigInt(Number.parseInt(signature.slice(130), 16) - 27);
  return `${signature.slice(0, 66)}${((yParity << 255n) | s).toString(16).padStart(64, "0")}` as Hex;
}

function chain(files: Hex[], options: { payout?: Address; used?: bigint[]; releasable?: bigint } = {}) {
  const ids = files.map((_data, index) => toHex(index + 1, { size: 32 }));
  mockLogs.mockResolvedValue(ids.map((fileId, index) => ({ args: { mimeType: RELEASE_MIME, length: BigInt((files[index]!.length - 2) / 2), fileId } })));
  mockClient.getBlock.mockResolvedValue({ timestamp: NOW });
  mockClient.readContract.mockImplementation(({ functionName, args }: { functionName: string; args: readonly unknown[] }) => {
    switch (functionName) {
      case "read":
        return Promise.resolve(files[ids.indexOf(args[0] as Hex)]);
      case "payoutAddress":
        return Promise.resolve(options.payout ?? artist.address);
      case "nonceUsed":
        return Promise.resolve((options.used ?? []).includes(args[1] as bigint));
      case "releasable":
        return Promise.resolve(options.releasable ?? 44_100n);
      default:
        return Promise.reject(new Error(`unexpected read ${functionName}`));
    }
  });
}

/** The releases the read finds, without the `cut` flag (whether older files were left unread). */
const signedReleases = async (list: Parameters<typeof findSignedReleases>[0]) => (await findSignedReleases(list)).releases;
const myReleases = async (viewer: Address) => (await findMyReleases(viewer)).releases;

beforeEach(() => {
  mockClient.readContract.mockReset();
  mockClient.getBlock.mockReset();
  mockLogs.mockReset();
});

describe("findSignedReleases", () => {
  it("offers a release signed by the wallet the payee is paid to, with what it would pay now", async () => {
    const release = await signed();
    chain([file(release)]);
    const found = await signedReleases(payees);
    expect(found).toHaveLength(1);
    expect(found[0]!.authorization.account).toBe(artist.address);
    expect(found[0]!.releasable).toBe(44_100n);
  });

  it("a fixed-address payee signs its own release", async () => {
    const release = await signed({ payee: 0n, account: collaborator.address, recipient: collaborator.address }, collaborator);
    chain([file(release)]);
    await expect(signedReleases(payees)).resolves.toHaveLength(1);
  });

  it("offers a release signed in the 64-byte ERC-2098 form, as the ledger accepts it", async () => {
    const release = await signed();
    const short = compact(release.signature);
    chain([file(release, short)]);
    const found = await signedReleases(payees);
    expect(found).toHaveLength(1);
    expect(found[0]!.signature).toBe(short);
  });

  it("a rewritten copy stored first does not hide the real release, and duplicates are dropped", async () => {
    const release = await signed();
    chain([file(release, lowV(release.signature)), file(release), file(release)]);
    const found = await signedReleases(payees);
    expect(found).toHaveLength(1);
    expect(found[0]!.signature).toBe(release.signature);
  });

  it.each([
    ["signed by a wallet the share is not paid to", () => signed({ account: stranger.address }, stranger)],
    ["whose signature does not recover to the account it names", () => signed({}, stranger)],
    ["that expired", () => signed({ deadline: NOW })],
    ["for a payee the vault does not have", () => signed({ payee: 5n })],
    ["for a token other than ETH", () => signed({ asset: getAddress("0x1111111111111111111111111111111111111111") })],
  ])("drops a release %s", async (_label, make) => {
    chain([file(await make())]);
    await expect(signedReleases(payees)).resolves.toEqual([]);
  });

  it("drops a release whose vault does not follow from the payees it lists", async () => {
    const release = await signed();
    const otherPayees = [{ artistId: ARTIST_ID, account: zeroAddress, share: 100_000 }] as const;
    // The signature is for this vault, but the file names other payees, and those payees have a different vault.
    chain([encodeAbiParameters([PAYEES_PARAM, AUTHORIZATION_PARAM, { type: "bytes" }], [otherPayees, release.authorization as never, release.signature])]);
    await expect(signedReleases(otherPayees)).resolves.toEqual([]);
  });

  it("drops a release once its nonce is used, or when nothing is left to release", async () => {
    const release = await signed();
    chain([file(release)], { used: [7n] });
    await expect(signedReleases(payees)).resolves.toEqual([]);
    chain([file(release)], { releasable: 0n });
    await expect(signedReleases(payees)).resolves.toEqual([]);
  });

  it("drops a release after the account's payout address moved to another wallet", async () => {
    const release = await signed();
    chain([file(release)], { payout: collaborator.address });
    await expect(signedReleases(payees)).resolves.toEqual([]);
  });
});

describe("findSignedReleases: a release for an exact amount", () => {
  it("shows what the ledger will pay: the signed amount, not the whole share", async () => {
    const release = await signed({ amount: 10_000n });
    chain([file(release)], { releasable: 44_100n });
    const found = await signedReleases(payees);
    expect(found).toHaveLength(1);
    expect(found[0]!.releasable).toBe(10_000n);
  });

  it("drops one for more than is releasable (the ledger would refuse it)", async () => {
    const release = await signed({ amount: 50_000n });
    chain([file(release)], { releasable: 44_100n });
    await expect(signedReleases(payees)).resolves.toEqual([]);
  });
});

describe("findMyReleases", () => {
  it("lists only checked releases this wallet signed, not files that merely name it", async () => {
    const mine = await signed();
    const forged = await signed({ nonce: 8n }, stranger);
    chain([file(mine), file(forged)]);
    const found = await myReleases(artist.address);
    expect(found.map((entry) => entry.authorization.nonce)).toEqual([7n]);
  });
});

describe("signReleaseAuthorization", () => {
  function io(signer = artist) {
    return { account: signer.address, send: jest.fn(), signTypedData: jest.fn((data: unknown) => signer.signTypedData(data as never)) };
  }

  beforeEach(() => {
    mockStoreFile.mockReset();
    chain([]);
    const answer = mockClient.readContract.getMockImplementation()!;
    mockClient.readContract.mockImplementation((call: { functionName: string; args: readonly unknown[] }) =>
      call.functionName === "releaseDigest"
        ? Promise.resolve(hashTypedData(releaseAuthorizationTypedData(call.args[0] as ReleaseAuthorization)))
        : answer(call)
    );
  });

  it("signs everything of the share to the recipient, checked against the ledger's digest, and stores it", async () => {
    mockStoreFile.mockResolvedValue({ sent: true });
    await expect(signReleaseAuthorization({ payees, index: 1, recipient: artist.address, io: io() })).resolves.toBe(true);
    const stored = mockStoreFile.mock.calls[0]![0] as { bytes: Uint8Array };
    const [, authorization] = decodeAbiParameters([PAYEES_PARAM, AUTHORIZATION_PARAM, { type: "bytes" }], toHex(stored.bytes)) as unknown as [
      unknown,
      ReleaseAuthorization,
    ];
    expect(authorization.wallet).toBe(vault());
    expect(authorization.recipient).toBe(artist.address);
    expect(authorization.amount).toBe(2n ** 256n - 1n);
    expect(authorization.payee).toBe(1n);
  });

  it("refuses a wallet the share is not paid to, before signing", async () => {
    const wallet = io(stranger);
    await expect(signReleaseAuthorization({ payees, index: 1, recipient: stranger.address, io: wallet })).rejects.toMatchObject({ errorName: "wrongAccount" });
    expect(wallet.signTypedData).not.toHaveBeenCalled();
  });

  it("keeps the signature after a failed store, and signs again for another recipient", async () => {
    mockStoreFile.mockRejectedValueOnce(new Error("rejected")).mockResolvedValue({ sent: true });
    const wallet = io();
    const keep = {};
    await expect(signReleaseAuthorization({ payees, index: 1, recipient: artist.address, io: wallet, keep })).rejects.toThrow("rejected");
    await signReleaseAuthorization({ payees, index: 1, recipient: artist.address, io: wallet, keep });
    expect(wallet.signTypedData).toHaveBeenCalledTimes(1);
    await signReleaseAuthorization({ payees, index: 1, recipient: collaborator.address, io: wallet, keep });
    expect(wallet.signTypedData).toHaveBeenCalledTimes(2);
  });
});

describe("findSignedReleases: many files", () => {
  it("junk files stored after a genuine release do not hide it, and the list says when older files were left unread", async () => {
    const release = await signed();
    const junk = await signed({ wallet: getAddress("0x2222222222222222222222222222222222222222") });
    // 1,100 junk files are stored after the genuine one. The read goes newest first, so its
    // budget runs out before it reaches the genuine file.
    chain([file(release), ...Array.from({ length: 1_100 }, () => file(junk))]);
    const result = await findSignedReleases(payees);
    expect(result.cut).toBe(true);
    // A genuine release newer than the junk is found.
    chain([...Array.from({ length: 1_100 }, () => file(junk)), file(release)]);
    const newer = await findSignedReleases(payees);
    expect(newer.releases).toHaveLength(1);
    expect(newer.cut).toBe(true);
  });

  it("drops a release signed for an amount of zero (the ledger refuses it)", async () => {
    const release = await signed({ amount: 0n });
    chain([file(release)]);
    await expect(signedReleases(payees)).resolves.toEqual([]);
  });
});
