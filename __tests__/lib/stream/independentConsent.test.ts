/**
 * @jest-environment node
 */
import { isEcdsaSignature as isContractSignature, recoverTypedDataSigner } from "@6529-collections/stream-sdk";
import { encodeAbiParameters, getAddress, hexToBytes, toHex, type Address, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";

import { assertSignedBy } from "@/lib/stream/createErrors";
import { consentTypedData } from "@/lib/stream/independent";
import { signIndependentConsent } from "@/lib/stream/independentConsent";
import {
  CONSENT_FILE_MIME,
  CONSENT_FILE_PARAMS,
  consentsFor,
  gatherConsents,
  independentConsentWhat,
  type ConsentFile,
} from "@/lib/stream/independentConsentRead";
import { buildItem, itemHashOf, mediaListOf } from "@/lib/stream/item";
import { encodeStartFile, findConsentRequests, START_FILE_MIME } from "@/lib/stream/startFile";

const mockClient = { readContract: jest.fn(), simulateContract: jest.fn() };
jest.mock("@/lib/stream/clientSource", () => ({
  getStreamClient: () => mockClient,
  getStreamLogClient: () => mockClient,
  STREAM_CHAIN: { id: 11_155_111 },
}));
const mockLogs = jest.fn();
jest.mock("@/lib/stream/reads", () => ({ scanLogs: () => mockLogs() }));
const mockStoreFile = jest.fn();
jest.mock("@/lib/stream/create", () => ({ storeFile: (...args: unknown[]) => mockStoreFile(...args) }));

// Throwaway test keys (not funded anywhere): the lead and two collaborators.
const lead = privateKeyToAccount(`0x${"0a".repeat(32)}`);
const first = privateKeyToAccount(`0x${"0b".repeat(32)}`);
const second = privateKeyToAccount(`0x${"0c".repeat(32)}`);
const TOKEN = getAddress("0x5555555555555555555555555555555555555555");
const OTHER_TOKEN = getAddress("0x6666666666666666666666666666666666666666");
const RATE = 5_000;
const SECP256K1_ORDER: bigint = 0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141n;

const draft = {
  artist: lead.address,
  collectionId: 0n,
  contentHash: `0x${"a1".repeat(32)}` as Hex,
  primaryFileId: `0x${"a2".repeat(32)}` as Hex,
  recordFileId: `0x${"a3".repeat(32)}` as Hex,
  cc0TextFileId: `0x${"a4".repeat(32)}` as Hex,
  collaborators: [first.address, second.address],
};
const item = buildItem(draft);
const media = mediaListOf(draft);
const itemHash = itemHashOf(item);

async function signConsent(signer: typeof first, rate = RATE, token: Address = TOKEN): Promise<Hex> {
  return signer.signTypedData(consentTypedData(independentConsentWhat(itemHash, rate), token) as never);
}

/** The same signature with v rewritten to 0/1: viem recovers it, the contracts refuse it. */
function withLowV(signature: Hex): Hex {
  const v = Number.parseInt(signature.slice(130), 16);
  return `${signature.slice(0, 130)}${(v - 27).toString(16).padStart(2, "0")}` as Hex;
}

/** The same signature with s above half the curve order (and v flipped): it recovers to the same signer. */
function withHighS(signature: Hex): Hex {
  const s: bigint = BigInt(`0x${signature.slice(66, 130)}`);
  const highS: bigint = SECP256K1_ORDER - s;
  const flippedV: number = Number.parseInt(signature.slice(130), 16) === 27 ? 28 : 27;
  return `${signature.slice(0, 66)}${highS.toString(16).padStart(64, "0")}${flippedV.toString(16)}` as Hex;
}

/** The same signature in ERC-2098 compact form, 64 bytes `r || vs`; the contracts accept it too. */
function compact(signature: Hex): Hex {
  const s: bigint = BigInt(`0x${signature.slice(66, 130)}`);
  const yParity = BigInt(Number.parseInt(signature.slice(130), 16) - 27);
  return `${signature.slice(0, 66)}${((yParity << 255n) | s).toString(16).padStart(64, "0")}` as Hex;
}

function file(collaborator: Address, signature: Hex, overrides: Partial<ConsentFile> = {}): ConsentFile {
  return { token: TOKEN, itemHash, royaltyRate: RATE, collaborator, signature, ...overrides };
}

beforeEach(() => {
  mockClient.readContract.mockReset();
  mockLogs.mockReset();
  mockStoreFile.mockReset();
});

describe("isContractSignature (the SDK's isEcdsaSignature)", () => {
  it("accepts 65 bytes only with v 27/28 and low s, and no other length but 64", async () => {
    const good = await signConsent(first);
    expect(isContractSignature(good)).toBe(true);
    expect(isContractSignature(withLowV(good))).toBe(false);
    expect(isContractSignature(withHighS(good))).toBe(false);
    expect(isContractSignature(good.slice(0, 128) as Hex)).toBe(false);
    expect(isContractSignature(`${good}00` as Hex)).toBe(false);
  });

  it("accepts the 64-byte ERC-2098 form with low s, as SignatureVerifier does", async () => {
    const good = await signConsent(first);
    // The compact form recovers to the same signer as the 65-byte form.
    const typedData = consentTypedData(independentConsentWhat(itemHash, RATE), TOKEN);
    await expect(recoverTypedDataSigner(typedData, compact(good))).resolves.toBe(first.address);
    await expect(recoverTypedDataSigner(typedData, good)).resolves.toBe(first.address);
    expect(isContractSignature(compact(good))).toBe(true);
    // vs with s just above half the order. The top bit is clear, so v is 27. The contracts refuse it.
    const highS: bigint = SECP256K1_ORDER / 2n + 1n;
    expect(isContractSignature(`${good.slice(0, 66)}${highS.toString(16).padStart(64, "0")}` as Hex)).toBe(false);
  });
});

describe("consentsFor", () => {
  it("keeps a 64-byte ERC-2098 consent as stored", async () => {
    const short = compact(await signConsent(first));
    const found = await consentsFor(TOKEN, itemHash, RATE, [file(first.address, short)]);
    expect(found.get(first.address.toLowerCase())).toBe(`${first.address.toLowerCase()}${short.slice(2)}`);
  });

  it("keeps the first valid consent per collaborator; rewritten copies stored before it do not displace it", async () => {
    const good = await signConsent(first);
    const found = await consentsFor(TOKEN, itemHash, RATE, [
      file(first.address, withLowV(good)),
      file(first.address, withHighS(good)),
      file(first.address, good),
    ]);
    expect(found.get(first.address.toLowerCase())).toBe(`${first.address.toLowerCase()}${good.slice(2)}`);
  });

  it("ignores consents for another rate, another contract, or signed by someone else", async () => {
    const found = await consentsFor(TOKEN, itemHash, RATE, [
      file(first.address, await signConsent(first, 9_000), { royaltyRate: 9_000 }),
      file(first.address, await signConsent(first, RATE, OTHER_TOKEN), { token: OTHER_TOKEN }),
      file(first.address, await signConsent(second)),
    ]);
    expect(found.size).toBe(0);
  });
});

describe("gatherConsents", () => {
  it("returns the consents in party order once everyone has signed, else who is missing", async () => {
    const one = await signConsent(first);
    const two = await signConsent(second);
    const partial = await gatherConsents(TOKEN, item, RATE, [file(first.address, one)]);
    expect(partial).toEqual({ consents: [], missing: [second.address] });
    const all = await gatherConsents(TOKEN, item, RATE, [file(second.address, two), file(first.address, one)]);
    expect(all.missing).toEqual([]);
    expect(all.consents).toEqual([`${first.address.toLowerCase()}${one.slice(2)}`, `${second.address.toLowerCase()}${two.slice(2)}`]);
  });
});

describe("signIndependentConsent", () => {
  function chainWithRate(royaltyRate: number) {
    mockLogs.mockResolvedValue([]);
    mockClient.readContract.mockImplementation(({ functionName }: { functionName: string }) =>
      functionName === "itemOf" ? Promise.resolve({ approved: true, used: false, royaltyRate }) : Promise.reject(new Error(functionName))
    );
  }

  function io() {
    return { account: first.address, send: jest.fn(), signTypedData: jest.fn((data: unknown) => first.signTypedData(data as never)) };
  }

  it("refuses when the chain answers another rate than the one shown, before anything is signed", async () => {
    chainWithRate(25_000);
    const wallet = io();
    await expect(signIndependentConsent({ token: TOKEN, item, royaltyRate: RATE, io: wallet })).rejects.toMatchObject({ errorName: "rateChanged" });
    expect(wallet.signTypedData).not.toHaveBeenCalled();
  });

  it("signs exactly the rate shown and keeps the signature when the store fails", async () => {
    chainWithRate(RATE);
    const wallet = io();
    const keep = {};
    mockStoreFile.mockRejectedValueOnce(new Error("rejected")).mockResolvedValueOnce({ sent: true });
    await expect(signIndependentConsent({ token: TOKEN, item, royaltyRate: RATE, io: wallet, keep })).rejects.toThrow("rejected");
    await expect(signIndependentConsent({ token: TOKEN, item, royaltyRate: RATE, io: wallet, keep })).resolves.toBe(true);
    expect(wallet.signTypedData).toHaveBeenCalledTimes(1);
    const stored = mockStoreFile.mock.calls[1]![0] as { bytes: Uint8Array };
    const expected = hexToBytes(encodeAbiParameters(CONSENT_FILE_PARAMS, [TOKEN, itemHash, RATE, first.address, await signConsent(first)]));
    expect(toHex(stored.bytes)).toBe(toHex(expected));
  });
});

describe("findConsentRequests", () => {
  const LEAD_ID = BigInt(lead.address);

  function chain(listings: Record<string, bigint>) {
    const files = [
      { fileId: `0x${"f1".repeat(32)}`, token: TOKEN },
      { fileId: `0x${"f2".repeat(32)}`, token: OTHER_TOKEN },
    ];
    mockLogs.mockResolvedValue(files.map((entry) => ({ args: { mimeType: START_FILE_MIME, length: 4_000n, fileId: entry.fileId } })));
    mockClient.readContract.mockImplementation(({ functionName, args }: { functionName: string; args: readonly unknown[] }) => {
      switch (functionName) {
        case "read": {
          const entry = files.find((candidate) => candidate.fileId === args[0])!;
          return Promise.resolve(toHex(encodeStartFile(entry.token, item, media)));
        }
        case "itemOf":
          return Promise.resolve({ approved: true, used: false, royaltyRate: args[0] === TOKEN ? RATE : 7_500 });
        case "listingOf":
          return Promise.resolve({ status: 1, artistId: listings[(args[0] as string).toLowerCase()] ?? 0n });
        case "artistIdOf":
          return Promise.resolve(0n);
        case "activeAuthorityOf":
          return Promise.resolve(lead.address);
        case "name":
          return Promise.resolve("Studio Hours");
        default:
          return Promise.reject(new Error(`unexpected read ${functionName}`));
      }
    });
  }

  it("carries each contract's approved rate, one request per contract", async () => {
    chain({ [TOKEN.toLowerCase()]: LEAD_ID, [OTHER_TOKEN.toLowerCase()]: LEAD_ID });
    const requests = await findConsentRequests(first.address);
    expect(requests.map((request) => [request.token, request.royaltyRate, request.contractName])).toEqual([
      [TOKEN, RATE, "Studio Hours"],
      [OTHER_TOKEN, 7_500, "Studio Hours"],
    ]);
  });

  it("drops a request from a contract that is not the lead's own", async () => {
    chain({ [TOKEN.toLowerCase()]: LEAD_ID, [OTHER_TOKEN.toLowerCase()]: 42n });
    const requests = await findConsentRequests(first.address);
    expect(requests.map((request) => request.token)).toEqual([TOKEN]);
  });

  it("drops a request once this wallet's consent is stored", async () => {
    chain({ [TOKEN.toLowerCase()]: LEAD_ID });
    const consent = hexToBytes(encodeAbiParameters(CONSENT_FILE_PARAMS, [TOKEN, itemHash, RATE, first.address, await signConsent(first)]));
    const starts = await mockLogs();
    mockLogs.mockResolvedValue([...starts, { args: { mimeType: CONSENT_FILE_MIME, length: 300n, fileId: `0x${"c1".repeat(32)}` } }]);
    const read = mockClient.readContract.getMockImplementation()!;
    mockClient.readContract.mockImplementation((call: { functionName: string; args: readonly unknown[] }) =>
      call.functionName === "read" && call.args[0] === `0x${"c1".repeat(32)}` ? Promise.resolve(toHex(consent)) : read(call)
    );
    await expect(findConsentRequests(first.address)).resolves.toEqual([]);
  });
});

describe("assertSignedBy", () => {
  it("refuses a signature in a form the contracts refuse, before anything is sent", async () => {
    const typedData = consentTypedData(independentConsentWhat(itemHash, RATE), TOKEN);
    const good = await signConsent(first);
    await expect(assertSignedBy({ ...typedData, signature: good } as never, first.address)).resolves.toBeUndefined();
    await expect(assertSignedBy({ ...typedData, signature: withLowV(good) } as never, first.address)).rejects.toMatchObject({ errorName: "badSignature" });
    await expect(assertSignedBy({ ...typedData, signature: good } as never, second.address)).rejects.toMatchObject({ errorName: "wrongSigner" });
  });

  it("accepts a 64-byte ERC-2098 signature from the right signer", async () => {
    const typedData = consentTypedData(independentConsentWhat(itemHash, RATE), TOKEN);
    const short = compact(await signConsent(first));
    await expect(assertSignedBy({ ...typedData, signature: short } as never, first.address)).resolves.toBeUndefined();
    await expect(assertSignedBy({ ...typedData, signature: short } as never, second.address)).rejects.toMatchObject({ errorName: "wrongSigner" });
  });
});
