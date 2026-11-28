import { packageRegistryAbi } from "./abis";
import { getStreamClient } from "./client";
import { toStoredFile, type StoredFile } from "./content";
import { storeFile, type CreateIo } from "./create";
import { CreateRunError } from "./createErrors";
import { ensurePrepared, type CuratedWorkContext } from "./curatedCreate";
import { getStreamInstance } from "./instances";
import type { Hex } from "viem";
import type { MediaFile, PackageItem } from "./item";
import { encodePackageFile, PACKAGE_FILE_MIME } from "./packageFile";

/**
 * A curated work with collaborators: the public package file each
 * collaborator's page finds, the wait for every party's acceptance, and a run
 * rebuilt from the package for the lead to start the sale from Activity.
 */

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
