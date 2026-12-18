import {
  canonicalPayees,
  CURRENCY_ETH,
  decodeIndependentMint as sdkDecodeIndependentMint,
  decodeStartCalldata,
  decodeStreamMintRequest,
  DENOMINATOR,
  encodeCuratedEditionOpen,
  encodeIndependentEditionOpen,
  encodeIndependentMint as sdkEncodeIndependentMint,
  encodeStreamMintRequest,
  FILE_ROLE,
  ITEM_KIND,
  itemHash,
  itemLeaf,
  mediaHash,
  mediaMatchesItem as sdkMediaMatchesItem,
  PARTY_ROLE,
  SALE_KIND,
  SEED_POLICY,
  ZERO_HASH,
  type MediaFile,
  type PackageItem,
  type Payee,
} from "@6529-collections/stream-sdk";
import { decodeFunctionData, multicall3Abi, type Address, type Hex } from "viem";

import { streamProtocol } from "./instances";

export type { MediaFile, PackageItem } from "@6529-collections/stream-sdk";

/**
 * A work's package item and media list, built and encoded with the Stream
 * SDK under the current instance's protocol strings. The item draft is the
 * create flow's own (see buildItem).
 */
interface WorkDraft {
  /** The artist (lead party). */
  readonly artist: Address;
  /**
   * The artist's ID in Accounts. Defaults to the address as a number, which is
   * the ID a new account gets; an account whose root was replaced keeps its old ID.
   */
  readonly artistId?: bigint | undefined;
  readonly collectionId: bigint;
  /** SHA-256 of the primary media file. */
  readonly contentHash: Hex;
  readonly primaryFileId: Hex;
  readonly recordFileId: Hex;
  readonly cc0TextFileId: Hex;
  /** Another license than CC0: its SPDX ID and the stored file of its text. CC0 when undefined. */
  readonly license?: { readonly spdxId: string; readonly textFileId: Hex } | undefined;
  /** A small preview image the on-chain renderer can inline, listed after the primary file. */
  readonly preview?: { readonly fileId: Hex; readonly sha256: Hex } | undefined;
  /** Edition terms: undefined for a 1/1 only; maxCount 0 means no cap. */
  readonly edition?: { readonly maxCount: number } | undefined;
  /** Credited collaborators after the lead artist; each must accept the package too. */
  readonly collaborators?: readonly Address[] | undefined;
  /** The payees of the artist portion; by default everything to the artist's account. */
  readonly payees?: readonly Payee[] | undefined;
}

export function mediaListOf(draft: WorkDraft): MediaFile[] {
  const media: MediaFile[] = [
    {
      fileId: draft.primaryFileId,
      sha256Hash: draft.contentHash,
      role: FILE_ROLE.PRIMARY,
    },
  ];
  if (draft.preview) media.push({ fileId: draft.preview.fileId, sha256Hash: draft.preview.sha256, role: FILE_ROLE.PREVIEW });
  return media;
}

export function mediaHashOf(media: readonly MediaFile[]): Hex {
  return mediaHash(streamProtocol(), media);
}

/**
 * The package item a Stream or Independent Stream work is minted from. The
 * SDK's `buildItem` throws on the first broken item rule; the create flow
 * builds the item first and then names every broken rule (itemProblems), so
 * it keeps its own builder over the SDK's constants and payee order.
 */
export function buildItem(draft: WorkDraft): PackageItem {
  const media = mediaListOf(draft);
  return {
    kind: draft.edition ? ITEM_KIND.EDITION_MASTER : ITEM_KIND.ORIGINAL,
    collectionId: draft.collectionId,
    contentHash: draft.contentHash,
    mediaHash: mediaHashOf(media),
    recordFileId: draft.recordFileId,
    parties: [
      { account: draft.artist, role: PARTY_ROLE.ARTIST },
      ...(draft.collaborators ?? []).map((account) => ({ account, role: PARTY_ROLE.COLLABORATOR })),
    ],
    payees: canonicalPayees(
      draft.payees ?? [
        {
          artistId: draft.artistId ?? BigInt(draft.artist),
          account: CURRENCY_ETH,
          share: DENOMINATOR,
        },
      ]
    ),
    license: draft.license ?? { spdxId: "CC0-1.0", textFileId: draft.cc0TextFileId },
    seedPolicy: SEED_POLICY.NONE,
    seed: ZERO_HASH,
    sale: { saleKind: SALE_KIND.ENGLISH_AUCTION, currency: CURRENCY_ETH, params: "0x" },
    edition: draft.edition
      ? {
          maxCount: draft.edition.maxCount,
          currency: CURRENCY_ETH,
          saleKind: SALE_KIND.UNIFORM_AUCTION,
          params: "0x",
        }
      : { maxCount: 0, currency: CURRENCY_ETH, saleKind: ZERO_HASH, params: "0x" },
  };
}

/** A one-item package's root is the leaf of its only item (`itemLeaf`). */
export function oneItemPackageRoot(hash: Hex): Hex {
  return itemLeaf(hash);
}

/** An item's hash under the current instance's protocol strings. */
export function itemHashOf(item: PackageItem): Hex {
  return itemHash(streamProtocol(), item);
}

/** The request an Independent Stream start sends. */
export function encodeIndependentMint(item: PackageItem, media: readonly MediaFile[], consents: readonly Hex[] = []): Hex {
  return sdkEncodeIndependentMint({ item, media, consents });
}

/** What a curated start carries, with the artist's signed move. */
export function encodeStreamMint(args: {
  readonly packageRoot: Hex;
  readonly item: PackageItem;
  readonly proof: readonly Hex[];
  readonly nonce: bigint;
  readonly deadline: bigint;
  /** The wallet's 20 bytes followed by its 65-byte signature. */
  readonly signature: Hex;
}): Hex {
  return encodeStreamMintRequest({
    packageRoot: args.packageRoot,
    item: args.item,
    proof: args.proof,
    move: { nonce: args.nonce, deadline: args.deadline, signature: args.signature },
  });
}

/**
 * Whether a media list is the one an item commits to: it hashes to the item's
 * mediaHash (the SDK's check), and its first (primary) file is the item's
 * content. A stored file that pairs an item with another media list is
 * refused, so the picture shown is the work signed for.
 */
export function mediaMatchesItem(item: PackageItem, media: readonly MediaFile[]): boolean {
  return media.length > 0 && sdkMediaMatchesItem(streamProtocol(), item, media) && media[0]!.sha256Hash === item.contentHash;
}

/** A curated start request, decoded, or null. */
export function decodeStreamMint(request: Hex): { packageRoot: Hex; item: PackageItem; nonce: bigint; deadline: bigint } | null {
  const mint = decodeStreamMintRequest(request);
  return mint ? { packageRoot: mint.packageRoot, item: mint.item, nonce: mint.move.nonce, deadline: mint.move.deadline } : null;
}

/** An Independent Stream start request, decoded, or null. */
export function decodeIndependentMint(request: Hex): { item: PackageItem; media: readonly MediaFile[] } | null {
  const mint = sdkDecodeIndependentMint(request);
  return mint ? { item: mint.item, media: mint.media } : null;
}

/** How a work was minted: its item and media, and for a curated work its package root and proof. */
export interface StartedWork {
  readonly item: PackageItem;
  readonly media: readonly MediaFile[];
  /** Curated only: the package root and the item's Merkle proof the start carried. */
  readonly packageRoot?: Hex | undefined;
  readonly proof?: readonly Hex[] | undefined;
}

/** Match a decoded start to the token's stored item and its committed media. */
export function matchingStart(starts: readonly StartedWork[], stored: Hex, curated: boolean): StartedWork | null {
  return starts.find(({ item, media }) => {
    if (itemHashOf(item) !== stored) return false;
    // Direct curated auction starts omit the media list.
    return media.length === 0 ? curated : mediaMatchesItem(item, media);
  }) ?? null;
}

/**
 * Edition `open` data: the item alone for Independent Stream; for 6529 Stream
 * the item with the root and proof of the package it was minted from. In a
 * one-item package the root is the item's leaf and the proof is empty.
 */
export function encodeEditionOpenData(started: StartedWork, curated: boolean): Hex {
  if (!curated) return encodeIndependentEditionOpen(started.item);
  if (!started.packageRoot) throw new Error("curated edition needs its package root");
  return encodeCuratedEditionOpen(started.item, started.packageRoot, started.proof ?? []);
}

/**
 * Reads how a work was minted out of the calldata of the transaction that
 * started its first sale (EnglishAuction.start / startWithBid, or
 * SaleStarter.start), with the SDK's `decodeStartCalldata`. `curated` says
 * which request the token takes: a request of the other kind answers null.
 * A curated start without a media list (a direct EnglishAuction.start) gives
 * an empty one. Returns null for any other call.
 */
export function itemFromStartCalldata(input: Hex, curated: boolean): StartedWork | null {
  const start = decodeStartCalldata(input);
  if (!start || (start.packageRoot !== null) !== curated) return null;
  if (!curated) return { item: start.item, media: start.media ?? [] };
  return { item: start.item, media: start.media ?? [], packageRoot: start.packageRoot ?? undefined, proof: start.proof ?? [] };
}

/**
 * Every start a transaction made: the one of a direct start, or each start
 * inside a Multicall3 `aggregate3` batch (the create pages send a run's calls
 * that way, and a package of several works starts several sales at once).
 */
export function startsFromCalldata(input: Hex, curated: boolean): StartedWork[] {
  const direct = itemFromStartCalldata(input, curated);
  if (direct) return [direct];
  let calls: readonly { readonly callData: Hex }[];
  try {
    const decoded = decodeFunctionData({ abi: multicall3Abi, data: input });
    if (decoded.functionName !== "aggregate3") return [];
    calls = decoded.args[0];
  } catch {
    return [];
  }
  return calls.flatMap((call) => {
    const started = itemFromStartCalldata(call.callData, curated);
    return started ? [started] : [];
  });
}
