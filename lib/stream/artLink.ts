import { isContractRevert, LOCATOR_KIND } from "@6529-collections/stream-sdk";
import type { Address, Hex } from "viem";

import { contentStoreAbi, workDeliveryAbi, workFactsAbi } from "./abis";
import { getStreamClient } from "./clientSource";
import type { CreateIo } from "./create";
import { getStreamInstance } from "./instances";
import { IPFS_BLOCK_BYTES, isStreamIpfsUri, singleBlockIpfsUri } from "./ipfs";
import { streamTx, type StreamTxRequest } from "./streamTx";

/**
 * Linking a work's art to its address on IPFS (`WorkDelivery.addLocator`,
 * 6529-stream at ec529c6b). The contract takes the call from a wallet of the
 * lead artist's account until the work is finalized, needs the work's record
 * open, and takes each address once per file. The call depends on its sender,
 * so it is a transaction of its own and never part of a multicall.
 */
interface ArtToLink {
  readonly token: Address;
  readonly tokenId: bigint;
  /** The art's file in the content store. */
  readonly fileId: Hex;
  /** `ipfs://` and the CID. */
  readonly uri: string;
}

/** The IPFS addresses registered for a file of a work, in the order they were added. */
export async function ipfsAddressesOf(work: Pick<ArtToLink, "token" | "tokenId" | "fileId">): Promise<string[]> {
  const list = await getStreamClient().readContract({
    address: getStreamInstance().addresses.workDelivery,
    abi: workDeliveryAbi,
    functionName: "locators",
    args: [work.token, work.tokenId, work.fileId],
  });
  return list.filter((locator) => locator.kind === LOCATOR_KIND.IPFS && isStreamIpfsUri(locator.uri)).map((locator) => locator.uri);
}

export async function artLinked(art: ArtToLink): Promise<boolean> {
  return (await ipfsAddressesOf(art)).includes(art.uri);
}

export function linkArtRequest(art: ArtToLink): StreamTxRequest {
  return streamTx({
    address: getStreamInstance().addresses.workDelivery,
    abi: workDeliveryAbi,
    functionName: "addLocator",
    args: [art.token, art.tokenId, art.fileId, { kind: LOCATOR_KIND.IPFS, uri: art.uri }],
  });
}

/** Links the art from the artist's wallet. False when the address is already linked (nothing sent). */
export async function linkArt(art: ArtToLink, io: CreateIo): Promise<boolean> {
  if (await artLinked(art)) return false;
  await io.send(linkArtRequest(art));
  return true;
}

const REMEMBERED = "stream-ipfs-art:";

/**
 * Keeps a pinned file's address on this device, by the file's SHA-256. A file
 * larger than one IPFS block has an address its hash does not give, so an
 * artist whose run stopped before the link (or whose sale someone else starts
 * later) needs it to link the art from the work's page.
 */
export function rememberArtAddress(sha256: Hex, uri: string): void {
  try {
    window.localStorage.setItem(REMEMBERED + sha256.toLowerCase(), uri);
  } catch {
    // Storage can be off or full; the artist can still paste the address.
  }
}

function rememberedArtAddress(sha256: Hex): string | null {
  try {
    const uri = window.localStorage.getItem(REMEMBERED + sha256.toLowerCase());
    return uri && isStreamIpfsUri(uri) ? uri : null;
  } catch {
    return null;
  }
}

/** Art a viewer can link now: its file, what it must hash to, and its address when this page can tell it. */
interface ArtLinkOffer {
  readonly fileId: Hex;
  readonly sha256: Hex;
  readonly bytes: number;
  /** The address, when the hash gives it (a file of one block) or this device kept it; else the artist types it. */
  readonly uri: string | null;
}

/**
 * Whether `viewer` can link this work's art now, and to what: the record is
 * open, the art is not all on chain, it has no IPFS address yet, and the
 * contract would take the call from this wallet (it is simulated, so the
 * contract decides who the artist is).
 */
export async function artLinkOffer(token: Address, tokenId: bigint, viewer: Address): Promise<ArtLinkOffer | null> {
  const client = getStreamClient();
  const instance = getStreamInstance();
  const facts = await client.readContract({ address: instance.addresses.workFacts, abi: workFactsAbi, functionName: "factsOf", args: [token, tokenId] });
  const primary = facts.opened ? facts.media[0] : undefined;
  if (!primary || facts.onChainComplete) return null;
  const [info, complete, linked] = await Promise.all([
    client.readContract({ address: instance.addresses.contentStore, abi: contentStoreAbi, functionName: "fileInfo", args: [primary.fileId] }),
    client.readContract({ address: instance.addresses.contentStore, abi: contentStoreAbi, functionName: "isComplete", args: [primary.fileId] }),
    ipfsAddressesOf({ token, tokenId, fileId: primary.fileId }),
  ]);
  if (complete || linked.length > 0) return null;
  const sha256 = info.sha256Hash;
  const derived = info.length <= BigInt(IPFS_BLOCK_BYTES) ? singleBlockIpfsUri(sha256) : null;
  const uri = derived ?? rememberedArtAddress(sha256);
  // Any well-formed address shows whether the contract takes the call from this wallet.
  const allowed = await client
    .simulateContract({ ...linkArtRequest({ token, tokenId, fileId: primary.fileId, uri: uri ?? singleBlockIpfsUri(sha256) }), account: viewer })
    .then(() => true)
    .catch((error: unknown) => {
      if (isContractRevert(error)) return false;
      throw error;
    });
  return allowed ? { fileId: primary.fileId, sha256, bytes: Number(info.length), uri } : null;
}
