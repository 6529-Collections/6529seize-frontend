import {
  isContractRevert,
  itemProblems,
  moveToStreamTypedData,
  PACKAGE_STATUS,
  packageAcceptanceTypedData,
  saleId as saleIdOf,
  walletProof,
  type MoveToStream,
  type PartyAcceptance,
} from "@6529-collections/stream-sdk";
import {
  hashTypedData,
  keccak256,
  parseEventLogs,
  sha256,
  toBytes,
  toHex,
  type Address,
  type Hex,
} from "viem";

import {
  editionAuctionAbi,
  openGateAbi,
  packageRegistryAbi,
  saleStarterAbi,
  streamAbi,
  workFactsAbi,
} from "./abis";
import { artistIdFor, profileFieldsOf } from "./accounts";
import { chainDeadline, deadlineStillUsable } from "./chainTime";
import { getStreamClient } from "./clientSource";
import type { StoredFile } from "./content";
import { cc0TextFileId, extrasDraft, fileIdOf, tokenIdFromStart, type CreateIo, type SigningIo, type WorkExtras } from "./create";
import { assertContentReleased, mintedTokenFromItem } from "./contentRelease";
import { assertRunWallet, assertSignedBy, CreateRunError, sendWithKeptSignature } from "./createErrors";
import { splitDraft, type Collaborator } from "./collaborators";
import { getStreamInstance, streamSigningDomains } from "./instances";
import { mediaStored } from "./mediaStored";
import {
  buildItem,
  encodeEditionOpenData,
  encodeStreamMint,
  itemHashOf,
  mediaListOf,
  oneItemPackageRoot,
  type MediaFile,
  type PackageItem,
} from "./item";
import { editionSaleExists } from "./reads";
import { sameAddress } from "./state";
import { confirmStart, startSender } from "./startConfirmation";
import { streamTx } from "./streamTx";

/**
 * The curated 6529 Stream path on a test instance with an open gate
 * (SepoliaOpenGate, r9 on): anyone creates a collection and registers a
 * package, the artist accepts it and signs the move, and anyone starts the
 * sale. Every step first reads the chain and skips what is done already, so a
 * run resumes after a failure, a lost receipt or (for a new collection) a
 * reload. The public 6529-stream contracts repository lists the call sequence
 * in `script/sepolia/open-gate.md`.
 */
export interface CuratedWorkContext {
  /** The wallet the run was started with. Every step refuses another account. */
  readonly artist: Address;
  readonly media: StoredFile;
  /**
   * The art's address on IPFS, when it is stored there. Its file is then registered without its
   * bytes, and the artist links this address once the sale has started.
   */
  readonly artUri?: string | undefined;
  /** A package read from chain has no local storage selection. */
  readonly fromStoredPackage?: boolean;
  readonly record: StoredFile;
  /** The instance's shared test collection, or null until it is created (once, by the first run). */
  collectionId: bigint | null;
  /** Edition cap (0 = none), or null for a 1/1 only. */
  readonly editionCap: number | null;
  readonly extras?: WorkExtras | undefined;
  /** Credited collaborators; each must accept the package before the sale can start. */
  readonly collaborators?: readonly Collaborator[] | undefined;
  /** The artist's ID in Accounts, read from the chain (an address's own number only for a new account). */
  artistId?: bigint;
  primaryFileId?: Hex;
  recordFileId?: Hex;
  item?: PackageItem;
  mediaList?: MediaFile[];
  itemHash?: Hex;
  packageRoot?: Hex;
  /** The item's Merkle proof in a package of several works; empty for a package of one. */
  proof?: readonly Hex[];
  tokenId?: bigint;
  /** Signatures kept after a failed send, so "Continue" does not ask the wallet again. */
  heldAcceptance?: { readonly packageRoot: Hex; readonly acceptance: PartyAcceptance; readonly signature: Hex };
  heldMove?: { readonly move: MoveToStream; readonly signature: Hex };
  /** The 30-day start signed for "let anyone start the sale", kept so "Continue" does not ask again. */
  heldShelf?: { readonly move: MoveToStream; readonly signature: Hex };
}

/** Signatures expire an hour after the chain's latest block. */
const SIGNATURE_LIFETIME_S = 3_600;
/** Move nonces are read 32 at a time (one multicall) from 0 up to this bound. */
const MOVE_NONCE_BATCH = 32n;
const MAX_MOVE_NONCE = 1_024n;

export function gate(): Address {
  const address = getStreamInstance().addresses.openGate;
  if (!address) throw new CreateRunError("gateClosed", "this instance has no open gate");
  return address;
}

function assertArtist(context: CuratedWorkContext, account: Address): void {
  assertRunWallet(context.artist, account);
}

async function ensureArtistId(context: CuratedWorkContext): Promise<bigint> {
  context.artistId ??= await artistIdFor(context.artist);
  return context.artistId;
}

/**
 * Every curated work on a test instance goes into one shared collection,
 * because collections belong to the network. It is found by this name, and
 * created through the gate only by the first run on an instance.
 */
const SHARED_COLLECTION_NAME = "6529 Stream test works";

/** The shared test collection's ID, or null if nobody has created it yet. Reads the chain, so a reload or lost receipt finds it. */
async function findSharedCollection(): Promise<bigint | null> {
  const client = getStreamClient();
  const instance = getStreamInstance();
  const stream = instance.addresses.stream;
  if (instance.sharedCollectionId !== undefined) {
    const pinned = await client.readContract({ address: stream, abi: streamAbi, functionName: "collectionOf", args: [instance.sharedCollectionId] });
    if (pinned.name === SHARED_COLLECTION_NAME) return instance.sharedCollectionId;
  }
  const count = await client.readContract({ address: stream, abi: streamAbi, functionName: "collectionCount" });
  const ids: bigint[] = [];
  for (let id = count; id >= 1n; id--) ids.push(id);
  const collections = await Promise.all(
    ids.map((id) => client.readContract({ address: stream, abi: streamAbi, functionName: "collectionOf", args: [id] }))
  );
  // IDs are newest first; the oldest match wins if two were ever created at the same moment.
  const matches = ids.filter((_id, at) => collections[at]!.name === SHARED_COLLECTION_NAME);
  return matches.at(-1) ?? null;
}

/**
 * The token minted from an image, or 0n, and the item hash it was minted from: null if that read
 * fails, as it does for a burned token.
 */
async function mintedFromContent(contentHash: Hex): Promise<{ tokenId: bigint; itemHash: Hex | null }> {
  const client = getStreamClient();
  const stream = getStreamInstance().addresses.stream;
  const tokenId = await client.readContract({ address: stream, abi: streamAbi, functionName: "tokenOfContent", args: [contentHash] });
  if (tokenId === 0n) return { tokenId, itemHash: null };
  const itemHash = await client
    .readContract({ address: stream, abi: streamAbi, functionName: "itemHashOf", args: [tokenId] })
    .catch(() => null);
  return { tokenId, itemHash };
}

interface CuratedPreflightArgs {
  readonly media: StoredFile;
  readonly record: StoredFile;
  readonly editionCap: number | null;
  readonly extras?: WorkExtras | undefined;
  readonly collaborators?: readonly Collaborator[] | undefined;
  readonly account: Address;
}

/**
 * Checks before any paid step: the gate still creates collections and approves
 * packages (the network can close it at once), and the image is not already a
 * work on this instance (a content hash mints once). An image already minted
 * passes only when it was minted from exactly the item this run builds (same
 * artist, collection, files and edition setting), so a resumed run can finish.
 */
export async function curatedPreflight(args: CuratedPreflightArgs): Promise<{ sharedCollectionId: bigint | null }> {
  const client = getStreamClient();
  const instance = getStreamInstance();
  // A fresh random root each time: a fixed one could be registered by anyone to make the probe fail.
  const probeRoot = toHex(crypto.getRandomValues(new Uint8Array(32)));
  const [evidenceHash, attestation] = await client.readContract({
    address: gate(),
    abi: openGateAbi,
    functionName: "attestationOf",
    args: [probeRoot],
  });
  const [collectionsOpen, packagesOpen] = await Promise.all([
    client
      .simulateContract({
        address: gate(),
        abi: openGateAbi,
        functionName: "createCollection",
        args: ["gate check", sha256(toBytes("gate check"))],
        account: args.account,
      })
      .then(() => true)
      .catch((error: unknown) => (isContractRevert(error) ? false : Promise.reject(error))),
    client
      .simulateContract({
        address: instance.addresses.packageRegistry,
        abi: packageRegistryAbi,
        functionName: "registerPackage",
        args: [probeRoot, evidenceHash, attestation],
        account: args.account,
      })
      .then(() => true)
      .catch((error: unknown) => (isContractRevert(error) ? false : Promise.reject(error))),
  ]);
  if (!collectionsOpen || !packagesOpen) throw new CreateRunError("gateClosed", "the test gate is closed");
  const [minted, sharedCollectionId] = await Promise.all([mintedFromContent(args.media.sha256), findSharedCollection()]);
  await checkCollaborators(args);
  // A burned work's image (itemHashOf fails) mints again only once released to this artist.
  const fresh = minted.tokenId === 0n || (minted.itemHash === null && (await releasedForRun(args, sharedCollectionId)));
  // On r10 the registry checks every item rule before anything is uploaded or signed (it needs the collection).
  if (sharedCollectionId !== null && instance.itemPreview && fresh) {
    const leadId = await artistIdFor(args.account);
    const item = buildItem(
      await curatedDraftOf({ ...args, artist: args.account, artistId: leadId, collectionId: sharedCollectionId })
    );
    await client.readContract({
      address: instance.addresses.packageRegistry,
      abi: packageRegistryAbi,
      functionName: "preview",
      args: [
        instance.addresses.stream,
        encodeStreamMint({ packageRoot: oneItemPackageRoot(itemHashOf(item)), item, proof: [], nonce: 0n, deadline: 0n, signature: "0x" }),
      ],
    });
  }
  if (fresh) return { sharedCollectionId };
  // An image already minted passes only when it was minted from this item (a resumed run),
  // which cannot happen before the shared collection exists.
  if (minted.itemHash === null || sharedCollectionId === null) {
    throw new CreateRunError("contentMinted", "this image is already a work on this instance");
  }
  const item = buildItem(
    await curatedDraftOf({
      artist: args.account,
      artistId: await artistIdFor(args.account),
      collectionId: sharedCollectionId,
      media: args.media,
      record: args.record,
      editionCap: args.editionCap,
      extras: args.extras,
      collaborators: args.collaborators,
    })
  );
  if (itemHashOf(item) !== minted.itemHash) {
    throw new CreateRunError("contentMinted", "this image is already a work on this instance");
  }
  return { sharedCollectionId };
}

/**
 * For curatedPreflight: true when the network released a burned work's image
 * to this run's artist and this run's item differs from the burned one; it
 * throws otherwise. Before the shared collection exists, this run's item is
 * not known yet, but it cannot be the burned item, whose collection already
 * exists.
 */
async function releasedForRun(args: CuratedPreflightArgs, sharedCollectionId: bigint | null): Promise<true> {
  const artistId = await artistIdFor(args.account);
  const itemHash =
    sharedCollectionId === null
      ? null
      : itemHashOf(buildItem(await curatedDraftOf({ ...args, artist: args.account, artistId, collectionId: sharedCollectionId })));
  await assertContentReleased({
    registry: "curated",
    token: getStreamInstance().addresses.stream,
    contentHash: args.media.sha256,
    artistId,
    itemHash,
  });
  return true;
}

/**
 * The collaborator rules, before any paid upload: no collaborator is the lead
 * or another wallet of the lead's account (the registry needs distinct artist
 * IDs), and the item's parties and payees pass itemProblems. The collection
 * does not change these rules, so a placeholder stands in for one not made yet.
 */
async function checkCollaborators(args: {
  readonly media: StoredFile;
  readonly record: StoredFile;
  readonly editionCap: number | null;
  readonly extras?: WorkExtras | undefined;
  readonly collaborators?: readonly Collaborator[] | undefined;
  readonly account: Address;
}): Promise<void> {
  if (!args.collaborators || args.collaborators.length === 0) return;
  const leadId = await artistIdFor(args.account);
  const ids = await Promise.all(args.collaborators.map((entry) => artistIdFor(entry.account)));
  if (ids.some((id) => id === leadId) || new Set(ids.map(String)).size !== ids.length) {
    throw new CreateRunError("invalidSplit", "a collaborator is the lead's account or listed twice");
  }
  const item = buildItem(
    await curatedDraftOf({
      artist: args.account,
      artistId: leadId,
      collectionId: 1n,
      media: args.media,
      record: args.record,
      editionCap: args.editionCap,
      extras: args.extras,
      collaborators: args.collaborators,
    })
  );
  if (itemProblems(item).length > 0) throw new CreateRunError("invalidSplit", itemProblems(item).map((problem) => problem.rule).join(", "));
}

/** The draft of a run's item, from what the page shows (pure, except the CC0 text file ID read). */
export async function curatedDraftOf(args: {
  readonly artist: Address;
  readonly artistId: bigint;
  readonly collectionId: bigint;
  readonly media: StoredFile;
  readonly record: StoredFile;
  readonly editionCap: number | null;
  readonly extras?: WorkExtras | undefined;
  readonly collaborators?: readonly Collaborator[] | undefined;
}) {
  return {
    ...splitDraft(args.artistId, args.collaborators),
    artist: args.artist,
    artistId: args.artistId,
    collectionId: args.collectionId,
    contentHash: args.media.sha256,
    primaryFileId: fileIdOf(args.media),
    recordFileId: fileIdOf(args.record),
    cc0TextFileId: await cc0TextFileId(),
    ...extrasDraft(args.extras),
    edition: args.editionCap === null ? undefined : { maxCount: args.editionCap },
  };
}

/** Uses the shared test collection, creating it through the gate only if nobody has yet. */
export async function ensureCollection(context: CuratedWorkContext, io: CreateIo): Promise<boolean> {
  assertArtist(context, io.account);
  if (context.collectionId !== null) return false;
  // Read the chain again: another run (or this one, before a lost receipt or a reload) may have made it.
  const existing = await findSharedCollection();
  if (existing !== null) {
    context.collectionId = existing;
    return false;
  }
  const receipt = await io.send(
    streamTx({
      address: gate(),
      abi: openGateAbi,
      functionName: "createCollection",
      // The gate records this as the hash of a metadata document; the test pages have none,
      // so it is the name's hash (not read on chain).
      args: [SHARED_COLLECTION_NAME, keccak256(toBytes(SHARED_COLLECTION_NAME))],
    })
  );
  const stream = getStreamInstance().addresses.stream;
  const created = parseEventLogs({ abi: streamAbi, logs: receipt.logs, eventName: "CollectionCreated" }).find((log) =>
    sameAddress(log.address, stream)
  );
  if (!created) throw new CreateRunError("failed", "no CollectionCreated");
  context.collectionId = created.args.collectionId;
  return true;
}

/**
 * The work's item, item hash and package root. They are built here from what
 * the page shows; the gate's helper must give the same answer, so the wallet
 * never signs a hash that only an RPC supplied.
 */
async function prepareCuratedItem(context: CuratedWorkContext) {
  if (context.collectionId === null) throw new CreateRunError("failed", "no collection yet");
  const draft = await curatedDraftOf({
    artist: context.artist,
    artistId: await ensureArtistId(context),
    collectionId: context.collectionId,
    media: context.media,
    record: context.record,
    editionCap: context.editionCap,
    extras: context.extras,
    collaborators: context.collaborators,
  });
  context.primaryFileId ??= draft.primaryFileId;
  context.recordFileId ??= draft.recordFileId;
  const item = buildItem(draft);
  // The party and payee rules, before anything is approved or signed.
  if (itemProblems(item).length > 0) throw new CreateRunError("invalidSplit", itemProblems(item).map((problem) => problem.rule).join(", "));
  const itemHash = itemHashOf(item);
  const packageRoot = oneItemPackageRoot(itemHash);
  const [gateItemHash, gateRoot] = await getStreamClient().readContract({
    address: gate(),
    abi: openGateAbi,
    functionName: "oneItemPackage",
    args: [item],
  });
  if (gateItemHash !== itemHash || gateRoot !== packageRoot) {
    throw new CreateRunError("digestMismatch", "the gate's item hash differs from the page's");
  }
  // Every item rule the start would apply, checked now, before anyone approves or signs.
  // A refusal throws the contract's named error.
  if (getStreamInstance().itemPreview) {
    await getStreamClient().readContract({
      address: getStreamInstance().addresses.packageRegistry,
      abi: packageRegistryAbi,
      functionName: "preview",
      args: [
        getStreamInstance().addresses.stream,
        encodeStreamMint({ packageRoot, item, proof: [], nonce: 0n, deadline: 0n, signature: "0x" }),
      ],
    });
  }
  context.item = item;
  context.mediaList = mediaListOf(draft);
  context.itemHash = itemHash;
  context.packageRoot = packageRoot;
  return { item, mediaList: context.mediaList, itemHash, packageRoot };
}

export async function ensurePrepared(context: CuratedWorkContext, account: Address) {
  assertArtist(context, account);
  if (context.item && context.mediaList && context.itemHash && context.packageRoot) {
    return { item: context.item, mediaList: context.mediaList, itemHash: context.itemHash, packageRoot: context.packageRoot };
  }
  return prepareCuratedItem(context);
}

/** Whether a package root is registered and approved; throws if it was revoked. */
export async function packageApproved(packageRoot: Hex): Promise<boolean> {
  return requireApproved(await packageStatus(packageRoot));
}

async function packageStatus(packageRoot: Hex): Promise<number> {
  const [status] = await getStreamClient().readContract({
    address: getStreamInstance().addresses.packageRegistry,
    abi: packageRegistryAbi,
    functionName: "packageOf",
    args: [packageRoot],
  });
  return status;
}

function requireApproved(status: number): boolean {
  if (status === PACKAGE_STATUS.APPROVED) return true;
  if (status !== PACKAGE_STATUS.NONE) throw new CreateRunError("packageRevoked", "this package was revoked");
  return false;
}

/** Where a kept acceptance lives: a run's context, or a collaborator's acceptance state. */
export interface AcceptanceHolder {
  heldAcceptance?: { readonly packageRoot: Hex; readonly acceptance: PartyAcceptance; readonly signature: Hex };
}

/**
 * Any party (the lead or a collaborator) accepts a package root: one
 * signature, then the transaction. False when this wallet already accepted.
 */
export async function acceptPackageRoot(holder: AcceptanceHolder, packageRoot: Hex, io: SigningIo): Promise<boolean> {
  const client = getStreamClient();
  const registry = getStreamInstance().addresses.packageRegistry;
  const accepted = await client.readContract({
    address: registry,
    abi: packageRegistryAbi,
    functionName: "acceptedAs",
    args: [packageRoot, io.account],
  });
  if (accepted !== 0n) return false;
  const { acceptance, signature } = await acceptanceSignature(holder, io, packageRoot);
  // Kept until the send succeeds, so a rejected or lost send reuses it; dropped if the contract refuses it.
  holder.heldAcceptance = { packageRoot, acceptance, signature };
  await sendWithKeptSignature(
    () =>
      io.send(
        streamTx({
          address: registry,
          abi: packageRegistryAbi,
          functionName: "acceptPackage",
          args: [packageRoot, acceptance, walletProof(io.account, signature)],
        })
      ),
    () => delete holder.heldAcceptance
  );
  delete holder.heldAcceptance;
  return true;
}

/** The acceptance kept from an earlier try while it is still usable, else a new signature. */
export async function acceptanceSignature(holder: AcceptanceHolder, io: SigningIo, packageRoot: Hex) {
  const held = holder.heldAcceptance;
  if (
    held?.packageRoot === packageRoot &&
    sameAddress(held.acceptance.account, io.account) &&
    (await deadlineStillUsable(held.acceptance.deadline))
  ) {
    return held;
  }
  const client = getStreamClient();
  const registry = getStreamInstance().addresses.packageRegistry;
  const acceptance: PartyAcceptance = {
    account: io.account,
    ...(await profileFieldsOf(io.account)),
    deadline: await chainDeadline(SIGNATURE_LIFETIME_S),
  };
  const typedData = packageAcceptanceTypedData(streamSigningDomains().packageRegistry, packageRoot, acceptance);
  const expected = await client.readContract({
    address: registry,
    abi: packageRegistryAbi,
    functionName: "acceptanceDigest",
    args: [packageRoot, acceptance],
  });
  if (hashTypedData(typedData) !== expected) {
    throw new CreateRunError("digestMismatch", "PackageAcceptance typed data does not match the contract");
  }
  const signature = await io.signTypedData(typedData);
  await assertSignedBy({ ...typedData, signature } as never, io.account);
  return { acceptance, signature };
}

/**
 * The artist's first unused move nonce, read 32 at a time. `reserved` holds
 * nonces of moves signed in this run and not sent yet (a package of several
 * works signs one move per work before any is used).
 */
export async function nextMoveNonce(artistId: bigint, reserved: ReadonlySet<bigint> = new Set()): Promise<bigint> {
  const client = getStreamClient();
  const registry = getStreamInstance().addresses.packageRegistry;
  for (let start = 0n; start < MAX_MOVE_NONCE; start += MOVE_NONCE_BATCH) {
    const nonces = Array.from({ length: Number(MOVE_NONCE_BATCH) }, (_unused, index) => start + BigInt(index));
    const used = await Promise.all(
      nonces.map((nonce) =>
        client.readContract({ address: registry, abi: packageRegistryAbi, functionName: "isMoveNonceUsed", args: [artistId, nonce] })
      )
    );
    const free = nonces.find((nonce, index) => !used[index] && !reserved.has(nonce));
    if (free !== undefined) return free;
  }
  throw new CreateRunError("noNonce", "no unused move nonce");
}

/**
 * The token already minted from this run's item, or 0. A token minted from the
 * same image but another item (another artist, collection or title) is someone
 * else's work: that stops the run instead of being adopted. A burned work's
 * image released to this artist counts as not minted (see mintedTokenFromItem).
 */
export async function mintedTokenOf(context: CuratedWorkContext, item: PackageItem): Promise<bigint> {
  return mintedTokenFromItem({
    token: getStreamInstance().addresses.stream,
    item,
    artistId: context.artistId ?? (await artistIdFor(context.artist)),
  });
}

/** The artist signs the move; the starter then mints the work into the auction and opens its record. */
export async function startCuratedSale(context: CuratedWorkContext, io: SigningIo): Promise<boolean> {
  const { item, mediaList, itemHash, packageRoot } = await ensurePrepared(context, io.account);
  const minted = await mintedTokenOf(context, item);
  if (minted > 0n) {
    await confirmStart(context, getStreamInstance().addresses.stream, itemHash, minted);
    context.tokenId = minted;
    return false;
  }
  const instance = getStreamInstance();
  const artistId = await ensureArtistId(context);
  const { move, signature } = await moveSignature(context, io, { artistId, packageRoot, itemHash });
  context.heldMove = { move, signature };
  const request = encodeStreamMint({
    packageRoot,
    item,
    proof: context.proof ?? [],
    nonce: move.nonce,
    deadline: move.deadline,
    signature: walletProof(io.account, signature),
  });
  const callId = "start:0";
  const send = startSender(io, instance.addresses.stream, [{ context, callId, itemHash }]);
  const receipt = await sendWithKeptSignature(
    () =>
      send(
        streamTx({
          address: instance.addresses.saleStarter,
          abi: saleStarterAbi,
          functionName: "start",
          args: [instance.addresses.englishAuction, instance.addresses.stream, request, mediaList],
        }),
        [callId]
      ),
    () => delete context.heldMove
  );
  delete context.heldMove;
  const tokenId = tokenIdFromStart(receipt, instance.addresses.stream);
  if (tokenId === null) throw new CreateRunError("failed", "no SaleStarted");
  await confirmStart(context, instance.addresses.stream, itemHash, tokenId);
  context.tokenId = tokenId;
  return true;
}

/**
 * The move signature kept from an earlier try, while it is for this item, its
 * nonce is still unused and its deadline still usable; else a new signature.
 */
export async function moveSignature(
  context: CuratedWorkContext,
  io: SigningIo,
  work: { readonly artistId: bigint; readonly packageRoot: Hex; readonly itemHash: Hex },
  reserved: ReadonlySet<bigint> = new Set()
) {
  const { artistId, packageRoot, itemHash } = work;
  const client = getStreamClient();
  const registry = getStreamInstance().addresses.packageRegistry;
  const held = context.heldMove;
  if (held?.move.packageRoot === packageRoot && held.move.itemHash === itemHash) {
    const [nonceUsed, usable] = await Promise.all([
      client.readContract({ address: registry, abi: packageRegistryAbi, functionName: "isMoveNonceUsed", args: [artistId, held.move.nonce] }),
      deadlineStillUsable(held.move.deadline),
    ]);
    if (!nonceUsed && usable) return held;
  }
  const nonce = await nextMoveNonce(artistId, reserved);
  const move: MoveToStream = { packageRoot, itemHash, nonce, deadline: await chainDeadline(SIGNATURE_LIFETIME_S) };
  const typedData = moveToStreamTypedData(streamSigningDomains().packageRegistry, move);
  const expected = await client.readContract({
    address: registry,
    abi: packageRegistryAbi,
    functionName: "moveDigest",
    args: [packageRoot, itemHash, nonce, move.deadline],
  });
  if (hashTypedData(typedData) !== expected) {
    throw new CreateRunError("digestMismatch", "MoveToStream typed data does not match the contract");
  }
  const signature = await io.signTypedData(typedData);
  await assertSignedBy({ ...typedData, signature } as never, io.account);
  return { move, signature };
}

async function ensureCuratedStarted(context: CuratedWorkContext, account: Address) {
  const prepared = await ensurePrepared(context, account);
  if (context.tokenId === undefined) {
    const minted = await mintedTokenOf(context, prepared.item);
    if (minted === 0n) throw new CreateRunError("notStarted", "the sale has not started");
    context.tokenId = minted;
  }
  return { ...prepared, tokenId: context.tokenId };
}

/** Opens the edition sale beside the 1/1 (edition masters only). Anyone may send it. */
export async function openCuratedEdition(context: CuratedWorkContext, io: CreateIo): Promise<boolean> {
  if (context.editionCap === null) return false;
  const { item, mediaList, packageRoot, tokenId } = await ensureCuratedStarted(context, io.account);
  const instance = getStreamInstance();
  const saleId = saleIdOf(instance.addresses.streamEditions, tokenId);
  if (await editionSaleExists(instance.addresses.editionAuction, saleId)) return false;
  await io.send(
    streamTx({
      address: instance.addresses.editionAuction,
      abi: editionAuctionAbi,
      functionName: "open",
      args: [
        instance.addresses.streamEditions,
        tokenId,
        encodeEditionOpenData({ item, media: mediaList, packageRoot, proof: context.proof ?? [] }, true),
      ],
    })
  );
  return true;
}

function readFacts(tokenId: bigint) {
  const instance = getStreamInstance();
  return getStreamClient().readContract({
    address: instance.addresses.workFacts,
    abi: workFactsAbi,
    functionName: "factsOf",
    args: [instance.addresses.stream, tokenId],
  });
}

/**
 * The starter opened the record; this marks the media complete on chain so wallets show the art.
 * Art stored on IPFS is only registered on chain and can never be marked complete, so the mark is
 * sent only when the contract would take it.
 */
export async function completeCuratedRecord(context: CuratedWorkContext, io: CreateIo): Promise<boolean> {
  const { item, mediaList, tokenId } = await ensureCuratedStarted(context, io.account);
  const instance = getStreamInstance();
  let sent = false;
  if (!(await readFacts(tokenId)).opened) {
    await io.send(
      streamTx({
        address: instance.addresses.workFacts,
        abi: workFactsAbi,
        functionName: "open",
        args: [instance.addresses.stream, tokenId, item, mediaList],
      })
    );
    sent = true;
  }
  if (context.artUri) return sent;
  // Read again: someone may have completed it in between.
  const completable =
    !(await readFacts(tokenId)).onChainComplete &&
    (await getStreamClient()
      .simulateContract({
        address: instance.addresses.workFacts,
        abi: workFactsAbi,
        functionName: "markOnChainComplete",
        args: [instance.addresses.stream, tokenId],
        account: io.account,
      })
      .then(() => true)
      .catch(async (error: unknown) => {
        if (!isContractRevert(error)) throw error;
        const latest = await readFacts(tokenId);
        if (latest.onChainComplete) return false;
        const primary = mediaList[0];
        if (context.fromStoredPackage && latest.opened && primary && !(await mediaStored(primary.fileId))) return false;
        throw error;
      }));
  if (completable) {
    await io.send(
      streamTx({
        address: instance.addresses.workFacts,
        abi: workFactsAbi,
        functionName: "markOnChainComplete",
        args: [instance.addresses.stream, tokenId],
      })
    );
    sent = true;
  }
  return sent;
}
