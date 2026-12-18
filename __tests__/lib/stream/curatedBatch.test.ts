/**
 * @jest-environment node
 */
import { BaseError, ContractFunctionRevertedError, decodeFunctionData, encodeFunctionData, sha256, zeroAddress, type Abi, type Hex } from "viem";

import { StreamTxError } from "@/components/stream-sepolia/sendStreamTx";
import { multiPartUpload } from "@/components/waves/create-wave/services/multiPartUpload";
import { contentStoreAbi, packageRegistryAbi, saleStarterAbi, workFactsAbi } from "@/lib/stream/abis";
import { MULTICALL3 } from "@/lib/stream/batch";
import { toStoredFile } from "@/lib/stream/content";
import { curatedPrompts, linkCuratedArt, sendCurated, signCurated, storeCuratedArt } from "@/lib/stream/curatedBatch";
import * as curatedCreate from "@/lib/stream/curatedCreate";
import type { CuratedWorkContext } from "@/lib/stream/curatedCreate";
import { prepareCuratedPackage } from "@/lib/stream/curatedPackage";
import { getStreamInstance } from "@/lib/stream/instances";
import { singleBlockIpfsUri } from "@/lib/stream/ipfs";
import { storeArtOnIpfs } from "@/lib/stream/ipfsArt";
import { itemHashOf, startsFromCalldata } from "@/lib/stream/item";
import type { StreamTxRequest } from "@/lib/stream/streamTx";
import { confirmationReads, startReceipt } from "./fixtures/startReceipt";
import { commonApiPost } from "@/services/api/common-api";

jest.mock("@/components/waves/create-wave/services/multiPartUpload", () => ({ multiPartUpload: jest.fn() }));
jest.mock("@/services/api/common-api", () => ({ commonApiPost: jest.fn(), getStructuredApiErrorStatus: (error: { status: number }) => error.status }));

const mockClient = { ...confirmationReads, readContract: jest.fn(), simulateContract: jest.fn() };
jest.mock("@/lib/stream/clientSource", () => ({
  getStreamClient: () => mockClient,
  getStreamLogClient: () => mockClient,
  STREAM_CHAIN: { id: 11_155_111 },
}));

// The signatures themselves are covered in curatedSigning.test.ts; here they are counted.
jest.mock("@/lib/stream/curatedCreate", () => ({
  ...jest.requireActual("@/lib/stream/curatedCreate"),
  acceptanceSignature: jest.fn(),
  moveSignature: jest.fn(),
  mintedTokenOf: jest.fn(),
}));
jest.mock("@/lib/stream/reads", () => ({ editionSaleExists: jest.fn(() => Promise.resolve(false)) }));

const mocked = jest.mocked(curatedCreate);
const ARTIST = "0x1e6078F7d688591823f77B0c1104D66aE1A442B5" as const;
const CC0 = `0x${"cc".repeat(32)}` as Hex;
const SIGNATURE = `0x${"5a".repeat(65)}` as Hex;
const FULL_PIECE = 24_575;
const TOTAL_MINTED = 41n;

/** What the chain holds: stored pieces, registered files, the package, the acceptance and minted works. */
interface Chain {
  readonly pieces: Set<Hex>;
  readonly files: Set<Hex>;
  registered: boolean;
  accepted: boolean;
  /** Item hash of each minted work, with its token. */
  readonly minted: Map<Hex, bigint>;
  readonly complete: Set<bigint>;
  /** The IPFS addresses linked to each token's art. */
  readonly links: Map<bigint, string[]>;
}

function newChain(): Chain {
  return { pieces: new Set(), files: new Set(), registered: false, accepted: false, minted: new Map(), complete: new Set(), links: new Map() };
}

function serve(chain: Chain) {
  mockClient.readContract.mockImplementation(({ functionName, args }: { functionName: string; args?: readonly unknown[] }) => {
    switch (functionName) {
      case "artistIdOf":
        return Promise.resolve(0n);
      case "cc0TextFileId":
        return Promise.resolve(CC0);
      case "preview":
        return Promise.resolve([{}, {}]);
      case "chunkPointer":
        return Promise.resolve(chain.pieces.has(args![0] as Hex) ? ARTIST : zeroAddress);
      case "fileInfo":
        return chain.files.has(args![0] as Hex) ? Promise.resolve({}) : Promise.reject(revertOf("fileInfo"));
      case "packageOf":
        return Promise.resolve([chain.registered ? 1 : 0, CC0, ARTIST]);
      case "acceptedAs":
        return Promise.resolve(chain.accepted ? 1n : 0n);
      case "totalMinted":
        return Promise.resolve(TOTAL_MINTED + BigInt(chain.minted.size));
      case "attestationOf":
        return Promise.resolve([CC0, "0x"]);
      case "factsOf":
        return Promise.resolve({ opened: true, onChainComplete: chain.complete.has(args![1] as bigint) });
      case "locators":
        return Promise.resolve((chain.links.get(args![1] as bigint) ?? []).map((uri) => ({ kind: 2, uri })));
      default:
        return Promise.reject(new Error(`unexpected read ${functionName}`));
    }
  });
  mocked.mintedTokenOf.mockImplementation((context) => Promise.resolve(chain.minted.get(context.itemHash!) ?? 0n));
}

function revertOf(functionName: string): Error {
  return new BaseError("reverted", { cause: new ContractFunctionRevertedError({ abi: contentStoreAbi, data: "0x", functionName }) });
}

const ABIS: readonly Abi[] = [contentStoreAbi, packageRegistryAbi, saleStarterAbi, workFactsAbi];

/** The calls of a sent transaction, decoded: `[function, args]` each. */
function callsOf(request: StreamTxRequest): { name: string; args: readonly unknown[] }[] {
  const decode = (data: Hex) => {
    for (const abi of ABIS) {
      try {
        const decoded = decodeFunctionData({ abi, data });
        return { name: decoded.functionName as string, args: (decoded.args ?? []) as readonly unknown[] };
      } catch {
        // another contract's call
      }
    }
    throw new Error("a call of no known contract");
  };
  if (request.address !== MULTICALL3) return [{ name: request.functionName, args: request.args ?? [] }];
  const [inner] = request.args as [readonly { allowFailure: boolean; callData: Hex }[]];
  expect(inner.every((call) => !call.allowFailure)).toBe(true);
  return inner.map((call) => decode(call.callData));
}

/** A wallet that signs and sends, and a chain that takes what it is sent. */
function wallet(chain: Chain, runs: readonly CuratedWorkContext[]) {
  const sent: { name: string; args: readonly unknown[] }[][] = [];
  const io = {
    account: ARTIST,
    signTypedData: jest.fn((_data: unknown) => Promise.resolve(SIGNATURE)),
    send: jest.fn((request: StreamTxRequest) => {
      const calls = callsOf(request);
      sent.push(calls);
      const before = chain.minted.size;
      for (const call of calls) apply(chain, runs, call);
      return Promise.resolve(startReceipt(getStreamInstance().addresses.stream, [...chain.minted.values()].slice(before)));
    }),
  };
  return { io, sent };
}

function apply(chain: Chain, runs: readonly CuratedWorkContext[], call: { name: string; args: readonly unknown[] }) {
  const files = runs.flatMap((run) => [run.media, run.record]);
  if (call.name === "writeChunk") {
    const data = call.args[0] as Hex;
    for (const file of files) {
      file.chunks.forEach((chunk, index) => {
        if (`0x${Buffer.from(chunk).toString("hex")}` === data) chain.pieces.add(file.chunkHashes[index]!);
      });
    }
  }
  if (call.name === "registerManifest") {
    const sha = call.args[4] as Hex;
    for (const file of files) if (file.sha256 === sha) chain.files.add(file.fileId);
  }
  if (call.name === "registerPackage") chain.registered = true;
  if (call.name === "acceptPackage") chain.accepted = true;
  if (call.name === "start") {
    // Sales start in the order sent: each mints the next token.
    const next = runs.find((run) => !chain.minted.has(run.itemHash!))!;
    chain.minted.set(next.itemHash!, TOTAL_MINTED + BigInt(chain.minted.size) + 1n);
  }
  if (call.name === "markOnChainComplete") chain.complete.add(call.args[1] as bigint);
  if (call.name === "addLocator") {
    const [, tokenId, , locator] = call.args as [Hex, bigint, Hex, { uri: string }];
    chain.links.set(tokenId, [...(chain.links.get(tokenId) ?? []), locator.uri]);
  }
}

async function work(seed: number, artBytes: number, artUri?: string): Promise<CuratedWorkContext> {
  return {
    artist: ARTIST,
    artUri,
    // No two pieces of a file alike: the content store keeps a repeated piece once.
    media: await toStoredFile(Uint8Array.from({ length: artBytes }, (_unused, index) => (seed + index) % 251), "image/png"),
    record: await toStoredFile(new Uint8Array([seed, 4, 5]), "application/json"),
    collectionId: 2n,
    editionCap: null,
  };
}

/** A run whose item and root are built, as the page's first step leaves it. */
async function prepared(seeds: readonly [number, number, string?][]): Promise<CuratedWorkContext[]> {
  const runs = await Promise.all(seeds.map(([seed, bytes, artUri]) => work(seed, bytes, artUri)));
  serve(newChain());
  await prepareCuratedPackage(runs, ARTIST);
  return runs;
}

beforeEach(() => {
  mockClient.readContract.mockReset();
  mocked.acceptanceSignature.mockReset();
  mocked.moveSignature.mockReset();
  // Each asks the wallet once and returns what the page keeps; a kept one is reused without asking.
  mocked.acceptanceSignature.mockImplementation(async (holder, io) => {
    if (holder.heldAcceptance) return holder.heldAcceptance;
    const signature = await io.signTypedData({ kind: "acceptance" });
    return { acceptance: { account: io.account, profileId: CC0, profileDocHash: CC0, deadline: 99n }, signature };
  });
  let nonce = 0n;
  mocked.moveSignature.mockImplementation(async (context, io, target) => {
    if (context.heldMove) return context.heldMove;
    const signature = await io.signTypedData({ kind: "move" });
    return { move: { packageRoot: target.packageRoot, itemHash: target.itemHash, nonce: nonce++, deadline: 99n }, signature };
  });
});

describe("a curated run with small art", () => {
  it("asks for two signatures, then confirms the minted ID before marking completion", async () => {
    const runs = await prepared([[1, 900]]);
    const chain = newChain();
    serve(chain);
    const { io, sent } = wallet(chain, runs);

    await expect(curatedPrompts(runs, ARTIST, {})).resolves.toEqual({ signatures: 2, transactions: 2, artTransactions: 0 });
    await expect(storeCuratedArt(runs, io, { start: true })).resolves.toBe(false);
    await expect(signCurated(runs, io, { start: true })).resolves.toBe(true);
    expect(io.signTypedData).toHaveBeenCalledTimes(2);
    expect(io.send).not.toHaveBeenCalled();

    await expect(sendCurated(runs, io, { start: true })).resolves.toBe(true);
    // The signatures made before are the ones sent: the wallet is not asked again.
    expect(io.signTypedData).toHaveBeenCalledTimes(2);
    expect(sent).toHaveLength(2);
    expect(sent[0]!.map((call) => call.name)).toEqual([
      "writeChunk",
      "writeChunk",
      "registerManifest",
      "registerManifest",
      "registerPackage",
      "acceptPackage",
      "start",
    ]);
    expect(sent[1]!.map((call) => call.name)).toEqual(["markOnChainComplete"]);
    const instance = getStreamInstance();
    expect(sent[1]!.at(-1)!.args).toEqual([instance.addresses.stream, TOTAL_MINTED + 1n]);
    expect(sent[0]!.at(-1)!.args.slice(0, 2)).toEqual([instance.addresses.englishAuction, instance.addresses.stream]);
    expect(runs[0]!.tokenId).toBe(TOTAL_MINTED + 1n);

    // Run again: the chain has it all, so nothing is asked and nothing is sent.
    await expect(signCurated(runs, io, { start: true })).resolves.toBe(false);
    await expect(sendCurated(runs, io, { start: true })).resolves.toBe(false);
    expect(io.send).toHaveBeenCalledTimes(2);
    await expect(curatedPrompts(runs, ARTIST, {})).resolves.toEqual({ signatures: 0, transactions: 0, artTransactions: 0 });
  });

  it("counts one more transaction when the shared collection does not exist yet", async () => {
    const runs = await prepared([[1, 900]]);
    serve(newChain());
    const fresh = [{ ...runs[0]!, collectionId: null }];
    await expect(curatedPrompts(fresh, ARTIST, {})).resolves.toEqual({ signatures: 2, transactions: 3, artTransactions: 0 });
  });
});

describe("a curated run with large art", () => {
  // The first tester's file: 82,160 bytes, four pieces. It took 15 wallet prompts before.
  const ART_BYTES = 3 * FULL_PIECE + 8_435;

  it("stores the art in three transactions, then two signatures and two transactions", async () => {
    const runs = await prepared([[2, ART_BYTES]]);
    const chain = newChain();
    serve(chain);
    const { io, sent } = wallet(chain, runs);

    // Six wallet prompts in all, where the page asked fifteen times before.
    await expect(curatedPrompts(runs, ARTIST, {})).resolves.toEqual({ signatures: 2, transactions: 5, artTransactions: 3 });
    await expect(storeCuratedArt(runs, io, { start: true })).resolves.toBe(true);
    expect(sent.map((calls) => calls.map((call) => call.name))).toEqual([["writeChunk"], ["writeChunk"], ["writeChunk"]]);
    // Art is stored before anything is signed.
    expect(io.signTypedData).not.toHaveBeenCalled();
    // The transactions of pieces are too large for the relay to simulate; they carry nothing a contract could refuse.
    expect(io.send.mock.calls[0]![0]).toMatchObject({ simulate: false });

    await signCurated(runs, io, { start: true });
    await expect(sendCurated(runs, io, { start: true })).resolves.toBe(true);
    expect(io.signTypedData).toHaveBeenCalledTimes(2);
    expect(sent).toHaveLength(5);
    expect(sent[4]![0]!.name).toBe("markOnChainComplete");
    expect(sent[3]!.map((call) => call.name)).toEqual([
      "writeChunk",
      "writeChunk",
      "registerManifest",
      "registerManifest",
      "registerPackage",
      "acceptPackage",
      "start",
    ]);
    expect(io.send.mock.calls[3]![0]).not.toHaveProperty("simulate");
  });

  it("resumes with only the piece the chain does not hold", async () => {
    // The tester's work as it stands: registered, accepted and minted, one piece of art never stored.
    const runs = await prepared([[3, ART_BYTES]]);
    const chain = newChain();
    const { media, record } = runs[0]!;
    media.chunkHashes.forEach((hash, index) => index !== 2 && chain.pieces.add(hash));
    chain.pieces.add(record.chunkHashes[0]!);
    chain.files.add(media.fileId).add(record.fileId);
    chain.registered = true;
    chain.accepted = true;
    chain.minted.set(runs[0]!.itemHash!, 7n);
    serve(chain);
    const { io, sent } = wallet(chain, runs);

    // The missing piece is a full one, so it goes alone; then the mark that needed it.
    await expect(curatedPrompts(runs, ARTIST, {})).resolves.toEqual({ signatures: 0, transactions: 2, artTransactions: 1 });
    await expect(sendCurated(runs, io, { start: true })).resolves.toBe(true);
    expect(io.signTypedData).not.toHaveBeenCalled();
    expect(sent.map((calls) => calls.map((call) => call.name))).toEqual([["writeChunk"], ["markOnChainComplete"]]);
    expect(sent[1]![0]!.args[1]).toBe(7n);
  });
});

describe("a curated run that stops before the start", () => {
  it("sends the files, the package and the acceptance with one signature", async () => {
    const runs = await prepared([[4, 900]]);
    const chain = newChain();
    serve(chain);
    const { io, sent } = wallet(chain, runs);
    await expect(curatedPrompts(runs, ARTIST, { waitsForCollaborators: true })).resolves.toEqual({
      signatures: 2,
      transactions: 3,
      artTransactions: 0,
    });
    await expect(sendCurated(runs, io, { start: false })).resolves.toBe(true);
    expect(io.signTypedData).toHaveBeenCalledTimes(1);
    expect(sent[0]!.map((call) => call.name).slice(-2)).toEqual(["registerPackage", "acceptPackage"]);
    // Later, sign once for the start. Confirm the mint before the completion transaction.
    await expect(sendCurated(runs, io, { start: true })).resolves.toBe(true);
    expect(io.signTypedData).toHaveBeenCalledTimes(2);
    expect(sent[1]!.map((call) => call.name)).toEqual(["start"]);
    expect(sent[2]!.map((call) => call.name)).toEqual(["markOnChainComplete"]);
  });
});

describe("a curated run with art on IPFS", () => {
  it("retries a partial read without uploading again and starts the r13 sale with the published bytes", async () => {
    const published = Uint8Array.from([1, 2, 3, 4]);
    const digest = sha256(published);
    const uri = singleBlockIpfsUri(digest);
    const mediaUrl = "https://media.example/drops/artist/work.png";
    const upload = jest.mocked(multiPartUpload).mockResolvedValueOnce({ url: mediaUrl } as never);
    const pin = jest.mocked(commonApiPost)
      .mockRejectedValueOnce({ status: 502, code: "DROP_MEDIA_IPFS_PIN_READ_FAILED" })
      .mockResolvedValueOnce({ ipfs_url: uri, cid: uri.slice(7), sha256: digest.slice(2), size_bytes: published.length, mime_type: "image/png" } as never);
    const input = {
      file: { bytes: Uint8Array.from([0, ...published]), name: "work.png", mimeType: "image/png" },
      progress: {},
      fetch: jest.fn(async () => new Response(published)),
    };
    const chain = newChain();
    serve(chain);
    const runs: CuratedWorkContext[] = [];
    const { io, sent } = wallet(chain, runs);
    await expect(storeArtOnIpfs(input)).rejects.toMatchObject({ problem: "node" });
    expect(input.fetch).not.toHaveBeenCalled();
    expect(io.signTypedData).not.toHaveBeenCalled();
    const art = await storeArtOnIpfs(input);
    expect(upload).toHaveBeenCalledTimes(1);
    expect(pin).toHaveBeenCalledTimes(2);
    expect(pin).toHaveBeenLastCalledWith(expect.objectContaining({ body: { media_url: mediaUrl } }));
    const run = { ...(await work(7, 3)), media: await toStoredFile(art.bytes, art.mimeType), artUri: art.uri };
    runs.push(run);
    await prepareCuratedPackage(runs, ARTIST);
    expect(getStreamInstance().name).toBe("r13");
    await signCurated(runs, io, { start: true });
    await sendCurated(runs, io, { start: true });
    expect(io.signTypedData).toHaveBeenCalledTimes(2);
    const [request] = io.send.mock.calls[0]!;
    expect(request.address).toBe(MULTICALL3);
    const calldata = encodeFunctionData({ abi: request.abi, functionName: request.functionName, args: request.args ?? [] });
    const starts = startsFromCalldata(calldata, true);
    expect(starts).toHaveLength(1);
    expect(starts[0]!.item.contentHash).toBe(digest);
    expect(itemHashOf(starts[0]!.item)).toBe(run.itemHash);
    await linkCuratedArt(runs, io);
    expect(chain.links.get(TOTAL_MINTED + 1n)).toEqual([uri]);
    expect(sent).toHaveLength(2);
  });

  const URI = "ipfs://bafkreihdwdcefgh4dqkjv67uzcmw7ojee6xedzdetojuzjevtenxquvyku";
  // Twelve pieces: on chain this art would take eleven transactions of its own.
  const ART_BYTES = 12 * FULL_PIECE;

  it("registers the art without its bytes, never marks it complete, and links it in one more transaction", async () => {
    const runs = await prepared([[10, ART_BYTES, URI]]);
    const chain = newChain();
    serve(chain);
    const { io, sent } = wallet(chain, runs);

    // Two signatures and two transactions, counted before the first prompt: the run, then the link.
    await expect(curatedPrompts(runs, ARTIST, {})).resolves.toEqual({ signatures: 2, transactions: 2, artTransactions: 0 });
    // None of the art's pieces goes on chain.
    await expect(storeCuratedArt(runs, io, { start: true })).resolves.toBe(false);
    await signCurated(runs, io, { start: true });
    await expect(sendCurated(runs, io, { start: true })).resolves.toBe(true);
    expect(sent).toHaveLength(1);
    // One piece (the record's), both files registered, and no completion mark: the art is not on chain.
    expect(sent[0]!.map((call) => call.name)).toEqual([
      "writeChunk",
      "registerManifest",
      "registerManifest",
      "registerPackage",
      "acceptPackage",
      "start",
    ]);
    // The art is registered by its fingerprint: every piece's hash, the pinned bytes' length and SHA-256.
    const registered = sent[0]!.filter((call) => call.name === "registerManifest").map((call) => call.args);
    const art = registered.find((args) => args[4] === runs[0]!.media.sha256)!;
    expect(art[0]).toHaveLength(12);
    expect(art[1]).toBe(BigInt(ART_BYTES));
    expect(chain.pieces.size).toBe(1);

    // One transaction is left, and it is the link, sent by the artist's wallet itself.
    await expect(curatedPrompts(runs, ARTIST, {})).resolves.toEqual({ signatures: 0, transactions: 1, artTransactions: 0 });
    await expect(linkCuratedArt(runs, io)).resolves.toBe(true);
    expect(sent).toHaveLength(2);
    expect(sent[1]).toEqual([
      {
        name: "addLocator",
        args: [getStreamInstance().addresses.stream, TOTAL_MINTED + 1n, runs[0]!.media.fileId, { kind: 2, uri: URI }],
      },
    ]);
    expect(io.send.mock.calls[1]![0].address).toBe(getStreamInstance().addresses.workDelivery);

    // Run again: nothing is sent, and nothing is left to count.
    await expect(linkCuratedArt(runs, io)).resolves.toBe(false);
    await expect(sendCurated(runs, io, { start: true })).resolves.toBe(false);
    expect(io.send).toHaveBeenCalledTimes(2);
    await expect(curatedPrompts(runs, ARTIST, {})).resolves.toEqual({ signatures: 0, transactions: 0, artTransactions: 0 });
    expect(chain.complete.size).toBe(0);
  });

  it("counts no link, and refuses to send one, while the sale has not started", async () => {
    const runs = await prepared([[11, ART_BYTES, URI]]);
    const chain = newChain();
    serve(chain);
    const { io } = wallet(chain, runs);
    // A start left for anyone to send: the art is linked later, from the work's page.
    const shelved = await curatedPrompts(runs, ARTIST, { shelve: true });
    const started = await curatedPrompts(runs, ARTIST, {});
    expect(started.transactions - shelved.transactions).toBe(1);
    await expect(linkCuratedArt(runs, io)).rejects.toMatchObject({ errorName: "notStarted" });
    expect(io.send).not.toHaveBeenCalled();
  });

  it("links each work of a package whose art is on IPFS, and only those", async () => {
    const second = URI.replace("bafkrei", "bafybei");
    const runs = await prepared([
      [12, 400],
      [13, ART_BYTES, URI],
      [14, ART_BYTES, second],
    ]);
    const chain = newChain();
    serve(chain);
    const { io, sent } = wallet(chain, runs);
    // One start batch, one completion and two links.
    await expect(curatedPrompts(runs, ARTIST, {})).resolves.toEqual({ signatures: 4, transactions: 4, artTransactions: 0 });
    await signCurated(runs, io, { start: true });
    await sendCurated(runs, io, { start: true });
    // Only the work stored on chain is marked complete.
    expect(sent[1]!.filter((call) => call.name === "markOnChainComplete").map((call) => call.args[1])).toEqual([TOTAL_MINTED + 1n]);
    await expect(linkCuratedArt(runs, io)).resolves.toBe(true);
    expect(sent.slice(2).map((calls) => [calls[0]!.name, calls[0]!.args[1], (calls[0]!.args[3] as { uri: string }).uri])).toEqual([
      ["addLocator", TOTAL_MINTED + 2n, URI],
      ["addLocator", TOTAL_MINTED + 3n, second],
    ]);
  });
});

describe("a package of several works", () => {
  it("signs one acceptance and a move per work, and starts every sale in one transaction", async () => {
    const runs = await prepared([
      [5, 400],
      [6, 500],
      [7, 600],
    ]);
    const chain = newChain();
    serve(chain);
    const { io, sent } = wallet(chain, runs);
    await expect(curatedPrompts(runs, ARTIST, {})).resolves.toEqual({ signatures: 4, transactions: 2, artTransactions: 0 });
    await signCurated(runs, io, { start: true });
    expect(io.signTypedData).toHaveBeenCalledTimes(4);
    // Each work's move has its own nonce.
    const reserved = mocked.moveSignature.mock.calls.map((call) => [...(call[3] ?? [])].length);
    expect(reserved).toEqual([0, 1, 2]);
    await sendCurated(runs, io, { start: true });
    expect(sent).toHaveLength(2);
    const names = sent[0]!.map((call) => call.name);
    expect(names.filter((name) => name === "start")).toHaveLength(3);
    expect(names.filter((name) => name === "acceptPackage")).toHaveLength(1);
    expect(names).not.toContain("markOnChainComplete");
    const marked = sent[1]!.filter((call) => call.name === "markOnChainComplete").map((call) => call.args[1]);
    expect(marked).toEqual([TOTAL_MINTED + 1n, TOTAL_MINTED + 2n, TOTAL_MINTED + 3n]);
    expect(runs.map((run) => run.tokenId)).toEqual(marked);
  });
});

describe("kept signatures", () => {
  it("are reused after a rejected or replaced send, and dropped when a contract refuses them", async () => {
    const runs = await prepared([[8, 900]]);
    const chain = newChain();
    serve(chain);
    const { io } = wallet(chain, runs);
    await signCurated(runs, io, { start: true });
    // A send the wallet rejected, one it replaced, and one the page lost track of: none is a refusal.
    const kept = ["rejected", "replaced", "outcomeUnknown"];
    for (const name of kept) {
      io.send.mockRejectedValueOnce(new StreamTxError(name));
      await expect(sendCurated(runs, io, { start: true })).rejects.toMatchObject({ errorName: name });
      expect(runs[0]!.heldAcceptance).toBeDefined();
      expect(runs[0]!.heldMove).toBeDefined();
    }
    // Each try reached the wallet once, with the signatures it already had.
    expect(io.send).toHaveBeenCalledTimes(kept.length);
    expect(io.signTypedData).toHaveBeenCalledTimes(2);
    io.send.mockRejectedValueOnce(new StreamTxError("InvalidSignature"));
    await expect(sendCurated(runs, io, { start: true })).rejects.toMatchObject({ errorName: "InvalidSignature" });
    expect(runs[0]!.heldAcceptance).toBeUndefined();
    expect(runs[0]!.heldMove).toBeUndefined();
    // "Continue" signs again and sends.
    await expect(sendCurated(runs, io, { start: true })).resolves.toBe(true);
    expect(io.signTypedData).toHaveBeenCalledTimes(4);
  });

  it("refuse another wallet before anything is read or signed", async () => {
    const runs = await prepared([[9, 900]]);
    const other = { account: "0x625a35f75aB095D331b189B0DF59C46717fA1EA2" as const, send: jest.fn(), signTypedData: jest.fn() };
    await expect(sendCurated(runs, other, { start: true })).rejects.toMatchObject({ errorName: "wrongAccount" });
    expect(other.signTypedData).not.toHaveBeenCalled();
  });
});
