import { saleId as saleIdOf } from "@6529-collections/stream-sdk";
import type { Address } from "viem";

import { englishAuctionAbi, independentEditionAuctionAbi, independentRegistryAbi, workFactsAbi } from "./abis";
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
import { toStoredFile, type StoredFile } from "./content";
import { mintedFromThisItem, prepareIndependentItem, type CreateIo, type IndependentWorkContext } from "./create";
import { assertRunWallet, CreateRunError } from "./createErrors";
import { gatherConsents } from "./independentConsentRead";
import { getStreamInstance } from "./instances";
import { encodeEditionOpenData, encodeIndependentMint, itemHashOf } from "./item";
import { editionSaleExists } from "./reads";
import { encodeStartFile, START_FILE_MIME } from "./startFile";
import { streamTx } from "./streamTx";

/**
 * An Independent Stream create run in as few wallet prompts as fit: the pieces
 * of art that need transactions of their own, the artist's approval of the
 * work (the registry takes it only from the artist's own wallet, so it stays a
 * transaction of its own), then the start. A later transaction opens the
 * edition sale and the record for the confirmed token. None of those calls depends on its sender (6529-stream at
 * ec529c6b: `EnglishAuction.start`, `UniformEditionAuction.open`,
 * `StreamWorkFacts6529.open` and `markOnChainComplete`, `ContentStore`).
 *
 * The start request is stored as a public start file only when the run stops
 * before the start (the artist lets anyone start it later, or collaborators
 * must consent first); a run that starts the sale itself has no use for it.
 *
 * Art stored on IPFS (`artUri`) is registered without its bytes and its work
 * is never marked complete on chain; `linkIndependentArt` links its address
 * afterwards, in a transaction of the artist's own.
 */
interface IndependentBatchOptions {
  /** False stops before the start: the files and the start file only. */
  readonly start: boolean;
}

interface IndependentState {
  readonly pieces: PlannedCall[];
  readonly manifests: PlannedCall[];
  readonly minted: bigint;
  readonly editionOpen: boolean;
  readonly opened: boolean;
  readonly complete: boolean;
  /** The art's IPFS address is registered for the work, or the art is not on IPFS. */
  readonly linked: boolean;
}

async function prepare(context: IndependentWorkContext, account: Address): Promise<void> {
  assertRunWallet(context.artist, account);
  if (!context.item || !context.mediaList) await prepareIndependentItem(context, account);
}

function ownFiles(context: IndependentWorkContext): FileToStore[] {
  const files: StoredFile[] = [context.record];
  if (context.extras?.license) files.push(context.extras.license.text);
  if (context.extras?.preview) files.push(context.extras.preview);
  // Art on IPFS is registered without its bytes.
  return [{ file: context.media, onChain: !context.artUri }, ...files.map((file) => ({ file, onChain: true }))];
}

async function readState(context: IndependentWorkContext, options: IndependentBatchOptions): Promise<IndependentState> {
  const client = getStreamClient();
  const instance = getStreamInstance();
  const minted = await mintedFromThisItem(context);
  await confirmStart(context, context.token, itemHashOf(context.item!), minted);
  if (minted > 0n) context.tokenId = minted;
  const files = ownFiles(context);
  // Anyone can start an approved work from its start file; pointless once the sale has started.
  if (!options.start && minted === 0n) {
    const startFile = await toStoredFile(encodeStartFile(context.token, context.item!, context.mediaList!), START_FILE_MIME);
    files.push({ file: startFile, onChain: true });
  }
  const [storage, editionOpen, facts, linked] = await Promise.all([
    storageCalls(files),
    minted === 0n || !context.editionsToken
      ? Promise.resolve(false)
      : editionSaleExists(instance.addresses.independentEditionAuction, saleIdOf(context.editionsToken, minted)),
    minted === 0n
      ? Promise.resolve({ opened: false, onChainComplete: false })
      : client.readContract({ address: instance.addresses.workFacts, abi: workFactsAbi, functionName: "factsOf", args: [context.token, minted] }),
    minted === 0n || !context.artUri
      ? Promise.resolve(!context.artUri)
      : artLinked({ token: context.token, tokenId: minted, fileId: context.media.fileId, uri: context.artUri }),
  ]);
  return { ...storage, minted, editionOpen, opened: facts.opened, complete: facts.onChainComplete, linked };
}

/**
 * Every call still missing besides the pieces of files, in order. `real`
 * false gives the start's gas without reading the collaborators' consents.
 * A new sale can start with other independent calls. Its record, edition
 * and media mark wait for the token ID from the confirmed transaction.
 */
async function restCalls(context: IndependentWorkContext, state: IndependentState, options: IndependentBatchOptions, real: boolean): Promise<PlannedCall[]> {
  const instance = getStreamInstance();
  const calls = [...state.manifests];
  if (!options.start) return calls;
  const item = context.item!;
  const mediaList = context.mediaList!;
  const tokenId = state.minted;
  if (tokenId === 0n) {
    let request = STAND_IN;
    if (real) {
      // Each collaborator's consent, in party order (none for a work by one artist).
      const { consents, missing } = await gatherConsents(context.token, item, context.royaltyRate);
      if (missing.length > 0) throw new CreateRunError("waitingForParties", `${missing.length} collaborators have not consented yet`);
      request = streamTx({
        address: instance.addresses.englishAuction,
        abi: englishAuctionAbi,
        functionName: "start",
        args: [context.token, encodeIndependentMint(item, mediaList, consents)],
      });
    }
    calls.push({ id: `start:${context.token}`, gas: CALL_GAS.independentStart, request });
    return calls;
  }
  if (context.editionsToken && !state.editionOpen) {
    calls.push({
      gas: CALL_GAS.editionOpen,
      request: streamTx({
        address: instance.addresses.independentEditionAuction,
        abi: independentEditionAuctionAbi,
        functionName: "open",
        args: [context.editionsToken, tokenId, encodeEditionOpenData({ item, media: [] }, false)],
      }),
    });
  }
  if (!state.opened) {
    calls.push({
      gas: CALL_GAS.openRecord,
      request: streamTx({ address: instance.addresses.workFacts, abi: workFactsAbi, functionName: "open", args: [context.token, tokenId, item, mediaList] }),
    });
  }
  // Art on IPFS is never complete on chain: the mark would revert, and the whole transaction with it.
  if (!state.complete && !context.artUri) {
    calls.push({
      gas: CALL_GAS.markComplete,
      request: streamTx({ address: instance.addresses.workFacts, abi: workFactsAbi, functionName: "markOnChainComplete", args: [context.token, tokenId] }),
    });
  }
  return calls;
}

async function sendMissing(context: IndependentWorkContext, io: CreateIo, options: IndependentBatchOptions, mode: "pieces" | "all"): Promise<boolean> {
  await prepare(context, io.account);
  return sendInRounds({
    send: startSender(io, context.token, [
      { context, callId: `start:${context.token}`, itemHash: itemHashOf(context.item!) },
    ]),
    mode,
    plan: async () => {
      const state = await readState(context, options);
      return {
        pieces: state.pieces,
        outline: await restCalls(context, state, options, false),
        build: () => restCalls(context, state, options, true),
      };
    },
  });
}

/** Sends the pieces of art that need transactions of their own, one full piece a transaction (see MAX_TX_GAS). */
export function storeIndependentArt(context: IndependentWorkContext, io: CreateIo, options: IndependentBatchOptions): Promise<boolean> {
  return sendMissing(context, io, options, "pieces");
}

/** Sends everything still missing in as few transactions as fit. A run that starts the sale needs the approval first. */
export function sendIndependent(context: IndependentWorkContext, io: CreateIo, options: IndependentBatchOptions): Promise<boolean> {
  return sendMissing(context, io, options, "all");
}

/**
 * Links the art on IPFS to its address, from the artist's wallet. The record
 * must be open, which the run's last transaction does. False when the art is
 * not on IPFS or its address is already registered (nothing sent).
 */
export async function linkIndependentArt(context: IndependentWorkContext, io: CreateIo): Promise<boolean> {
  if (!context.artUri) return false;
  await prepare(context, io.account);
  const tokenId = await mintedFromThisItem(context);
  await confirmStart(context, context.token, itemHashOf(context.item!), tokenId);
  if (tokenId === 0n) throw new CreateRunError("notStarted", "the art is linked once the sale has started");
  return linkArt({ token: context.token, tokenId, fileId: context.media.fileId, uri: context.artUri }, io);
}

/** Whether the artist's approval of this run's item, at its royalty, is on chain (or already used by a start). */
async function isApproved(context: IndependentWorkContext): Promise<boolean> {
  const current = await getStreamClient().readContract({
    address: getStreamInstance().addresses.independentRegistry,
    abi: independentRegistryAbi,
    functionName: "itemOf",
    args: [context.token, itemHashOf(context.item!)],
  });
  return current.used || (current.approved && current.royaltyRate === context.royaltyRate);
}

/**
 * How many transactions the run sends, from what the chain holds now. An
 * Independent run asks for no signature. With `waitsForCollaborators` the
 * start and the record follow their consents in separate transactions.
 */
export async function independentPrompts(
  context: IndependentWorkContext,
  account: Address,
  options: IndependentBatchOptions & { readonly waitsForCollaborators?: boolean | undefined }
): Promise<PromptCount> {
  await prepare(context, account);
  const startsNow = options.start && !options.waitsForCollaborators;
  const [state, approved] = await Promise.all([readState(context, { start: startsNow }), isApproved(context)]);
  const outline = await restCalls(context, state, { start: startsNow }, false);
  const plan = planTransactions({ pieces: state.pieces, rest: outline });
  let transactions = plan.pieces.length + plan.rest.length + (approved ? 0 : 1);
  if (options.start && options.waitsForCollaborators) {
    const later = await restCalls(context, { ...state, pieces: [], manifests: [] }, { start: true }, false);
    if (later.length > 0) transactions += 1;
  }
  // Art on IPFS is linked once the sale has started; a start left to anyone has none yet.
  if (options.start && !state.linked) transactions += 1;
  // Record, edition and media completion fit in one follow-up.
  if (options.start && state.minted === 0n) transactions += 1;
  return { signatures: 0, transactions, artTransactions: plan.pieces.length };
}
