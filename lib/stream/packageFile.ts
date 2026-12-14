import { decodeAbiParameters, encodeAbiParameters, getAbiItem, hexToBytes, isAddressEqual, type Address, type Hex } from "viem";

import { contentStoreAbi, packageRegistryAbi, streamAbi } from "./abis";
import { getStreamClient } from "./clientSource";
import { getStreamInstance } from "./instances";
import { decodeIndependentMint, encodeIndependentMint, itemHashOf, mediaMatchesItem, oneItemPackageRoot, type MediaFile, type PackageItem } from "./item";
import { scanLogs } from "./reads";

/**
 * A curated work with collaborators waits between the lead's acceptance and
 * the start: every collaborator must accept the package too. On chain the
 * package is only a root, so the lead's run also stores the item and its media
 * list as a small public file of this type. A collaborator's page finds it,
 * checks it and offers "Review and accept"; the lead's page offers the start
 * once everyone has accepted.
 *
 * The file is a convention of these test pages, like the Independent start
 * file, and is not part of the 6529 Stream protocol. Every stored file is
 * untrusted: it is decoded defensively, its root is recomputed from the item,
 * the package must be approved on chain, and the image must not be minted yet.
 * Anything that fails is skipped.
 */
export const PACKAGE_FILE_MIME = "application/vnd.6529.stream-package";

const PACKAGE_FILE_PARAMS = [{ type: "bytes32" }, { type: "bytes" }] as const;
/** PackageRegistry `packageOf` status of an approved root. */
const APPROVED = 1;

export function encodePackageFile(packageRoot: Hex, item: PackageItem, media: readonly MediaFile[]): Uint8Array {
  return hexToBytes(encodeAbiParameters(PACKAGE_FILE_PARAMS, [packageRoot, encodeIndependentMint(item, media)]));
}

export interface PendingPackage {
  readonly packageRoot: Hex;
  readonly item: PackageItem;
  readonly media: readonly MediaFile[];
  readonly itemHash: Hex;
  /** Each party, in item order, and whether it has accepted the root. */
  readonly parties: readonly { readonly account: Address; readonly accepted: boolean }[];
}

function decodePackageFile(data: Hex): Omit<PendingPackage, "parties"> | null {
  try {
    const [packageRoot, encoded] = decodeAbiParameters(PACKAGE_FILE_PARAMS, data);
    const mint = decodeIndependentMint(encoded);
    if (!mint) return null;
    const itemHash = itemHashOf(mint.item);
    // A one-item package: the root is the item's leaf. A file that claims another root is skipped,
    // and so is one whose media list is not the one the item commits to (the picture shown).
    if (oneItemPackageRoot(itemHash) !== packageRoot) return null;
    if (!mediaMatchesItem(mint.item, mint.media)) return null;
    return { packageRoot, item: mint.item, media: mint.media, itemHash };
  } catch {
    return null;
  }
}

const MANIFEST_REGISTERED = getAbiItem({ abi: contentStoreAbi, name: "ManifestRegistered" });

/** Every stored package that is approved, not minted yet, and names `viewer` as a party. */
async function packagesWith(viewer: Address): Promise<PendingPackage[]> {
  const instance = getStreamInstance();
  const client = getStreamClient();
  const manifests = await scanLogs({ address: instance.addresses.contentStore, event: MANIFEST_REGISTERED });
  const files = manifests.filter((log) => log.args.mimeType === PACKAGE_FILE_MIME && log.args.length <= 16_384n);
  const decoded = await Promise.all(
    files.map(async (log) => {
      const data = await client
        .readContract({ address: instance.addresses.contentStore, abi: contentStoreAbi, functionName: "read", args: [log.args.fileId, 0n, log.args.length] })
        .catch(() => null);
      return data ? decodePackageFile(data) : null;
    })
  );
  // Every file is checked before duplicates are dropped, so a junk file stored first cannot hide the real one.
  const mine = decoded.filter(
    (entry): entry is NonNullable<typeof entry> => !!entry && entry.item.parties.some((party) => isAddressEqual(party.account, viewer))
  );
  const checked = await Promise.all(
    mine.map(async (entry): Promise<PendingPackage | null> => {
      const [[status], minted] = await Promise.all([
        client.readContract({ address: instance.addresses.packageRegistry, abi: packageRegistryAbi, functionName: "packageOf", args: [entry.packageRoot] }),
        client.readContract({ address: instance.addresses.stream, abi: streamAbi, functionName: "tokenOfContent", args: [entry.item.contentHash] }),
      ]);
      if (status !== APPROVED || minted !== 0n) return null;
      const accepted = await Promise.all(
        entry.item.parties.map((party) =>
          client.readContract({
            address: instance.addresses.packageRegistry,
            abi: packageRegistryAbi,
            functionName: "acceptedAs",
            args: [entry.packageRoot, party.account],
          })
        )
      );
      return {
        ...entry,
        parties: entry.item.parties.map((party, index) => ({ account: party.account, accepted: accepted[index] !== 0n })),
      };
    })
  );
  const seen = new Set<Hex>();
  return checked.filter((entry): entry is PendingPackage => {
    if (!entry || seen.has(entry.packageRoot)) return false;
    seen.add(entry.packageRoot);
    return true;
  });
}

/**
 * Packages waiting on this wallet: as a collaborator that has not accepted yet,
 * or as the lead once everyone has accepted (then the lead starts the sale).
 */
export async function findPendingPackages(viewer: Address): Promise<{ toAccept: PendingPackage[]; toStart: PendingPackage[] }> {
  const packages = await packagesWith(viewer);
  // Any party that has not accepted, the lead included (a lead whose run was closed before its acceptance).
  const toAccept = packages.filter((entry) =>
    entry.parties.some((party) => !party.accepted && isAddressEqual(party.account, viewer))
  );
  const toStart = packages.filter(
    (entry) => isAddressEqual(entry.parties[0]!.account, viewer) && entry.parties.every((party) => party.accepted)
  );
  return { toAccept, toStart };
}
