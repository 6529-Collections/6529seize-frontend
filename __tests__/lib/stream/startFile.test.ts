/**
 * @jest-environment node
 */
import { encodeAbiParameters, getAddress, hexToBytes, toHex, zeroAddress, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";

import { independentPreflight } from "@/lib/stream/create";
import { consentTypedData } from "@/lib/stream/independent";
import { CONSENT_FILE_MIME, CONSENT_FILE_PARAMS, independentConsentWhat } from "@/lib/stream/independentConsentRead";
import { buildItem, encodeIndependentMint, itemHashOf, mediaListOf } from "@/lib/stream/item";
import { encodeStartFile, findStartableItems, START_FILE_MIME } from "@/lib/stream/startFile";

const mockClient = { readContract: jest.fn(), simulateContract: jest.fn() };
jest.mock("@/lib/stream/clientSource", () => ({
  getStreamClient: () => mockClient,
  getStreamLogClient: () => mockClient,
  STREAM_CHAIN: { id: 11_155_111 },
}));
const mockLogs = jest.fn();
jest.mock("@/lib/stream/reads", () => ({ scanLogs: () => mockLogs() }));
/** The SDK's content-state read, answering as the contract views below do: the image was never minted. */
jest.mock("@6529-collections/stream-sdk", () => ({
  ...jest.requireActual("@6529-collections/stream-sdk"),
  readContentState: () =>
    Promise.resolve({ status: "unused", tokenId: null, sameItem: null, releasedTo: 0n, barred: false, mintable: true }),
}));

const ARTIST = getAddress("0x1e6078F7d688591823f77B0c1104D66aE1A442B5");
const TOKEN = getAddress("0x5555555555555555555555555555555555555555");
const draft = {
  artist: ARTIST,
  collectionId: 0n,
  contentHash: `0x${"a1".repeat(32)}` as Hex,
  primaryFileId: `0x${"a2".repeat(32)}` as Hex,
  recordFileId: `0x${"a3".repeat(32)}` as Hex,
  cc0TextFileId: `0x${"a4".repeat(32)}` as Hex,
};
const item = buildItem(draft);
const media = mediaListOf(draft);

/** Start files in log order; each read answers with its bytes. */
function chain(files: readonly Uint8Array[], simulate: (index: number) => boolean = () => true) {
  const ids = files.map((_bytes, index) => toHex(index + 1, { size: 32 }));
  mockLogs.mockResolvedValue(ids.map((fileId) => ({ args: { mimeType: START_FILE_MIME, length: 4_000n, fileId } })));
  mockClient.readContract.mockImplementation(({ functionName, args }: { functionName: string; args: readonly unknown[] }) => {
    if (functionName === "read") return Promise.resolve(toHex(files[ids.indexOf(args[0] as Hex)]!));
    if (functionName === "itemOf") return Promise.resolve({ approved: true, used: false, royaltyRate: 5_000 });
    return Promise.reject(new Error(`unexpected read ${functionName}`));
  });
  let call = 0;
  mockClient.simulateContract.mockImplementation(() => (simulate(call++) ? Promise.resolve({}) : Promise.reject(new Error("reverted"))));
}

beforeEach(() => {
  mockClient.readContract.mockReset();
  mockClient.simulateContract.mockReset();
  mockLogs.mockReset();
});

describe("findStartableItems", () => {
  it("drops a start file whose media list does not match its item (another picture under the same item)", async () => {
    const otherPicture = [{ ...media[0]!, sha256Hash: `0x${"ee".repeat(32)}` as Hex }];
    chain([encodeStartFile(TOKEN, item, otherPicture)]);
    await expect(findStartableItems()).resolves.toEqual([]);
  });

  it("checks every file before dropping duplicates: a file stored first that would not start does not hide the real one", async () => {
    // The first file names the same item but cannot start (simulation fails); the second can.
    chain([encodeStartFile(TOKEN, item, media), encodeStartFile(TOKEN, item, media)], (index) => index === 1);
    const found = await findStartableItems();
    expect(found).toHaveLength(1);
    expect(found[0]!.itemHash).toBe(itemHashOf(item));
  });
});

describe("findStartableItems: an Independent work with a collaborator", () => {
  const collaborator = privateKeyToAccount(`0x${"0b".repeat(32)}`);
  const withCollaborator = { ...draft, collaborators: [collaborator.address] };
  const collabItem = buildItem(withCollaborator);
  const collabMedia = mediaListOf(withCollaborator);
  const RATE = 5_000;

  async function consentFile(rate = RATE) {
    const signature = await collaborator.signTypedData(
      consentTypedData(independentConsentWhat(itemHashOf(collabItem), rate), TOKEN) as never
    );
    return { bytes: hexToBytes(encodeAbiParameters(CONSENT_FILE_PARAMS, [TOKEN, itemHashOf(collabItem), rate, collaborator.address, signature])), signature };
  }

  function chainWith(files: { mime: string; bytes: Uint8Array }[]) {
    const ids = files.map((_file, index) => toHex(index + 1, { size: 32 }));
    mockLogs.mockResolvedValue(ids.map((fileId, index) => ({ args: { mimeType: files[index]!.mime, length: BigInt(files[index]!.bytes.length), fileId } })));
    mockClient.readContract.mockImplementation(({ functionName, args }: { functionName: string; args: readonly unknown[] }) => {
      if (functionName === "read") return Promise.resolve(toHex(files[ids.indexOf(args[0] as Hex)]!.bytes));
      if (functionName === "itemOf") return Promise.resolve({ approved: true, used: false, royaltyRate: RATE });
      return Promise.reject(new Error(`unexpected read ${functionName}`));
    });
    mockClient.simulateContract.mockResolvedValue({});
  }

  it("is not offered until the collaborator's consent is stored", async () => {
    chainWith([{ mime: START_FILE_MIME, bytes: encodeStartFile(TOKEN, collabItem, collabMedia) }]);
    await expect(findStartableItems()).resolves.toEqual([]);
  });

  it("is not offered with a consent for another rate", async () => {
    const consent = await consentFile(9_000);
    chainWith([
      { mime: START_FILE_MIME, bytes: encodeStartFile(TOKEN, collabItem, collabMedia) },
      { mime: CONSENT_FILE_MIME, bytes: consent.bytes },
    ]);
    await expect(findStartableItems()).resolves.toEqual([]);
  });

  it("is offered with the consent carried in its start request", async () => {
    const consent = await consentFile();
    chainWith([
      { mime: START_FILE_MIME, bytes: encodeStartFile(TOKEN, collabItem, collabMedia) },
      { mime: CONSENT_FILE_MIME, bytes: consent.bytes },
    ]);
    const found = await findStartableItems();
    expect(found).toHaveLength(1);
    expect(found[0]!.request).toBe(
      encodeIndependentMint(collabItem, collabMedia, [`${collaborator.address.toLowerCase()}${consent.signature.slice(2)}` as Hex])
    );
  });
});

describe("independentPreflight: collaborator rules before any paid step", () => {
  const collaborator = getAddress("0x625a35f75aB095D331b189B0DF59C46717fA1EA2");
  const ARTIST_ID = BigInt(ARTIST);

  function context(collaboratorId: bigint) {
    mockClient.readContract.mockImplementation(({ functionName, args }: { functionName: string; args: readonly unknown[] }) => {
      if (functionName === "tokenOfContent") return Promise.resolve(0n);
      if (functionName === "artistIdOf") return Promise.resolve(args[0] === collaborator ? collaboratorId : ARTIST_ID);
      return Promise.reject(new Error(`unexpected read ${functionName}`));
    });
    const collab = { ...draft, collaborators: [collaborator], payees: [
      { artistId: 0n, account: collaborator, share: 30_000 },
      { artistId: ARTIST_ID, account: zeroAddress, share: 70_000 },
    ] };
    return {
      artist: ARTIST,
      token: TOKEN,
      editionsToken: null,
      media: { sha256: draft.contentHash } as never,
      record: {} as never,
      royaltyRate: 5_000,
      editionCap: null,
      collaborators: [{ account: collaborator, share: 30_000 }],
      artistId: ARTIST_ID,
      item: buildItem(collab),
      mediaList: mediaListOf(collab),
    };
  }

  it("passes a collaborator with an account of its own", async () => {
    await expect(independentPreflight(context(BigInt(collaborator)), ARTIST)).resolves.toBeUndefined();
  });

  it("refuses a collaborator who is a wallet of the artist's own account", async () => {
    await expect(independentPreflight(context(ARTIST_ID), ARTIST)).rejects.toMatchObject({ errorName: "invalidSplit" });
  });
});
