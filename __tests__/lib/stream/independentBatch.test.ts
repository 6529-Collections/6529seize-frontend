/**
 * @jest-environment node
 */
import { BaseError, ContractFunctionRevertedError, decodeFunctionData, zeroAddress, type Abi, type Hex } from "viem";

import { contentStoreAbi, englishAuctionAbi, independentEditionAuctionAbi, workFactsAbi } from "@/lib/stream/abis";
import { MULTICALL3 } from "@/lib/stream/batch";
import { toStoredFile } from "@/lib/stream/content";
import * as create from "@/lib/stream/create";
import type { IndependentWorkContext } from "@/lib/stream/create";
import { independentPrompts, linkIndependentArt, sendIndependent, storeIndependentArt } from "@/lib/stream/independentBatch";
import * as consentRead from "@/lib/stream/independentConsentRead";
import * as reads from "@/lib/stream/reads";
import type { StreamTxRequest } from "@/lib/stream/streamTx";
import { confirmationReads, startReceipt } from "./fixtures/startReceipt";

const mockClient = { ...confirmationReads, readContract: jest.fn() };
jest.mock("@/lib/stream/clientSource", () => ({
  getStreamClient: () => mockClient,
  getStreamLogClient: () => mockClient,
  STREAM_CHAIN: { id: 11_155_111 },
}));
jest.mock("@/lib/stream/create", () => ({
  ...jest.requireActual("@/lib/stream/create"),
  mintedFromThisItem: jest.fn(),
}));
jest.mock("@/lib/stream/independentConsentRead", () => ({ gatherConsents: jest.fn() }));
jest.mock("@/lib/stream/reads", () => ({ editionSaleExists: jest.fn() }));

const mockedCreate = jest.mocked(create);
const mockedConsents = jest.mocked(consentRead);
const mockedReads = jest.mocked(reads);

const ARTIST = "0x1e6078F7d688591823f77B0c1104D66aE1A442B5" as const;
const TOKEN = "0xf38A299b6eF9854eCec557636a09266Bc05cE85F" as const;
const EDITIONS = "0x0Dc65C29FEF85046eD0156dfC923De79CC11fB88" as const;
const CC0 = `0x${"cc".repeat(32)}` as Hex;
const FULL_PIECE = 24_575;
const TOTAL_MINTED = 4n;
const ROYALTY = 6_529;

/** What the chain holds for one work in the artist's contract. */
interface Chain {
  readonly pieces: Set<Hex>;
  readonly files: Set<Hex>;
  approved: boolean;
  minted: bigint;
  editionOpen: boolean;
  opened: boolean;
  complete: boolean;
  /** The IPFS addresses linked to the work's art. */
  links: string[];
}

function newChain(): Chain {
  return { pieces: new Set(), files: new Set(), approved: false, minted: 0n, editionOpen: false, opened: false, complete: false, links: [] };
}

function revertOf(functionName: string): Error {
  return new BaseError("reverted", { cause: new ContractFunctionRevertedError({ abi: contentStoreAbi, data: "0x", functionName }) });
}

function serve(chain: Chain) {
  mockClient.readContract.mockImplementation(({ functionName, args }: { functionName: string; args?: readonly unknown[] }) => {
    switch (functionName) {
      case "artistIdOf":
        return Promise.resolve(0n);
      case "cc0TextFileId":
        return Promise.resolve(CC0);
      case "chunkPointer":
        return Promise.resolve(chain.pieces.has(args![0] as Hex) ? ARTIST : zeroAddress);
      case "fileInfo":
        return chain.files.has(args![0] as Hex) ? Promise.resolve({}) : Promise.reject(revertOf("fileInfo"));
      case "totalMinted":
        return Promise.resolve(TOTAL_MINTED + (chain.minted === 0n ? 0n : 1n));
      case "factsOf":
        return Promise.resolve({ opened: chain.opened, onChainComplete: chain.complete });
      case "itemOf":
        return Promise.resolve({ used: chain.minted !== 0n, approved: chain.approved, royaltyRate: ROYALTY });
      case "locators":
        return Promise.resolve(chain.links.map((uri) => ({ kind: 2, uri })));
      default:
        return Promise.reject(new Error(`unexpected read ${functionName}`));
    }
  });
  mockedCreate.mintedFromThisItem.mockImplementation(() => Promise.resolve(chain.minted));
  mockedReads.editionSaleExists.mockImplementation(() => Promise.resolve(chain.editionOpen));
}

type Call = { readonly contract: string; readonly name: string; readonly args: readonly unknown[] };
const ABIS: readonly (readonly [string, Abi])[] = [
  ["store", contentStoreAbi],
  ["auction", englishAuctionAbi],
  ["editions", independentEditionAuctionAbi],
  ["facts", workFactsAbi],
];

/** The calls of a sent transaction, decoded, each with the contract whose ABI knows it. */
function callsOf(request: StreamTxRequest): Call[] {
  const decode = (data: Hex): Call => {
    for (const [contract, abi] of ABIS) {
      try {
        const decoded = decodeFunctionData({ abi, data });
        return { contract, name: decoded.functionName as string, args: (decoded.args ?? []) as readonly unknown[] };
      } catch {
        // another contract's call
      }
    }
    throw new Error("a call of no known contract");
  };
  if (request.address !== MULTICALL3) return [{ contract: "direct", name: request.functionName, args: request.args ?? [] }];
  const [inner] = request.args as [readonly { allowFailure: boolean; callData: Hex }[]];
  expect(inner.every((call) => !call.allowFailure)).toBe(true);
  return inner.map((call) => decode(call.callData));
}

function apply(chain: Chain, context: IndependentWorkContext, call: Call) {
  if (call.name === "writeChunk") {
    const data = call.args[0] as Hex;
    for (const file of [context.media, context.record]) {
      file.chunks.forEach((chunk, index) => {
        if (`0x${Buffer.from(chunk).toString("hex")}` === data) chain.pieces.add(file.chunkHashes[index]!);
      });
    }
  }
  if (call.name === "registerManifest") {
    const [chunkHashes, length, , mimeType, sha256] = call.args as [readonly Hex[], bigint, number, string, Hex];
    // A manifest goes in with its pieces (a start file's are written in the same transaction).
    for (const hash of chunkHashes) chain.pieces.add(hash);
    chain.files.add(create.fileIdOf({ bytes: { length: Number(length) } as Uint8Array, chunkHashes: [...chunkHashes], mimeType, sha256 }));
  }
  if (call.name === "start") chain.minted = TOTAL_MINTED + 1n;
  if (call.name === "open" && call.contract === "editions") chain.editionOpen = true;
  if (call.name === "open" && (call.contract === "facts" || call.contract === "direct")) chain.opened = true;
  if (call.name === "markOnChainComplete") chain.complete = true;
  if (call.name === "addLocator") chain.links.push((call.args[3] as { uri: string }).uri);
}

/** A wallet that sends, and a chain that takes what it is sent. */
function wallet(chain: Chain, context: IndependentWorkContext) {
  const sent: Call[][] = [];
  const io = {
    account: ARTIST,
    signTypedData: jest.fn(),
    send: jest.fn((request: StreamTxRequest) => {
      const calls = callsOf(request);
      sent.push(calls);
      for (const call of calls) apply(chain, context, call);
      return Promise.resolve(startReceipt(context.token, calls.some((call) => call.name === "start") ? [chain.minted] : []));
    }),
  };
  return { io, sent };
}

async function work(artBytes: number, editions = false): Promise<IndependentWorkContext> {
  return {
    artist: ARTIST,
    token: TOKEN,
    editionsToken: editions ? EDITIONS : null,
    // No two pieces of a file alike: the content store keeps a repeated piece once.
    media: await toStoredFile(Uint8Array.from({ length: artBytes }, (_unused, index) => (7 + index) % 251), "image/png"),
    record: await toStoredFile(new Uint8Array([7, 4, 5]), "application/json"),
    royaltyRate: ROYALTY,
    editionCap: editions ? 0 : null,
  };
}

const names = (calls: readonly Call[]) => calls.map((call) => (call.contract === "editions" ? "editionOpen" : call.name));

beforeEach(() => {
  mockClient.readContract.mockReset();
  mockedConsents.gatherConsents.mockReset();
  mockedConsents.gatherConsents.mockResolvedValue({ consents: [], missing: [] });
});

describe("an Independent run with small art", () => {
  it("counts the approval, start and receipt-bound follow-up", async () => {
    const context = await work(700);
    const chain = newChain();
    serve(chain);
    await expect(independentPrompts(context, ARTIST, { start: true })).resolves.toEqual({ signatures: 0, transactions: 3, artTransactions: 0 });
    // The approval is the artist's own transaction; once it is on chain two transactions are left.
    chain.approved = true;
    await expect(independentPrompts(context, ARTIST, { start: true })).resolves.toEqual({ signatures: 0, transactions: 2, artTransactions: 0 });

    const { io, sent } = wallet(chain, context);
    // Nothing is too large to ride with the rest.
    await expect(storeIndependentArt(context, io, { start: true })).resolves.toBe(false);
    await expect(sendIndependent(context, io, { start: true })).resolves.toBe(true);
    expect(sent).toHaveLength(2);
    expect(names(sent[0]!)).toEqual(["writeChunk", "writeChunk", "registerManifest", "registerManifest", "start"]);
    expect(names(sent[1]!)).toEqual(["open", "markOnChainComplete"]);
    // The record and completion name the confirmed token.
    const after = sent[1]!.filter((call) => call.contract === "facts");
    expect(after.map((call) => call.args[1])).toEqual([TOTAL_MINTED + 1n, TOTAL_MINTED + 1n]);
    expect(io.signTypedData).not.toHaveBeenCalled();
    // Run again, nothing is left to send.
    await expect(sendIndependent(context, io, { start: true })).resolves.toBe(false);
  });

  it("uses the actual later ID when a concurrent mint wins the next ID", async () => {
    const context = await work(700, true);
    const chain = { ...newChain(), approved: true };
    serve(chain);
    const { io, sent } = wallet(chain, context);
    io.send.mockImplementationOnce(async (request) => {
      const calls = callsOf(request);
      sent.push(calls);
      for (const call of calls) apply(chain, context, call);
      chain.minted += 1n;
      return startReceipt(TOKEN, [chain.minted]);
    });
    await sendIndependent(context, io, { start: true });
    expect(names(sent[0]!)).not.toContain("open");
    expect(names(sent[1]!)).toEqual(["editionOpen", "open", "markOnChainComplete"]);
    expect(sent[1]!.map((call) => call.args[1])).toEqual(Array(3).fill(TOTAL_MINTED + 2n));
  });

  it("stops on a lagging lookup and resumes with the record without a second start", async () => {
    const context = await work(700);
    const chain = { ...newChain(), approved: true };
    serve(chain);
    const { io, sent } = wallet(chain, context);
    mockedCreate.mintedFromThisItem.mockResolvedValueOnce(0n).mockResolvedValueOnce(0n);
    await expect(sendIndependent(context, io, { start: true })).rejects.toMatchObject({ errorName: "pendingStart" });
    expect(sent).toHaveLength(1);
    expect(names(sent[0]!)).toContain("start");
    await expect(sendIndependent(context, io, { start: true })).resolves.toBe(true);
    expect(sent).toHaveLength(2);
    expect(names(sent[1]!)).toEqual(["open", "markOnChainComplete"]);
  });

  it("opens the edition on the confirmed token in the next transaction", async () => {
    const context = await work(700, true);
    const chain = { ...newChain(), approved: true };
    serve(chain);
    const { io, sent } = wallet(chain, context);
    await expect(sendIndependent(context, io, { start: true })).resolves.toBe(true);
    expect(sent).toHaveLength(2);
    expect(names(sent[0]!)).toEqual([
      "writeChunk",
      "writeChunk",
      "registerManifest",
      "registerManifest",
      "start",
    ]);
    expect(names(sent[1]!)).toEqual([
      "editionOpen",
      "open",
      "markOnChainComplete",
    ]);
    const edition = sent[1]!.find((call) => call.contract === "editions")!;
    expect(edition.args.slice(0, 2)).toEqual([EDITIONS, TOTAL_MINTED + 1n]);
  });
});

describe("an Independent run with large art", () => {
  it("stores the art first, one full piece a transaction, then sends the start and confirmation", async () => {
    // Two full pieces and a third of 8,000 bytes that rides with the rest.
    const context = await work(2 * FULL_PIECE + 8_000);
    const chain = { ...newChain(), approved: true };
    serve(chain);
    await expect(independentPrompts(context, ARTIST, { start: true })).resolves.toEqual({ signatures: 0, transactions: 4, artTransactions: 2 });
    const { io, sent } = wallet(chain, context);
    await expect(storeIndependentArt(context, io, { start: true })).resolves.toBe(true);
    expect(sent.map(names)).toEqual([["writeChunk"], ["writeChunk"]]);
    await expect(sendIndependent(context, io, { start: true })).resolves.toBe(true);
    expect(sent).toHaveLength(4);
    expect(names(sent[2]!).filter((name) => name === "writeChunk")).toHaveLength(2);
    expect(names(sent[2]!)).toContain("start");
  });
});

describe("an Independent run with art on IPFS", () => {
  const URI = "ipfs://bafkreihdwdcefgh4dqkjv67uzcmw7ojee6xedzdetojuzjevtenxquvyku";

  it("registers the art without its bytes, opens the record without the completion mark, and links the art", async () => {
    // Twelve pieces: on chain this art would take eleven transactions of its own.
    const context = { ...(await work(12 * FULL_PIECE)), artUri: URI };
    const chain = { ...newChain(), approved: true };
    serve(chain);
    // Two transactions, counted before the first prompt: the run, then the link.
    await expect(independentPrompts(context, ARTIST, { start: true })).resolves.toEqual({ signatures: 0, transactions: 3, artTransactions: 0 });
    const { io, sent } = wallet(chain, context);
    await expect(storeIndependentArt(context, io, { start: true })).resolves.toBe(false);
    await expect(sendIndependent(context, io, { start: true })).resolves.toBe(true);
    expect(sent).toHaveLength(2);
    expect(names(sent[0]!)).toEqual(["writeChunk", "registerManifest", "registerManifest", "start"]);
    expect(names(sent[1]!)).toEqual(["open"]);

    await expect(independentPrompts(context, ARTIST, { start: true })).resolves.toEqual({ signatures: 0, transactions: 1, artTransactions: 0 });
    await expect(linkIndependentArt(context, io)).resolves.toBe(true);
    expect(sent[2]).toEqual([
      { contract: "direct", name: "addLocator", args: [TOKEN, TOTAL_MINTED + 1n, context.media.fileId, { kind: 2, uri: URI }] },
    ]);
    // Run again: nothing is sent, and nothing is left to count.
    await expect(linkIndependentArt(context, io)).resolves.toBe(false);
    await expect(sendIndependent(context, io, { start: true })).resolves.toBe(false);
    expect(io.send).toHaveBeenCalledTimes(3);
    await expect(independentPrompts(context, ARTIST, { start: true })).resolves.toEqual({ signatures: 0, transactions: 0, artTransactions: 0 });
    expect(chain.complete).toBe(false);
  });

  it("counts no link, and refuses to send one, while the sale has not started", async () => {
    const context = { ...(await work(12 * FULL_PIECE)), artUri: URI };
    const chain = { ...newChain(), approved: true };
    serve(chain);
    await expect(independentPrompts(context, ARTIST, { start: false })).resolves.toEqual({ signatures: 0, transactions: 1, artTransactions: 0 });
    const { io } = wallet(chain, context);
    await expect(linkIndependentArt(context, io)).rejects.toMatchObject({ errorName: "notStarted" });
    expect(io.send).not.toHaveBeenCalled();
  });

  it("sends no link for art stored on chain", async () => {
    const context = await work(700);
    const { io } = wallet(newChain(), context);
    await expect(linkIndependentArt(context, io)).resolves.toBe(false);
    expect(io.send).not.toHaveBeenCalled();
  });
});

describe("an Independent run that stops before the start", () => {
  it("stores the files and a start file, and does not start the sale", async () => {
    const context = await work(700);
    const chain = { ...newChain(), approved: true };
    serve(chain);
    const { io, sent } = wallet(chain, context);
    await expect(sendIndependent(context, io, { start: false })).resolves.toBe(true);
    expect(sent).toHaveLength(1);
    // Three files: the art, the record and the start file anyone can start the sale from.
    expect(names(sent[0]!).filter((name) => name === "registerManifest")).toHaveLength(3);
    expect(names(sent[0]!)).not.toContain("start");
    expect(mockedConsents.gatherConsents).not.toHaveBeenCalled();
  });

  it("counts one more transaction for a start that waits for collaborators", async () => {
    const context = await work(700);
    const chain = { ...newChain(), approved: true };
    serve(chain);
    await expect(independentPrompts(context, ARTIST, { start: true, waitsForCollaborators: true })).resolves.toEqual({
      signatures: 0,
      transactions: 3,
      artTransactions: 0,
    });
  });

  it("sends nothing while a collaborator has not consented", async () => {
    const context = await work(700);
    const chain = { ...newChain(), approved: true };
    serve(chain);
    mockedConsents.gatherConsents.mockResolvedValue({ consents: [], missing: [EDITIONS] });
    const { io } = wallet(chain, context);
    await expect(sendIndependent(context, io, { start: true })).rejects.toMatchObject({ errorName: "waitingForParties" });
    expect(io.send).not.toHaveBeenCalled();
  });
});
