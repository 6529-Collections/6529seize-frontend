import { englishAuctionAbi, saleStarterAbi, workFactsAbi } from "./abis";
import { getStreamInstance } from "./instances";
import {
  decodeAbiParameters,
  decodeFunctionData,
  encodeAbiParameters,
  keccak256,
  toBytes,
  type AbiParameterToPrimitiveType,
  type Address,
  type Hex,
} from "viem";


/** The contracts' constants, as WorksHashing / SaleKind / EconomicsTypes define them. */
/** The instance's hash prefixes (they differ between contract versions; see instances.ts). */
function packageItemDomain(): Hex {
  return keccak256(toBytes(getStreamInstance().naming.packageItemPrefix));
}
function mediaDomain(): Hex {
  return keccak256(toBytes(getStreamInstance().naming.mediaPrefix));
}
const SALE_KIND_ENGLISH = keccak256(toBytes("ENGLISH_AUCTION"));
const SALE_KIND_UNIFORM = keccak256(toBytes("UNIFORM_AUCTION"));
export const CURRENCY_ETH: Address = "0x0000000000000000000000000000000000000000";
export const ZERO_HASH: Hex =
  "0x0000000000000000000000000000000000000000000000000000000000000000";
/** Rates and shares are out of 100,000. */
const RATE_DENOMINATOR = 100_000;

export const ITEM_KIND = { ORIGINAL: 0, EDITION_MASTER: 1 } as const;
const PARTY_ROLE = { ARTIST: 0, COLLABORATOR: 1 } as const;
const FILE_ROLE = { PRIMARY: 0, PREVIEW: 1, AUXILIARY: 2 } as const;
const SEED_POLICY_NONE = 0;

const openFunction = workFactsAbi.find(
  (entry) => entry.type === "function" && entry.name === "open"
);
if (openFunction?.type !== "function") {
  throw new Error("StreamWorkFacts6529 ABI has no open function");
}
const ITEM_PARAM = openFunction.inputs[2];
const MEDIA_PARAM = openFunction.inputs[3];

export type PackageItem = AbiParameterToPrimitiveType<typeof ITEM_PARAM>;
export type MediaFile = AbiParameterToPrimitiveType<typeof MEDIA_PARAM>[number];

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

type Payee = PackageItem["payees"][number];

/**
 * Payees in the one order the contracts accept: strictly ascending by artist
 * ID, then by address (Splits, `PayeesNotCanonical`). The SDK's `canonicalPayees`.
 */
function canonicalPayees(payees: readonly Payee[]): Payee[] {
  const sorted = [...payees].sort((a, b) => {
    if (a.artistId !== b.artistId) return a.artistId < b.artistId ? -1 : 1;
    const [left, right] = [BigInt(a.account), BigInt(b.account)];
    if (left === right) return 0;
    return left < right ? -1 : 1;
  });
  sorted.forEach((payee, index) => {
    const previous = sorted[index - 1];
    if (previous?.artistId === payee.artistId && BigInt(previous.account) === BigInt(payee.account)) {
      throw new Error("the same payee is listed twice");
    }
  });
  return sorted;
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
  return keccak256(
    encodeAbiParameters([{ type: "bytes32" }, MEDIA_PARAM], [mediaDomain(), media])
  );
}

/** The package item a Stream or Independent Stream work is minted from. */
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
          share: RATE_DENOMINATOR,
        },
      ]
    ),
    license: draft.license ?? { spdxId: "CC0-1.0", textFileId: draft.cc0TextFileId },
    seedPolicy: SEED_POLICY_NONE,
    seed: ZERO_HASH,
    sale: { saleKind: SALE_KIND_ENGLISH, currency: CURRENCY_ETH, params: "0x" },
    edition: draft.edition
      ? {
          maxCount: draft.edition.maxCount,
          currency: CURRENCY_ETH,
          saleKind: SALE_KIND_UNIFORM,
          params: "0x",
        }
      : { maxCount: 0, currency: CURRENCY_ETH, saleKind: ZERO_HASH, params: "0x" },
  };
}

/** `WorksHashing.leaf`: a one-item package's root is the leaf of its only item. */
export function oneItemPackageRoot(itemHash: Hex): Hex {
  return keccak256(itemHash);
}

/** `WorksHashing.itemHash`. */
export function itemHashOf(item: PackageItem): Hex {
  return keccak256(
    encodeAbiParameters([{ type: "bytes32" }, ITEM_PARAM], [packageItemDomain(), item])
  );
}


const INDEPENDENT_MINT_PARAMS = [
  {
    type: "tuple",
    components: [
      ITEM_PARAM,
      { ...MEDIA_PARAM, name: "media" },
      { name: "consents", type: "bytes[]" },
    ],
  },
] as const;

/** `abi.encode(IIndependentStream.IndependentMint)`: the request an Independent Stream start sends. */
export function encodeIndependentMint(item: PackageItem, media: readonly MediaFile[], consents: readonly Hex[] = []): Hex {
  return encodeAbiParameters(INDEPENDENT_MINT_PARAMS, [
    { item, media, consents },
  ]);
}

const STREAM_MINT_PARAMS = [
  {
    type: "tuple",
    components: [
      { name: "packageRoot", type: "bytes32" },
      ITEM_PARAM,
      { name: "proof", type: "bytes32[]" },
      {
        name: "move",
        type: "tuple",
        components: [
          { name: "nonce", type: "uint256" },
          { name: "deadline", type: "uint64" },
          { name: "signature", type: "bytes" },
        ],
      },
    ],
  },
] as const;

/** `abi.encode(StreamMintRequest)`: what a curated start carries, with the artist's signed move. */
export function encodeStreamMint(args: {
  readonly packageRoot: Hex;
  readonly item: PackageItem;
  readonly proof: readonly Hex[];
  readonly nonce: bigint;
  readonly deadline: bigint;
  /** The wallet's 20 bytes followed by its 65-byte signature. */
  readonly signature: Hex;
}): Hex {
  return encodeAbiParameters(STREAM_MINT_PARAMS, [
    {
      packageRoot: args.packageRoot,
      item: args.item,
      proof: args.proof,
      move: { nonce: args.nonce, deadline: args.deadline, signature: args.signature },
    },
  ]);
}

/**
 * Whether a media list is the one an item commits to: its hash is the item's
 * mediaHash and its first (primary) file is the item's content. A stored file
 * that pairs an item with another media list is refused, so the picture shown
 * is the work signed for.
 */
export function mediaMatchesItem(item: PackageItem, media: readonly MediaFile[]): boolean {
  return media.length > 0 && mediaHashOf(media) === item.mediaHash && media[0]!.sha256Hash === item.contentHash;
}

/** Decodes `abi.encode(StreamMintRequest)` (a curated start request), or null. */
export function decodeStreamMint(request: Hex): { packageRoot: Hex; item: PackageItem; nonce: bigint; deadline: bigint } | null {
  try {
    const [mint] = decodeAbiParameters(STREAM_MINT_PARAMS, request);
    return { packageRoot: mint.packageRoot, item: mint.item, nonce: mint.move.nonce, deadline: mint.move.deadline };
  } catch {
    return null;
  }
}

/** Decodes `abi.encode(IIndependentStream.IndependentMint)`. */
export function decodeIndependentMint(
  request: Hex
): { item: PackageItem; media: readonly MediaFile[] } | null {
  try {
    const [mint] = decodeAbiParameters(INDEPENDENT_MINT_PARAMS, request);
    return { item: mint.item, media: mint.media };
  } catch {
    return null;
  }
}

/** How a work was minted: its item and media, and for a curated work its package root and proof. */
export interface StartedWork {
  readonly item: PackageItem;
  readonly media: readonly MediaFile[];
  /** Curated only: the package root and the item's Merkle proof the start carried. */
  readonly packageRoot?: Hex | undefined;
  readonly proof?: readonly Hex[] | undefined;
}

/**
 * Edition `open` data: the item alone for Independent Stream; for 6529 Stream
 * the item with the root and proof of the package it was minted from. In a
 * one-item package the root is the item's leaf and the proof is empty.
 */
export function encodeEditionOpenData(started: StartedWork, curated: boolean): Hex {
  if (!curated) {
    return encodeAbiParameters([ITEM_PARAM], [started.item]);
  }
  if (!started.packageRoot) throw new Error("curated edition needs its package root");
  return encodeAbiParameters(
    [ITEM_PARAM, { type: "bytes32" }, { type: "bytes32[]" }],
    [started.item, started.packageRoot, started.proof ?? []]
  );
}

function decodeRequest(request: Hex, curated: boolean, media: readonly MediaFile[] | null): StartedWork | null {
  try {
    if (curated) {
      const [mint] = decodeAbiParameters(STREAM_MINT_PARAMS, request);
      return { item: mint.item, media: media ?? [], packageRoot: mint.packageRoot, proof: mint.proof };
    }
    const [mint] = decodeAbiParameters(INDEPENDENT_MINT_PARAMS, request);
    return { item: mint.item, media: mint.media };
  } catch {
    return null;
  }
}

/**
 * Reads how a work was minted out of the calldata of the transaction that
 * started its first sale: EnglishAuction.start / startWithBid, or
 * SaleStarter.start (how the network's keeper starts curated works).
 * Returns null for any other call.
 */
export function itemFromStartCalldata(input: Hex, curated: boolean): StartedWork | null {
  try {
    const direct = decodeFunctionData({ abi: englishAuctionAbi, data: input });
    if (direct.functionName === "start" || direct.functionName === "startWithBid") {
      return decodeRequest(direct.args[1], curated, null);
    }
    return null;
  } catch {
    // Not an EnglishAuction call; try the starter.
  }
  try {
    const viaStarter = decodeFunctionData({ abi: saleStarterAbi, data: input });
    return decodeRequest(viaStarter.args[2], curated, viaStarter.args[3]);
  } catch {
    return null;
  }
}
