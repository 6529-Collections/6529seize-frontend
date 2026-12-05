import type { Address, Hex } from "viem";

import { packageRegistryAbi } from "./abis";
import { getStreamClient } from "./client";
import { CreateRunError } from "./createErrors";
import { getStreamInstance } from "./instances";

/**
 * The content rule after a burn (`_checkContent` in PackageRegistry and
 * IndependentStreamRegistry). When `tokenOfContent` names a token that was
 * burned, its image mints again only after the network released it for that
 * burned token (`releaseContent`), only for the artist the release names, and
 * never as the burned item (`isBarred`). Without such a release the image
 * stays used.
 *
 * Call this only when the token `tokenOfContent` names could not be read as a
 * live work: `releasedTo` is zero unless the release names that very token,
 * and only a burned token can be released, so a live token never passes.
 * Resolves when this run may mint; throws a CreateRunError otherwise.
 */
export async function assertContentReleased(args: {
  /** Curated works mint through the PackageRegistry; Independent 1/1s through the IndependentStreamRegistry. */
  readonly registry: "curated" | "independent";
  /** The Stream contract the content was minted in. */
  readonly token: Address;
  readonly contentHash: Hex;
  /** The lead artist's ID (an Independent contract's artist). */
  readonly artistId: bigint;
  /** The item this run would mint; null when not known yet (it cannot be the burned item then). */
  readonly itemHash: Hex | null;
}): Promise<void> {
  const client = getStreamClient();
  const { addresses } = getStreamInstance();
  // Both registries implement IMintPolicy's releasedTo and isBarred with the same signatures.
  const registry = {
    address: args.registry === "curated" ? addresses.packageRegistry : addresses.independentRegistry,
    abi: packageRegistryAbi,
  } as const;
  const [releasedTo, barred] = await Promise.all([
    client.readContract({ ...registry, functionName: "releasedTo", args: [args.token, args.contentHash] }),
    args.itemHash === null
      ? Promise.resolve(false)
      : client.readContract({ ...registry, functionName: "isBarred", args: [args.itemHash] }),
  ]);
  if (releasedTo === 0n) {
    throw new CreateRunError("contentMinted", "this image is already a work, or a burned work's image not released to mint again");
  }
  if (releasedTo !== args.artistId) {
    throw new CreateRunError("contentReserved", "this burned work's image was released to another artist");
  }
  if (barred) throw new CreateRunError("itemBarred", "this is the burned work's own item, which never mints again");
}
