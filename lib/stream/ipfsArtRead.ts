import { fetchFile, FileVerificationError, LOCATOR_KIND } from "@6529-collections/stream-sdk";
import type { Address, Hex } from "viem";

import { contentStoreAbi, streamAbi, workFactsAbi } from "./abis";
import { ipfsAddressesOf } from "./artLink";
import { getStreamClient } from "./clientSource";
import { mediaDataUrl } from "./content";
import { getStreamInstance } from "./instances";
import { IPFS_BLOCK_BYTES, ipfsGateways, ipfsReadTimeoutMs, singleBlockIpfsUri } from "./ipfs";

/**
 * Showing art that is kept on IPFS. Every read goes through 6529's own
 * gateways and is returned only after the SDK's `fetchFile` has checked the
 * bytes against the file's manifest, which is proven against the file ID the
 * work names. So a gateway cannot put another picture on a work.
 */

/** The largest art these pages read from IPFS to show. */
export const MAX_SHOWN_IPFS_ART_BYTES = 16 * 1_048_576;

/**
 * How long a server waits for one gateway. It reads one IPFS block at most,
 * and a page's answer waits on it, so it gives up sooner than a browser does.
 */
const SERVER_GATEWAY_TIMEOUT_MS = 8_000;

/**
 * Art its artist linked on IPFS that no gateway served with the right bytes:
 * a failed read, to be tried again later, not a work without art.
 */
export class IpfsArtUnreadableError extends Error {
  constructor() {
    super("the art's IPFS address could not be read");
    this.name = "IpfsArtUnreadableError";
  }
}

/** A file that is not all on chain, and where it can be read on IPFS. */
interface IpfsSource {
  readonly fileId: Hex;
  readonly bytes: bigint;
  readonly sha256: Hex;
  /**
   * The addresses registered for it on the work, then, for a file of one IPFS
   * block, the address its SHA-256 gives: art of that size shows before its
   * artist has linked it.
   */
  readonly uris: readonly string[];
  /** An address is registered on the work: its artist says the file is there. */
  readonly linked: boolean;
  /** No piece of the file is on chain (it was only registered), as opposed to a file stored in part. */
  readonly nothingOnChain: boolean;
}

/**
 * Where a registered file can be read on IPFS; null when all of it is on
 * chain. `work` is the minted work the file belongs to, or null for a work
 * that waits for its sale (it has no registered addresses yet).
 */
export async function ipfsSourceOf(fileId: Hex, work: { readonly token: Address; readonly tokenId: bigint } | null): Promise<IpfsSource | null> {
  const client = getStreamClient();
  const store = { address: getStreamInstance().addresses.contentStore, abi: contentStoreAbi } as const;
  const [info, missing, registered] = await Promise.all([
    client.readContract({ ...store, functionName: "fileInfo", args: [fileId] }),
    client.readContract({ ...store, functionName: "missingChunks", args: [fileId] }),
    work ? ipfsAddressesOf({ ...work, fileId }) : Promise.resolve([]),
  ]);
  if (missing.length === 0) return null;
  const uris = [...registered];
  if (info.length <= BigInt(IPFS_BLOCK_BYTES)) {
    const derived = singleBlockIpfsUri(info.sha256Hash);
    if (!uris.includes(derived)) uris.push(derived);
  }
  return {
    fileId,
    bytes: info.length,
    sha256: info.sha256Hash,
    uris,
    linked: registered.length > 0,
    nothingOnChain: BigInt(missing.length) === info.chunkCount,
  };
}

/**
 * The file read from IPFS, or null when no gateway served bytes that match
 * its manifest, or it is larger than `maxBytes`. A failed chain read throws.
 */
export async function readIpfsFile(source: IpfsSource, maxBytes: number): Promise<{ bytes: Uint8Array; mimeType: string; sha256: Hex } | null> {
  if (source.uris.length === 0 || source.bytes > BigInt(maxBytes)) return null;
  try {
    const file = await fetchFile(getStreamClient(), getStreamInstance().sdk, source.fileId, {
      locators: source.uris.map((uri) => ({ kind: LOCATOR_KIND.IPFS, uri })),
      sources: ["ipfs"],
      gateways: { ipfs: ipfsGateways() },
      maxBytes,
      timeoutMs: typeof window === "undefined" ? SERVER_GATEWAY_TIMEOUT_MS : ipfsReadTimeoutMs(maxBytes),
    });
    return { bytes: file.bytes, mimeType: file.mimeType, sha256: file.sha256 };
  } catch (error) {
    if (error instanceof FileVerificationError) return null;
    throw error;
  }
}

/** A data URL for image bytes. Large files are encoded by the browser, off the main loop. */
function imageDataUrl(bytes: Uint8Array, mimeType: string): Promise<string> {
  if (bytes.length <= 1_048_576 || typeof FileReader === "undefined") return Promise.resolve(mediaDataUrl(bytes, mimeType));
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    const failed = () => reject(reader.error ?? new Error("the image could not be encoded"));
    reader.onload = () => (typeof reader.result === "string" ? resolve(reader.result) : failed());
    reader.onerror = failed;
    reader.readAsDataURL(new Blob([bytes as BlobPart], { type: mimeType }));
  });
}

/**
 * A minted work's art read from IPFS, as a data URL: null when its art is all
 * on chain, has no IPFS address, is larger than `maxBytes` or is not an
 * image. The bytes are the manifest's, and that content is this token's on
 * its own contract (a content hash mints once), so no other file can stand
 * in. Art whose artist linked an address that cannot be read throws an
 * `IpfsArtUnreadableError`: that is a failed read, not a work without art.
 */
export async function readIpfsWorkArt(token: Address, tokenId: bigint, maxBytes: number, primaryFileId?: Hex): Promise<string | null> {
  const client = getStreamClient();
  let fileId = primaryFileId;
  if (!fileId) {
    const facts = await client.readContract({
      address: getStreamInstance().addresses.workFacts,
      abi: workFactsAbi,
      functionName: "factsOf",
      args: [token, tokenId],
    });
    fileId = facts.opened ? facts.media[0]?.fileId : undefined;
  }
  if (!fileId) return null;
  const source = await ipfsSourceOf(fileId, { token, tokenId });
  if (!source || source.bytes > BigInt(maxBytes)) return null;
  const file = await readIpfsFile(source, maxBytes);
  if (!file) {
    if (source.linked) throw new IpfsArtUnreadableError();
    return null;
  }
  if (!file.mimeType.startsWith("image/")) return null;
  const ownToken = await client.readContract({ address: token, abi: streamAbi, functionName: "tokenOfContent", args: [file.sha256] });
  if (ownToken !== tokenId) return null;
  return imageDataUrl(file.bytes, file.mimeType);
}

/** What the chain says of art that is not all on chain. */
export interface OffChainArt {
  /** Its artist linked an IPFS address. */
  readonly linked: boolean;
  /** No piece of it is on chain: it was registered to be kept off chain, not left half stored. */
  readonly registeredOnly: boolean;
  /**
   * The page should read the linked original itself. For lists a small file can be served
   * directly, but on the detail page that served image may be just an embedded preview.
   */
  readonly pageReads: boolean;
}

/** Art that is kept off chain: linked on IPFS, or registered for it and waiting for its artist's link. */
export function artKeptOffChain(art: OffChainArt | null | undefined): boolean | null {
  if (art === undefined) return null;
  if (art === null) return false;
  // Shared chunks can appear before the artist links the file. Partial storage proves neither intent.
  return art.linked || art.registeredOnly ? true : null;
}

/**
 * A minted work's art when it is not all on chain; null when it is, or the
 * work's record is not open. Chain reads only; nothing is fetched.
 */
export async function offChainArtOf(token: Address, tokenId: bigint, full = false): Promise<OffChainArt | null> {
  const facts = await getStreamClient().readContract({
    address: getStreamInstance().addresses.workFacts,
    abi: workFactsAbi,
    functionName: "factsOf",
    args: [token, tokenId],
  });
  const primary = facts.opened && !facts.onChainComplete ? facts.media[0] : undefined;
  if (!primary) return null;
  const source = await ipfsSourceOf(primary.fileId, { token, tokenId });
  if (!source) return null;
  return {
    linked: source.linked,
    registeredOnly: source.nothingOnChain,
    pageReads: source.linked && (full || source.bytes > BigInt(IPFS_BLOCK_BYTES)) && source.bytes <= BigInt(MAX_SHOWN_IPFS_ART_BYTES),
  };
}
