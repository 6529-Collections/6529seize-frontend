import { CHUNK_SIZE, isContractRevert } from "@6529-collections/stream-sdk";
import { encodeFunctionData, multicall3Abi, toHex, zeroAddress, type Address, type Hex } from "viem";

import { contentStoreAbi } from "./abis";
import { getStreamClient } from "./clientSource";
import type { StoredFile } from "./content";
import { CreateRunError, sendWithKeptSignature } from "./createErrors";
import { getStreamInstance } from "./instances";
import { requestDigest, streamTx, type StreamTxRequest } from "./streamTx";

/**
 * Sends a create run's calls in as few wallet transactions as fit: the calls
 * go through Multicall3 `aggregate3`, all or nothing. Multicall3 becomes the
 * caller, so only calls that do not depend on who sends them may be batched:
 * storing a file, registering and accepting a package (the artist's consent
 * is a signature inside the call), starting a sale, opening an edition sale
 * and a work's record. A call the contract takes only from the artist's own
 * wallet (a collection through the test gate, an Independent approval, an
 * off-chain file's address) stays a transaction of its own.
 */
export const MULTICALL3: Address = "0xcA11bde05977b3631167028862bE2a173976CA11";

/** One call of a run, with the gas it is expected to use. */
export interface PlannedCall {
  readonly request: StreamTxRequest;
  readonly gas: bigint;
  /**
   * Names a call whose request is not the same each time it is built: one
   * that carries a signature, or the stand-in for it. A run knows the call by
   * this name once it has been sent, whatever its request held.
   */
  readonly id?: string | undefined;
}

/**
 * Sepolia gas, measured on r12 on 11 December 2026. Storing a piece of a file
 * costs about 1,548 gas a byte over a base of about 327,000 (a full piece of
 * 24,575 bytes used 38,355,322; one of 8,435 bytes 13,379,598). These figures
 * only decide how calls are grouped, so each is rounded up.
 */
const PIECE_BASE_GAS = 340_000n;
const PIECE_GAS_PER_BYTE = 1_560n;
const MANIFEST_BASE_GAS = 500_000n;
const MANIFEST_GAS_PER_PIECE = 120_000n;

/** The gas other calls of a run are planned at (r12 receipts, rounded up). */
export const CALL_GAS = {
  registerPackage: 320_000n,
  acceptPackage: 900_000n,
  curatedStart: 3_300_000n,
  independentStart: 2_600_000n,
  editionOpen: 1_700_000n,
  openRecord: 700_000n,
  markComplete: 250_000n,
} as const;

/** Stands in for a call that cannot be built yet (it needs a signature); only its gas is used, and it is never sent. */
export const STAND_IN: StreamTxRequest = { address: zeroAddress, abi: [], functionName: "" };

export function pieceGas(bytes: number): bigint {
  return PIECE_BASE_GAS + PIECE_GAS_PER_BYTE * BigInt(bytes);
}

export function manifestGas(pieces: number): bigint {
  return MANIFEST_BASE_GAS + MANIFEST_GAS_PER_PIECE * BigInt(pieces);
}

/**
 * The most gas one transaction of a run is planned to use: one full piece of
 * art (24,575 bytes). That is the largest transaction shown to go through
 * from a wallet: on 11 December 2026 Sepolia included full pieces sent one a
 * transaction, at 38,355,322 gas each. Two pieces (77 million) fit Sepolia's
 * block, but a public node that stops estimating at 50 million gas cannot
 * estimate them, and a wallet on such a node would show the transaction as
 * failing. Smaller pieces share a transaction up to this limit.
 */
export const MAX_TX_GAS = pieceGas(CHUNK_SIZE);

/**
 * The most gas a transaction that the page simulates first is planned to use.
 * The site's relay runs a simulated call with at most 40 million gas, so the
 * transaction that carries the signed calls stays under it. Transactions that
 * only store pieces of art may be larger: they are not simulated.
 */
export const MAX_SIMULATED_GAS = 36_000_000n;

export function totalGas(calls: readonly PlannedCall[]): bigint {
  return calls.reduce((total, call) => total + call.gas, 0n);
}

/**
 * One wallet transaction for these calls: the call itself when there is only
 * one, otherwise Multicall3 `aggregate3` with every call required, so the
 * transaction does all of them or none.
 */
export function batchRequest(calls: readonly PlannedCall[], options: { readonly simulate?: boolean | undefined } = {}): StreamTxRequest {
  if (calls.length === 0) throw new Error("a transaction needs at least one call");
  const extra: { simulate?: boolean } = options.simulate === false ? { simulate: false } : {};
  if (calls.length === 1) return { ...calls[0]!.request, ...extra };
  if (calls.some((call) => (call.request.value ?? 0n) !== 0n)) throw new Error("a batched call cannot carry ETH");
  const request = streamTx({
    address: MULTICALL3,
    abi: multicall3Abi,
    functionName: "aggregate3",
    args: [
      calls.map(({ request: inner }) => ({
        target: inner.address,
        allowFailure: false,
        callData: encodeFunctionData({ abi: inner.abi, functionName: inner.functionName, args: inner.args ?? [] }),
      })),
    ],
  });
  return { ...request, ...extra };
}

/** Calls in order, grouped so that no group is planned above `cap` (a call above it goes alone). */
export function packInOrder(calls: readonly PlannedCall[], cap: bigint): PlannedCall[][] {
  const groups: PlannedCall[][] = [];
  let current: PlannedCall[] = [];
  let used = 0n;
  for (const call of calls) {
    if (current.length > 0 && used + call.gas > cap) {
      groups.push(current);
      current = [];
      used = 0n;
    }
    current.push(call);
    used += call.gas;
  }
  if (current.length > 0) groups.push(current);
  return groups;
}

function byGas(a: PlannedCall, b: PlannedCall): number {
  if (a.gas === b.gas) return 0;
  return a.gas < b.gas ? -1 : 1;
}

/** The transactions of a run. */
interface TransactionPlan {
  /** Transactions that only store pieces of files, sent first. They need no signature. */
  readonly pieces: PlannedCall[][];
  /** The transactions that carry every other call, in order; the first also stores the pieces that fit beside them. */
  readonly rest: PlannedCall[][];
}

/**
 * Groups a run's calls into transactions. The other calls (registrations, the
 * package, the start) are grouped in order under the simulated limit, and the
 * smallest pieces ride in the first of those transactions while they fit.
 * The pieces left over go first, in transactions of their own.
 */
export function planTransactions(args: { readonly pieces: readonly PlannedCall[]; readonly rest: readonly PlannedCall[] }): TransactionPlan {
  const rest = packInOrder(args.rest, MAX_SIMULATED_GAS);
  const first = rest[0] ?? [];
  let room = MAX_SIMULATED_GAS - totalGas(first);
  const riding = new Set<PlannedCall>();
  // Without another call to ride with, every piece goes into the transactions of pieces.
  if (first.length > 0) {
    for (const piece of [...args.pieces].sort(byGas)) {
      if (piece.gas > room) break;
      riding.add(piece);
      room -= piece.gas;
    }
  }
  const early = args.pieces.filter((piece) => !riding.has(piece));
  const withPieces = first.length > 0 ? [[...args.pieces.filter((piece) => riding.has(piece)), ...first], ...rest.slice(1)] : [];
  return { pieces: packInOrder(early, MAX_TX_GAS), rest: withPieces };
}

/** A file of a run, and whether its bytes are stored on chain or only registered (served from Arweave or IPFS). */
export interface FileToStore {
  readonly file: StoredFile;
  readonly onChain: boolean;
}

/**
 * The calls that still have to be sent to store these files: each piece the
 * content store does not hold yet, and each file's registration if it is not
 * registered. It reads the chain every time, so a piece counts as stored only
 * once the content store has it, whatever an earlier transaction's fate was.
 */
export async function storageCalls(files: readonly FileToStore[]): Promise<{ pieces: PlannedCall[]; manifests: PlannedCall[] }> {
  const client = getStreamClient();
  const store = getStreamInstance().addresses.contentStore;
  const wanted = new Map<Hex, Uint8Array>();
  for (const { file, onChain } of files) {
    if (!onChain) continue;
    file.chunks.forEach((chunk, index) => wanted.set(file.chunkHashes[index]!, chunk));
  }
  const hashes = [...wanted.keys()];
  const fileIds = [...new Set(files.map(({ file }) => file.fileId))];
  const [pointers, registered] = await Promise.all([
    Promise.all(hashes.map((hash) => client.readContract({ address: store, abi: contentStoreAbi, functionName: "chunkPointer", args: [hash] }))),
    Promise.all(
      fileIds.map((fileId) =>
        client
          .readContract({ address: store, abi: contentStoreAbi, functionName: "fileInfo", args: [fileId] })
          .then(() => true)
          // An unknown file reverts; any other failure must not pass for "not registered".
          .catch((error: unknown) => (isContractRevert(error) ? false : Promise.reject(error)))
      )
    ),
  ]);
  const pieces: PlannedCall[] = [];
  hashes.forEach((hash, index) => {
    if (pointers[index] !== zeroAddress) return;
    const chunk = wanted.get(hash)!;
    pieces.push({
      request: streamTx({ address: store, abi: contentStoreAbi, functionName: "writeChunk", args: [toHex(chunk)] }),
      gas: pieceGas(chunk.length),
    });
  });
  const manifests: PlannedCall[] = [];
  fileIds.forEach((fileId, index) => {
    if (registered[index]) return;
    const { file } = files.find((entry) => entry.file.fileId === fileId)!;
    manifests.push({
      request: streamTx({
        address: store,
        abi: contentStoreAbi,
        functionName: "registerManifest",
        args: [file.chunkHashes, file.length, file.encoding, file.mimeType, file.sha256],
      }),
      gas: manifestGas(file.chunkHashes.length),
    });
  });
  return { pieces, manifests };
}

/** How many wallet prompts a run asks for: signatures, then transactions. */
export interface PromptCount {
  readonly signatures: number;
  readonly transactions: number;
  /** How many of the transactions only store pieces of art, before anything is signed. */
  readonly artTransactions: number;
}

/** A read right after a transaction can lag behind it: the plan is read again this many times before the run stops. */
const STALE_READS = 5;
const STALE_PAUSE_MS = 3_000;
/** A run of many works takes several transactions; this bounds the loop. */
const MAX_ROUNDS = 40;

/** What a round of a run reads from the chain. */
interface RoundPlan {
  /** The pieces of files the content store does not hold yet. */
  readonly pieces: readonly PlannedCall[];
  /** Every other missing call with its gas; the requests may be stand-ins (nothing is signed for this). */
  readonly outline: readonly PlannedCall[];
  /** The same calls for sending: this is where the wallet signs what a call needs. */
  readonly build: () => Promise<readonly PlannedCall[]>;
}

interface RoundArgs {
  readonly send: (request: StreamTxRequest, calls: readonly string[]) => Promise<unknown>;
  /** "pieces" stops once no transaction of pieces is left; "all" goes on to the other calls. */
  readonly mode: "pieces" | "all";
  readonly plan: () => Promise<RoundPlan>;
  /** Gas set aside (mode "pieces" only) for calls that exist only later, so pieces are grouped the same way then. */
  readonly reserveGas?: bigint | undefined;
  /** Called when a contract refuses a transaction that carried signatures, so they are not reused. */
  readonly onRefusal?: (() => void) | undefined;
  readonly pauseMs?: number | undefined;
}

/** What a run knows a call by from one round to the next: its name, or the call itself when it is the same every time. */
function identityOf(call: PlannedCall): string {
  if (call.id !== undefined) return call.id;
  if (call.request === STAND_IN) throw new Error("a stand-in call needs an id");
  return requestDigest(call.request);
}

/** The next transaction of a run. */
interface NextTransaction {
  /** The calls it carries, by identity. Nothing is signed to know them. */
  readonly calls: readonly string[];
  /** Builds the transaction. For one that carries signatures, this is where the wallet signs. */
  readonly request: () => Promise<StreamTxRequest>;
  readonly signed: boolean;
}

/** The next transaction of a run, or null when nothing is left for this mode. */
async function nextTransaction(args: RoundArgs): Promise<NextTransaction | null> {
  const { pieces, outline, build } = await args.plan();
  const reserve = args.mode === "pieces" && args.reserveGas !== undefined ? [{ gas: args.reserveGas, request: STAND_IN }] : [];
  const early = planTransactions({ pieces, rest: [...outline, ...reserve] }).pieces[0];
  if (early) {
    return {
      calls: early.map(identityOf),
      // A transaction of pieces has nothing to refuse, and may use more gas than the relay simulates.
      request: () => Promise.resolve(batchRequest(early, { simulate: totalGas(early) <= MAX_SIMULATED_GAS })),
      signed: false,
    };
  }
  if (args.mode === "pieces" || outline.length === 0) return null;
  const calls = planTransactions({ pieces, rest: outline }).rest[0]!.map(identityOf);
  return {
    calls,
    request: async () => {
      const built = planTransactions({ pieces, rest: await build() }).rest[0];
      if (built?.length !== calls.length || built.some((call, index) => identityOf(call) !== calls[index])) {
        throw new CreateRunError("notSent", "the signed calls changed after planning");
      }
      return batchRequest(built);
    },
    signed: true,
  };
}

/**
 * Sends a run's missing calls, one transaction a round. Every round reads the
 * chain again and sends only what is still missing: first the transactions
 * that only store pieces of files, then (mode "all") the transactions with
 * every other call. So a run resumes after a failure, a replaced transaction
 * or a reload, and nothing counts as done until the chain shows it.
 *
 * A read right after a transaction can lag behind it, in whole or in part.
 * A round whose plan still holds a call that already went through is read
 * again, and nothing is built for it: the wallet is not asked to sign again,
 * and no call is sent twice.
 *
 * Returns whether anything was sent.
 */
export async function sendInRounds(args: RoundArgs): Promise<boolean> {
  let sent = false;
  /** The calls of the transactions that went through in this run of the loop. */
  const done = new Set<string>();
  let stale = 0;
  for (let round = 0; round < MAX_ROUNDS; round++) {
    const next = await nextTransaction(args);
    if (!next) return sent;
    if (next.calls.some((call) => done.has(call))) {
      stale += 1;
      if (stale > STALE_READS) throw new CreateRunError("batchStale", "the chain does not show the last transaction yet");
      await new Promise((resolve) => setTimeout(resolve, args.pauseMs ?? STALE_PAUSE_MS));
      continue;
    }
    stale = 0;
    const request = await next.request();
    if (next.signed) await sendWithKeptSignature(() => args.send(request, next.calls), () => args.onRefusal?.());
    else await args.send(request, next.calls);
    for (const call of next.calls) done.add(call);
    sent = true;
  }
  throw new CreateRunError("batchLimit", "the run did not finish");
}
