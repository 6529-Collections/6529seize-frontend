import { saleId as saleIdOf, walletProof } from "@6529-collections/stream-sdk";
import type { Address } from "viem";

import { editionAuctionAbi, openGateAbi, packageRegistryAbi, saleStarterAbi, workFactsAbi } from "./abis";
import { artLinked, linkArt } from "./artLink";
import {
  CALL_GAS,
  planTransactions,
  sendInRounds,
  STAND_IN,
  storageCalls,
  type FileToStore,
  type PlannedCall,
  type PromptCount,
} from "./batch";
import { confirmStart, startSender } from "./startConfirmation";
import { getStreamClient } from "./clientSource";
import type { StoredFile } from "./content";
import type { CreateIo, SigningIo } from "./create";
import { assertRunWallet, CreateRunError } from "./createErrors";
import {
  acceptanceSignature,
  ensurePrepared,
  gate,
  mintedTokenOf,
  moveSignature,
  packageApproved,
  type CuratedWorkContext,
} from "./curatedCreate";
import { prepareCuratedPackage } from "./curatedPackage";
import { getStreamInstance } from "./instances";
import { encodeEditionOpenData, encodeStreamMint } from "./item";
import { editionSaleExists } from "./reads";
import { streamTx, type StreamTxRequest } from "./streamTx";

/**
 * A curated create run sent as few wallet prompts as fit: the pieces of art
 * that need transactions of their own, then the artist's signatures (the
 * acceptance, and one move to sale per work), then registration and sale starts.
 * Confirmed token IDs unlock a separate batch for edition sales and media marks.
 *
 * Each batch is sent through Multicall3, so each call must
 * not depend on its sender (6529-stream at ec529c6b): `ContentStore.writeChunk`
 * and `registerManifest`, `PackageRegistry.registerPackage` (the gate's
 * approval is read from the gate and checked by ERC-1271) and `acceptPackage`
 * (the consent is the signature inside it), `SaleStarter.start` (the move is
 * the signature inside the request), `UniformEditionAuction.open` and
 * `StreamWorkFacts6529.open` and `markOnChainComplete`. Creating the shared
 * collection goes through the test gate, which records its caller, and the
 * item needs the collection's ID before anything is signed: it stays a
 * transaction of its own, sent once per instance.
 *
 * Every round reads the chain and sends only what is missing, so a run resumes
 * after a failure, a replaced transaction or a reload, and a piece of art
 * counts as stored only once the content store holds it.
 *
 * Art stored on IPFS (`artUri`) is registered without its bytes: no pieces are
 * sent for it and its work is never marked complete on chain (the contract
 * would refuse, and the refusal would undo the whole transaction). Its address
 * is linked afterwards by `linkCuratedArt`, in a transaction of the artist's
 * own: `WorkDelivery.addLocator` takes the call from the artist only.
 */
interface CuratedBatchOptions {
  /**
   * False stops before the start: the files, the package and the lead's
   * acceptance only (a work that waits for its collaborators, or a start that
   * is signed for anyone to send later).
   */
  readonly start: boolean;
  /** Files of the run besides the works' own: the package file collaborators read, or a signed start. */
  readonly extraFiles?: readonly StoredFile[] | undefined;
  /**
   * Gas of a file that exists only after a signature (a signed start), so the
   * art is grouped the same way before and after it is signed.
   */
  readonly reserveGas?: bigint | undefined;
}

interface RunState {
  /** The token minted from this run's item, or 0. */
  readonly minted: bigint;
  readonly editionOpen: boolean;
  readonly opened: boolean;
  readonly complete: boolean;
  /** The art's IPFS address is registered for the work, or the art is not on IPFS. */
  readonly linked: boolean;
}

interface CuratedState {
  readonly pieces: PlannedCall[];
  readonly manifests: PlannedCall[];
  readonly registered: boolean;
  readonly accepted: boolean;
  readonly runs: readonly RunState[];
}

function runFiles(run: CuratedWorkContext): FileToStore[] {
  const files: FileToStore[] = [
    { file: run.media, onChain: !run.artUri },
    { file: run.record, onChain: true },
  ];
  if (run.extras?.license) files.push({ file: run.extras.license.text, onChain: true });
  if (run.extras?.preview) files.push({ file: run.extras.preview, onChain: true });
  return files;
}

async function prepare(runs: readonly CuratedWorkContext[], account: Address): Promise<void> {
  assertRunWallet(runs[0]!.artist, account);
  if (runs.length === 1) await ensurePrepared(runs[0]!, account);
  else await prepareCuratedPackage(runs, account);
}

async function readRunState(run: CuratedWorkContext): Promise<RunState> {
  const instance = getStreamInstance();
  const minted = await mintedTokenOf(run, run.item!);
  await confirmStart(run, instance.addresses.stream, run.itemHash!, minted);
  if (minted === 0n) return { minted, editionOpen: false, opened: false, complete: false, linked: !run.artUri };
  run.tokenId = minted;
  const [editionOpen, facts, linked] = await Promise.all([
    run.editionCap === null
      ? Promise.resolve(true)
      : editionSaleExists(instance.addresses.editionAuction, saleIdOf(instance.addresses.streamEditions, minted)),
    getStreamClient().readContract({
      address: instance.addresses.workFacts,
      abi: workFactsAbi,
      functionName: "factsOf",
      args: [instance.addresses.stream, minted],
    }),
    run.artUri
      ? artLinked({ token: instance.addresses.stream, tokenId: minted, fileId: run.media.fileId, uri: run.artUri })
      : Promise.resolve(true),
  ]);
  return { minted, editionOpen, opened: facts.opened, complete: facts.onChainComplete, linked };
}

async function readState(runs: readonly CuratedWorkContext[], account: Address, extraFiles: readonly StoredFile[]): Promise<CuratedState> {
  const client = getStreamClient();
  const instance = getStreamInstance();
  const root = runs[0]!.packageRoot!;
  const files = [...runs.flatMap(runFiles), ...extraFiles.map((file) => ({ file, onChain: true }))];
  const [storage, registered, acceptedAs, runStates] = await Promise.all([
    storageCalls(files),
    packageApproved(root),
    client.readContract({ address: instance.addresses.packageRegistry, abi: packageRegistryAbi, functionName: "acceptedAs", args: [root, account] }),
    Promise.all(runs.map(readRunState)),
  ]);
  return { ...storage, registered, accepted: acceptedAs !== 0n, runs: runStates };
}

async function registerRequest(root: `0x${string}`): Promise<StreamTxRequest> {
  const [evidenceHash, attestation] = await getStreamClient().readContract({
    address: gate(),
    abi: openGateAbi,
    functionName: "attestationOf",
    args: [root],
  });
  return streamTx({
    address: getStreamInstance().addresses.packageRegistry,
    abi: packageRegistryAbi,
    functionName: "registerPackage",
    args: [root, evidenceHash, attestation],
  });
}

async function acceptRequest(holder: CuratedWorkContext, io: SigningIo): Promise<StreamTxRequest> {
  const root = holder.packageRoot!;
  const { acceptance, signature } = await acceptanceSignature(holder, io, root);
  // Kept until the chain shows the acceptance, so a failed or replaced send does not ask again.
  holder.heldAcceptance = { packageRoot: root, acceptance, signature };
  return streamTx({
    address: getStreamInstance().addresses.packageRegistry,
    abi: packageRegistryAbi,
    functionName: "acceptPackage",
    args: [root, acceptance, walletProof(io.account, signature)],
  });
}

async function startRequest(run: CuratedWorkContext, io: SigningIo, reserved: Set<bigint>): Promise<StreamTxRequest> {
  const instance = getStreamInstance();
  const own = run.heldMove?.move.nonce;
  // Its own kept nonce is not "taken by another work".
  const others = new Set([...reserved].filter((nonce) => nonce !== own));
  const { move, signature } = await moveSignature(run, io, { artistId: run.artistId!, packageRoot: run.packageRoot!, itemHash: run.itemHash! }, others);
  run.heldMove = { move, signature };
  reserved.add(move.nonce);
  const request = encodeStreamMint({
    packageRoot: run.packageRoot!,
    item: run.item!,
    proof: run.proof ?? [],
    nonce: move.nonce,
    deadline: move.deadline,
    signature: walletProof(io.account, signature),
  });
  return streamTx({
    address: instance.addresses.saleStarter,
    abi: saleStarterAbi,
    functionName: "start",
    args: [instance.addresses.englishAuction, instance.addresses.stream, request, run.mediaList!],
  });
}

/** The calls a minted work still needs: its record, edition sale and media mark. */
function afterStartCalls(run: CuratedWorkContext, now: RunState, tokenId: bigint): PlannedCall[] {
  const instance = getStreamInstance();
  const calls: PlannedCall[] = [];
  // SaleStarter opens the record; a sale someone started directly leaves it to anyone.
  if (now.minted !== 0n && !now.opened) {
    calls.push({
      gas: CALL_GAS.openRecord,
      request: streamTx({
        address: instance.addresses.workFacts,
        abi: workFactsAbi,
        functionName: "open",
        args: [instance.addresses.stream, tokenId, run.item!, run.mediaList!],
      }),
    });
  }
  if (run.editionCap !== null && !now.editionOpen) {
    calls.push({
      gas: CALL_GAS.editionOpen,
      request: streamTx({
        address: instance.addresses.editionAuction,
        abi: editionAuctionAbi,
        functionName: "open",
        args: [
          instance.addresses.streamEditions,
          tokenId,
          encodeEditionOpenData({ item: run.item!, media: run.mediaList!, packageRoot: run.packageRoot!, proof: run.proof ?? [] }, true),
        ],
      }),
    });
  }
  // Art on IPFS is never complete on chain: the mark would revert, and the whole transaction with it.
  if (!now.complete && !run.artUri) {
    calls.push({
      gas: CALL_GAS.markComplete,
      request: streamTx({
        address: instance.addresses.workFacts,
        abi: workFactsAbi,
        functionName: "markOnChainComplete",
        args: [instance.addresses.stream, tokenId],
      }),
    });
  }
  return calls;
}

/**
 * Every call still missing besides the pieces of files, in the order it must
 * run. With `io` the calls are real and the wallet signs what is needed; with
 * null they only carry their gas, to group transactions and count prompts.
 *
 * A new sale can start with other independent calls. Its record, edition
 * and media mark wait for the token ID from the confirmed transaction.
 */
async function restCalls(
  runs: readonly CuratedWorkContext[],
  state: CuratedState,
  options: CuratedBatchOptions,
  io: SigningIo | null
): Promise<PlannedCall[]> {
  const calls = [...state.manifests];
  const lead = runs[0]!;
  if (!state.registered) {
    calls.push({ id: `register:${lead.packageRoot!}`, gas: CALL_GAS.registerPackage, request: io ? await registerRequest(lead.packageRoot!) : STAND_IN });
  }
  if (!state.accepted) {
    calls.push({ id: `accept:${lead.packageRoot!}`, gas: CALL_GAS.acceptPackage, request: io ? await acceptRequest(lead, io) : STAND_IN });
  }
  if (!options.start) return calls;
  const starting = state.runs.some((entry) => entry.minted === 0n);
  const reserved = new Set(runs.flatMap((run) => (run.heldMove ? [run.heldMove.move.nonce] : [])));
  for (const [index, run] of runs.entries()) {
    const now = state.runs[index]!;
    if (now.minted === 0n) {
      calls.push({ id: `start:${index}:${run.itemHash!}`, gas: CALL_GAS.curatedStart, request: io ? await startRequest(run, io, reserved) : STAND_IN });
    } else if (!starting) {
      calls.push(...afterStartCalls(run, now, now.minted));
    }
  }
  return calls;
}

function withReserve(calls: readonly PlannedCall[], reserveGas: bigint | undefined): PlannedCall[] {
  return reserveGas === undefined ? [...calls] : [...calls, { gas: reserveGas, request: STAND_IN }];
}

function dropSignatures(runs: readonly CuratedWorkContext[]): void {
  for (const run of runs) {
    delete run.heldAcceptance;
    delete run.heldMove;
  }
}

async function sendMissing(
  runs: readonly CuratedWorkContext[],
  io: CreateIo | SigningIo,
  options: CuratedBatchOptions,
  mode: "pieces" | "all"
): Promise<boolean> {
  await prepare(runs, io.account);
  return sendInRounds({
    send: startSender(io, getStreamInstance().addresses.stream, runs.map((run, index) => ({
      context: run, itemHash: run.itemHash!, callId: `start:${index}:${run.itemHash!}`,
    }))),
    mode,
    reserveGas: options.reserveGas,
    onRefusal: () => dropSignatures(runs),
    plan: async () => {
      const state = await readState(runs, io.account, options.extraFiles ?? []);
      return {
        pieces: state.pieces,
        outline: await restCalls(runs, state, options, null),
        build: () => restCalls(runs, state, options, io as SigningIo),
      };
    },
  });
}

/**
 * Sends the pieces of art that need transactions of their own, one full
 * piece a transaction (see MAX_TX_GAS). Pieces small enough to ride with the
 * final transaction are left for it.
 */
export function storeCuratedArt(runs: readonly CuratedWorkContext[], io: CreateIo, options: CuratedBatchOptions): Promise<boolean> {
  return sendMissing(runs, io, options, "pieces");
}

/**
 * Asks the wallet for the signatures the run still needs and keeps them in
 * the runs: the acceptance, and each work's move to sale. Nothing is sent.
 * False when none was needed.
 */
export async function signCurated(runs: readonly CuratedWorkContext[], io: SigningIo, options: CuratedBatchOptions): Promise<boolean> {
  await prepare(runs, io.account);
  const state = await readState(runs, io.account, options.extraFiles ?? []);
  let asked = false;
  const counting: SigningIo = {
    account: io.account,
    send: (request) => io.send(request),
    signTypedData: (data) => {
      asked = true;
      return io.signTypedData(data);
    },
  };
  await restCalls(runs, state, options, counting);
  return asked;
}

/** Sends everything still missing, in as few transactions as fit; signs first what `signCurated` has not. */
export function sendCurated(runs: readonly CuratedWorkContext[], io: SigningIo, options: CuratedBatchOptions): Promise<boolean> {
  return sendMissing(runs, io, options, "all");
}

/**
 * Links each work's art on IPFS to its address, from the artist's wallet: one
 * transaction a work, sent only for a work whose address is not registered
 * yet. The sale must have started (the record is open from then). False when
 * nothing was sent.
 */
export async function linkCuratedArt(runs: readonly CuratedWorkContext[], io: CreateIo): Promise<boolean> {
  await prepare(runs, io.account);
  const token = getStreamInstance().addresses.stream;
  let sent = false;
  for (const run of runs) {
    if (!run.artUri) continue;
    const tokenId = await mintedTokenOf(run, run.item!);
    await confirmStart(run, getStreamInstance().addresses.stream, run.itemHash!, tokenId);
    if (tokenId === 0n) throw new CreateRunError("notStarted", "the art is linked once the sale has started");
    if (await linkArt({ token, tokenId, fileId: run.media.fileId, uri: run.artUri }, io)) sent = true;
  }
  return sent;
}

/**
 * The calls a signed start depends on that are not on chain yet (the files'
 * registrations, the package, the acceptance), for simulating the start after
 * them. The pieces of the files are left out: a start does not read them.
 * Empty when all of it is on chain.
 */
export async function callsBeforeStart(run: CuratedWorkContext, io: SigningIo): Promise<PlannedCall[]> {
  await prepare([run], io.account);
  const state = await readState([run], io.account, []);
  return restCalls([run], state, { start: false }, io);
}

/**
 * How many times the wallet will ask during the run, from what the chain
 * holds now. `collectionId` null means the shared collection does not exist
 * yet: nothing of the run can be on chain then, and its creation is one more
 * transaction.
 */
export async function curatedPrompts(
  runs: readonly CuratedWorkContext[],
  account: Address,
  options: {
    /** The start is signed for anyone to send later, and stored as a file. */
    readonly shelve?: boolean | undefined;
    /** The start (or the signed start) waits for collaborators: a second transaction after them. */
    readonly waitsForCollaborators?: boolean | undefined;
    readonly extraFiles?: readonly StoredFile[] | undefined;
    /** Gas of the signed start's file, which exists only after it is signed. */
    readonly reserveGas?: bigint | undefined;
  }
): Promise<PromptCount> {
  const fresh = runs[0]!.collectionId === null;
  const extraFiles = options.extraFiles ?? [];
  let state: CuratedState;
  if (fresh) {
    const storage = await storageCalls([...runs.flatMap(runFiles), ...extraFiles.map((file) => ({ file, onChain: true }))]);
    state = {
      ...storage,
      registered: false,
      accepted: false,
      runs: runs.map((run) => ({ minted: 0n, editionOpen: false, opened: false, complete: false, linked: !run.artUri })),
    };
  } else {
    await prepare(runs, account);
    state = await readState(runs, account, extraFiles);
  }
  const waits = options.waitsForCollaborators === true;
  const shelve = options.shelve === true;
  const first = await restCalls(runs, state, { start: !shelve && !waits }, null);
  const plan = planTransactions({ pieces: state.pieces, rest: withReserve(first, shelve && !waits ? options.reserveGas : undefined) });
  const unminted = state.runs.filter((run) => run.minted === 0n).length;
  // After the collaborators: the start, or the signed start's file.
  const starts = Array.from({ length: unminted }, () => ({ gas: CALL_GAS.curatedStart, request: STAND_IN }));
  let second = 0;
  if (waits && unminted > 0) {
    second = shelve ? 1 : planTransactions({ pieces: [], rest: starts }).rest.length;
  }
  // Estimate the deferred batch using gas alone. Never guess an ID for calldata.
  const follow: PlannedCall[] = [];
  if (!shelve && unminted > 0) {
    runs.forEach((run, index) => {
      const now = state.runs[index]!;
      if (now.minted !== 0n && !now.opened) follow.push({ gas: CALL_GAS.openRecord, request: STAND_IN });
      if (run.editionCap !== null && !now.editionOpen) follow.push({ gas: CALL_GAS.editionOpen, request: STAND_IN });
      if (!now.complete && !run.artUri) follow.push({ gas: CALL_GAS.markComplete, request: STAND_IN });
    });
  }
  const completion = planTransactions({ pieces: [], rest: follow }).rest.length;
  // Art on IPFS is linked once its sale has started, one transaction a work; a start left to anyone has none yet.
  const links = shelve ? 0 : state.runs.filter((run) => !run.linked).length;
  return {
    signatures: (state.accepted ? 0 : 1) + unminted,
    transactions: plan.pieces.length + plan.rest.length + second + completion + links + (fresh ? 1 : 0),
    artTransactions: plan.pieces.length,
  };
}
