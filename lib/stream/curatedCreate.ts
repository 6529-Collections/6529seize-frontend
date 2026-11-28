import {
  BaseError,
  ContractFunctionRevertedError,
  zeroAddress,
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
  accountsAbi,
  editionAuctionAbi,
  openGateAbi,
  packageRegistryAbi,
  saleStarterAbi,
  streamAbi,
  workFactsAbi,
} from "./abis";
import { artistIdFor } from "./accounts";
import { chainDeadline, deadlineStillUsable } from "./chainTime";
import { getStreamClient } from "./client";
import { toStoredFile, type StoredFile } from "./content";
import { cc0TextFileId, extrasDraft, fileIdOf, storeFile, tokenIdFromStart, type CreateIo, type SigningIo, type WorkExtras } from "./create";
import { encodePackageFile, PACKAGE_FILE_MIME } from "./packageFile";
import { CURATED_START_FILE_MIME, encodeCuratedStartFile } from "./startFile";
import { assertRunWallet, assertSignedBy, CreateRunError, sendWithKeptSignature } from "./createErrors";
import { SHARE_DENOMINATOR, itemProblems } from "./collaborators";
import { acceptanceTypedData, moveTypedData, type PackageAcceptance } from "./curatedSigning";
import { profileDocHashOf, profileIdOf, walletProof } from "./independent";
import { getStreamInstance } from "./instances";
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
import { editionSaleExists, saleIdOf } from "./reads";
import { sameAddress } from "./state";
import { streamTx } from "./streamTx";

/**
 * The curated 6529 Stream path on a test instance with an open gate
 * (SepoliaOpenGate, r9 on): anyone creates a collection and registers a
 * package, the artist accepts it and signs the move, and anyone starts the
 * sale. Every step first reads the chain and skips what is done already, so a
 * run resumes after a failure, a lost receipt or (for a new collection) a
 * reload. See 6529-works `script/sepolia/open-gate.md` for the call sequence.
 */
export interface CuratedWorkContext {
  /** The wallet the run was started with. Every step refuses another account. */
  readonly artist: Address;
  readonly media: StoredFile;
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
  tokenId?: bigint;
  /** Signatures kept after a failed send, so "Continue" does not ask the wallet again. */
  heldAcceptance?: { readonly packageRoot: Hex; readonly acceptance: PackageAcceptance; readonly signature: Hex };
  heldMove?: { readonly move: MoveToStream; readonly signature: Hex };
}

interface MoveToStream {
  readonly packageRoot: Hex;
  readonly itemHash: Hex;
  readonly nonce: bigint;
  readonly deadline: bigint;
}

/** Signatures expire an hour after the chain's latest block. */
const SIGNATURE_LIFETIME_S = 3_600;
/** Move nonces are read 32 at a time (one multicall) from 0 up to this bound. */
const MOVE_NONCE_BATCH = 32n;
const MAX_MOVE_NONCE = 1_024n;

function gate(): Address {
  const address = getStreamInstance().addresses.openGate;
  if (!address) throw new CreateRunError("gateClosed", "this instance has no open gate");
  return address;
}

export function isRevert(error: unknown, name?: string): boolean {
  if (!(error instanceof BaseError)) return false;
  const revert = error.walk((cause) => cause instanceof ContractFunctionRevertedError);
  if (!(revert instanceof ContractFunctionRevertedError)) return false;
  return name === undefined || revert.data?.errorName === name;
}

function assertArtist(context: CuratedWorkContext, account: Address): void {
  assertRunWallet(context.artist, account);
}

async function ensureArtistId(context: CuratedWorkContext): Promise<bigint> {
  context.artistId ??= await artistIdFor(context.artist);
  return context.artistId;
}

/**
 * Every curated work on a test instance goes into one shared collection
 * (collections are a network matter, not the artist's). It is found by this
 * name, and created through the gate only by the first run on an instance.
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

/** The token minted from an image, or 0n; and the item hash it was minted from (null if that read fails, e.g. burned). */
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

/**
 * Checks before any paid step: the gate still creates collections and approves
 * packages (the network can close it at once), and the image is not already a
 * work on this instance (a content hash mints once). An image already minted
 * passes only when it was minted from exactly the item this run builds (same
 * artist, collection, files and edition setting), so a resumed run can finish.
 */
export async function curatedPreflight(args: {
  readonly media: StoredFile;
  readonly record: StoredFile;
  readonly editionCap: number | null;
  readonly extras?: WorkExtras | undefined;
  readonly collaborators?: readonly Collaborator[] | undefined;
  readonly account: Address;
}): Promise<{ sharedCollectionId: bigint | null }> {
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
      .catch((error: unknown) => (isRevert(error) ? false : Promise.reject(error))),
    client
      .simulateContract({
        address: instance.addresses.packageRegistry,
        abi: packageRegistryAbi,
        functionName: "registerPackage",
        args: [probeRoot, evidenceHash, attestation],
        account: args.account,
      })
      .then(() => true)
      .catch((error: unknown) => (isRevert(error) ? false : Promise.reject(error))),
  ]);
  if (!collectionsOpen || !packagesOpen) throw new CreateRunError("gateClosed", "the test gate is closed");
  const [minted, sharedCollectionId] = await Promise.all([mintedFromContent(args.media.sha256), findSharedCollection()]);
  await checkCollaborators(args);
  // On r10 the registry checks every item rule before anything is uploaded or signed (it needs the collection).
  if (sharedCollectionId !== null && instance.itemPreview && minted.tokenId === 0n) {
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
  if (minted.tokenId === 0n) return { sharedCollectionId };
  // Already minted: only from this very item (a resumed run). Without the shared collection it cannot be.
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

/** A credited collaborator and its share of the artist portion (out of 100,000), paid at its address. */
export interface Collaborator {
  readonly account: Address;
  readonly share: number;
}

/**
 * The parties and payees for a work with collaborators: each collaborator is a
 * party paid at its address, the lead keeps the rest through its account.
 * Nothing extra for a work by one artist (the item builder's default).
 */
function splitDraft(leadArtistId: bigint, collaborators: readonly Collaborator[] | undefined) {
  if (!collaborators || collaborators.length === 0) return {};
  const taken = collaborators.reduce((sum, entry) => sum + entry.share, 0);
  if (taken >= SHARE_DENOMINATOR) throw new CreateRunError("invalidSplit", "the collaborators' shares leave the artist nothing");
  return {
    collaborators: collaborators.map((entry) => entry.account),
    payees: [
      ...collaborators.map((entry) => ({ artistId: 0n, account: entry.account, share: entry.share })),
      { artistId: leadArtistId, account: zeroAddress, share: SHARE_DENOMINATOR - taken },
    ],
  };
}

/** The draft of a run's item, from what the page shows (pure, except the CC0 text file ID read). */
async function curatedDraftOf(args: {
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

async function ensurePrepared(context: CuratedWorkContext, account: Address) {
  assertArtist(context, account);
  if (context.item && context.mediaList && context.itemHash && context.packageRoot) {
    return { item: context.item, mediaList: context.mediaList, itemHash: context.itemHash, packageRoot: context.packageRoot };
  }
  return prepareCuratedItem(context);
}

/** PackageRegistry statuses (`packageOf`): 0 none, 1 approved, 2 revoked (also when the signer's approvals were killed). */
const PACKAGE_STATUS = { NONE: 0, APPROVED: 1 } as const;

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

/** Registers the one-item package with the gate's attestation. Anyone may have done it first. */
export async function registerCuratedPackage(context: CuratedWorkContext, io: CreateIo): Promise<boolean> {
  const { packageRoot } = await ensurePrepared(context, io.account);
  if (requireApproved(await packageStatus(packageRoot))) return false;
  const [evidenceHash, attestation] = await getStreamClient().readContract({
    address: gate(),
    abi: openGateAbi,
    functionName: "attestationOf",
    args: [packageRoot],
  });
  try {
    await io.send(
      streamTx({
        address: getStreamInstance().addresses.packageRegistry,
        abi: packageRegistryAbi,
        functionName: "registerPackage",
        args: [packageRoot, evidenceHash, attestation],
      })
    );
  } catch (error) {
    // Someone registered the same root in between: done, if it is approved.
    if (isRevert(error, "PackageExists") && requireApproved(await packageStatus(packageRoot))) return false;
    throw error;
  }
  return true;
}

/** The profile fields an account repeats on every acceptance: stored ones if it has an account. */
async function profileFieldsOf(account: Address): Promise<{ profileId: Hex; profileDocHash: Hex }> {
  const client = getStreamClient();
  const accounts = getStreamInstance().addresses.accounts;
  const artistId = await client.readContract({ address: accounts, abi: accountsAbi, functionName: "artistIdOf", args: [account] });
  if (artistId === 0n) return { profileId: profileIdOf(account), profileDocHash: profileDocHashOf(account) };
  const [identity] = await client.readContract({ address: accounts, abi: accountsAbi, functionName: "artist", args: [artistId] });
  return { profileId: identity.profileId, profileDocHash: identity.profileDocHash };
}

/** The artist accepts the package: one signature, then the transaction. */
export async function acceptCuratedPackage(context: CuratedWorkContext, io: SigningIo): Promise<boolean> {
  const { packageRoot } = await ensurePrepared(context, io.account);
  return acceptPackageRoot(context, packageRoot, io);
}

/** Where a kept acceptance lives: a run's context, or a collaborator's acceptance state. */
export interface AcceptanceHolder {
  heldAcceptance?: { readonly packageRoot: Hex; readonly acceptance: PackageAcceptance; readonly signature: Hex };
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
async function acceptanceSignature(holder: AcceptanceHolder, io: SigningIo, packageRoot: Hex) {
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
  const acceptance: PackageAcceptance = {
    account: io.account,
    ...(await profileFieldsOf(io.account)),
    deadline: await chainDeadline(SIGNATURE_LIFETIME_S),
  };
  const typedData = acceptanceTypedData(registry, packageRoot, acceptance);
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

/** The artist's first unused move nonce, read 32 at a time. */
export async function nextMoveNonce(artistId: bigint): Promise<bigint> {
  const client = getStreamClient();
  const registry = getStreamInstance().addresses.packageRegistry;
  for (let start = 0n; start < MAX_MOVE_NONCE; start += MOVE_NONCE_BATCH) {
    const nonces = Array.from({ length: Number(MOVE_NONCE_BATCH) }, (_unused, index) => start + BigInt(index));
    const used = await Promise.all(
      nonces.map((nonce) =>
        client.readContract({ address: registry, abi: packageRegistryAbi, functionName: "isMoveNonceUsed", args: [artistId, nonce] })
      )
    );
    const free = used.indexOf(false);
    if (free !== -1) return nonces[free]!;
  }
  throw new CreateRunError("noNonce", "no unused move nonce");
}

/**
 * The token already minted from this run's item, or 0. A token minted from the
 * same image but another item (another artist, collection or title) is someone
 * else's work: that stops the run instead of being adopted.
 */
async function mintedTokenOf(context: CuratedWorkContext, itemHash: Hex): Promise<bigint> {
  const minted = await mintedFromContent(context.item?.contentHash ?? context.media.sha256);
  if (minted.tokenId === 0n) return 0n;
  if (minted.itemHash !== itemHash) throw new CreateRunError("contentMinted", "this image is already another work");
  return minted.tokenId;
}

/** The artist signs the move; the starter then mints the work into the auction and opens its record. */
export async function startCuratedSale(context: CuratedWorkContext, io: SigningIo): Promise<boolean> {
  const { item, mediaList, itemHash, packageRoot } = await ensurePrepared(context, io.account);
  const minted = await mintedTokenOf(context, itemHash);
  if (minted > 0n) {
    context.tokenId = minted;
    return false;
  }
  const instance = getStreamInstance();
  const artistId = await ensureArtistId(context);
  const { move, signature } = await moveSignature(context, io, artistId, packageRoot, itemHash);
  context.heldMove = { move, signature };
  const request = encodeStreamMint({
    packageRoot,
    item,
    proof: [],
    nonce: move.nonce,
    deadline: move.deadline,
    signature: walletProof(io.account, signature),
  });
  const receipt = await sendWithKeptSignature(
    () =>
      io.send(
        streamTx({
          address: instance.addresses.saleStarter,
          abi: saleStarterAbi,
          functionName: "start",
          args: [instance.addresses.englishAuction, instance.addresses.stream, request, mediaList],
        })
      ),
    () => delete context.heldMove
  );
  delete context.heldMove;
  const tokenId = tokenIdFromStart(receipt, instance.addresses.stream);
  if (tokenId === null) throw new CreateRunError("failed", "no SaleStarted");
  context.tokenId = tokenId;
  return true;
}

/**
 * The move signature kept from an earlier try, while it is for this item, its
 * nonce is still unused and its deadline still usable; else a new signature.
 */
async function moveSignature(context: CuratedWorkContext, io: SigningIo, artistId: bigint, packageRoot: Hex, itemHash: Hex) {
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
  const nonce = await nextMoveNonce(artistId);
  const move: MoveToStream = { packageRoot, itemHash, nonce, deadline: await chainDeadline(SIGNATURE_LIFETIME_S) };
  const typedData = moveTypedData(registry, move);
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
    const minted = await mintedTokenOf(context, prepared.itemHash);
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
        encodeEditionOpenData({ item, media: mediaList, packageRoot, proof: [] }, true),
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

/** The starter opened the record; this marks the media complete on chain so wallets show the art. */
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
  // Read again: someone may have completed it in between.
  if (!(await readFacts(tokenId)).onChainComplete) {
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

/**
 * For a work with collaborators: stores the item and its media list as a
 * public package file, so each collaborator's page can find and check it.
 * Skipped for a work by one artist, and when the same file is stored already.
 */
export async function publishPackageFile(context: CuratedWorkContext, io: CreateIo): Promise<boolean> {
  if (!context.collaborators || context.collaborators.length === 0) return false;
  const { item, mediaList, packageRoot } = await ensurePrepared(context, io.account);
  const file = await toStoredFile(encodePackageFile(packageRoot, item, mediaList), PACKAGE_FILE_MIME);
  return (await storeFile(file, io)).sent;
}

/**
 * Passes once every party has accepted the package; until then it stops the
 * run with a named reason (nothing is sent), and "Continue" checks again.
 */
export async function waitForCollaborators(context: CuratedWorkContext, io: CreateIo): Promise<boolean> {
  const { item, packageRoot } = await ensurePrepared(context, io.account);
  const accepted = await Promise.all(
    item.parties.map((party) =>
      getStreamClient().readContract({
        address: getStreamInstance().addresses.packageRegistry,
        abi: packageRegistryAbi,
        functionName: "acceptedAs",
        args: [packageRoot, party.account],
      })
    )
  );
  const waiting = accepted.filter((value) => value === 0n).length;
  if (waiting > 0) throw new CreateRunError("waitingForParties", `${waiting} parties have not accepted yet`);
  return false;
}

/**
 * A run rebuilt from a stored package, for the lead to start the sale from the
 * Activity page once every collaborator has accepted. Its files are on chain
 * already; only the item, media list and root are needed from here on.
 */
export function contextFromPackage(pkg: {
  readonly packageRoot: Hex;
  readonly item: PackageItem;
  readonly media: readonly MediaFile[];
  readonly itemHash: Hex;
}): CuratedWorkContext {
  return {
    artist: pkg.item.parties[0]!.account,
    // The stored files are not needed after the package exists; the content hash comes from the item.
    media: { sha256: pkg.item.contentHash } as StoredFile,
    record: {} as StoredFile,
    collectionId: pkg.item.collectionId,
    editionCap: pkg.item.kind === 1 ? pkg.item.edition.maxCount : null,
    item: pkg.item,
    mediaList: [...pkg.media],
    itemHash: pkg.itemHash,
    packageRoot: pkg.packageRoot,
  };
}

/** A shelved start stays valid this long: the artist signs once, anyone starts later. */
const SHELF_LIFETIME_S = 30 * 86_400;

/**
 * "Let anyone start the sale": instead of starting now, the artist signs the
 * move with a long deadline and a random high nonce (so later runs, which take
 * the first unused nonce, never spend it), and the signed start request is
 * stored as a public curated start file. Anyone can then start the sale with
 * one click (SaleStarter.start); the page checks it by simulating that call.
 */
export async function shelveCuratedStart(context: CuratedWorkContext, io: SigningIo): Promise<boolean> {
  const { item, mediaList, itemHash, packageRoot } = await ensurePrepared(context, io.account);
  if ((await mintedTokenOf(context, itemHash)) > 0n) return false;
  const instance = getStreamInstance();
  const client = getStreamClient();
  const nonce = (1n << 64n) + BigInt(toHex(crypto.getRandomValues(new Uint8Array(8))));
  const move: MoveToStream = { packageRoot, itemHash, nonce, deadline: await chainDeadline(SHELF_LIFETIME_S) };
  const typedData = moveTypedData(instance.addresses.packageRegistry, move);
  const expected = await client.readContract({
    address: instance.addresses.packageRegistry,
    abi: packageRegistryAbi,
    functionName: "moveDigest",
    args: [packageRoot, itemHash, nonce, move.deadline],
  });
  if (hashTypedData(typedData) !== expected) {
    throw new CreateRunError("digestMismatch", "MoveToStream typed data does not match the contract");
  }
  const signature = await io.signTypedData(typedData);
  await assertSignedBy({ ...typedData, signature } as never, io.account);
  const request = encodeStreamMint({ packageRoot, item, proof: [], nonce, deadline: move.deadline, signature: walletProof(io.account, signature) });
  // Stored only if the start would go through now.
  await client.simulateContract({
    address: instance.addresses.saleStarter,
    abi: saleStarterAbi,
    functionName: "start",
    args: [instance.addresses.englishAuction, instance.addresses.stream, request, mediaList],
    account: io.account,
  });
  const file = await toStoredFile(encodeCuratedStartFile(request, mediaList), CURATED_START_FILE_MIME);
  await storeFile(file, io);
  return true;
}
