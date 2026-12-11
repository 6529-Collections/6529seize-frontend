import { CHUNK_SIZE } from "@6529-collections/stream-sdk";

import { manifestGas, MAX_SIMULATED_GAS } from "./batch";

/**
 * Where a work's art is stored. On IPFS the file is kept as it is and only its
 * fingerprint goes on chain (the content store registers its hashes without
 * its bytes); anyone can store the bytes on chain later. On chain every byte
 * is written to the content store.
 */
export type ArtStorage = "ipfs" | "onchain";

/** The image types both the 6529 media upload and these pages take. SVG is not uploaded, so it stays on chain. */
const IPFS_ART_TYPES: ReadonlySet<string> = new Set(["image/png", "image/jpeg", "image/gif", "image/webp"]);

/**
 * The most pieces of a file one registration lists within the gas a
 * transaction of a run is planned at (`MAX_SIMULATED_GAS`): a registration
 * stores one hash per 24,575-byte piece, measured on r12 at about 112,000 gas
 * a piece and planned at 120,000.
 */
const MAX_REGISTERED_PIECES = Number((MAX_SIMULATED_GAS - manifestGas(0)) / (manifestGas(1) - manifestGas(0)));

/**
 * The largest art stored on IPFS from the create page: what one registration
 * transaction can fingerprint (295 pieces, about 7.2 MB). The upload itself
 * takes more; the limit is the chain's.
 */
export const MAX_IPFS_ART_BYTES = MAX_REGISTERED_PIECES * CHUNK_SIZE;

/** Whether a file can be stored on IPFS as it is: a type the upload takes, within the size one registration covers. */
export function ipfsCanTake(mimeType: string, bytes: number): boolean {
  return IPFS_ART_TYPES.has(mimeType.toLowerCase()) && bytes > 0 && bytes <= MAX_IPFS_ART_BYTES;
}
