import { packageRegistryAbi } from "./abis";
import { getStreamClient } from "./client";
import { toStoredFile, type StoredFile } from "./content";
import { storeFile, type CreateIo } from "./create";
import { CreateRunError } from "./createErrors";
import { artistIdFor } from "./accounts";
import { itemProblems } from "./collaborators";
import { curatedDraftOf, ensurePrepared, type CuratedWorkContext } from "./curatedCreate";
import { getStreamInstance } from "./instances";
import type { Address, Hex } from "viem";
import { buildItem, encodeStreamMint, itemHashOf, mediaListOf, type MediaFile, type PackageItem } from "./item";
import { encodePackageFile, PACKAGE_FILE_MIME } from "./packageFile";
import { packageTree } from "./packageTree";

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

/**
 * A package of several works by one artist: builds each work's item from what
 * the page shows, the package tree over them, and each item's proof, and
 * fills every run with the shared root and its own proof. One approval and one
 * acceptance then cover all of them; each starts with its own move and proof.
 * On r10 the registry checks every item (with its proof) before anything is
 * approved or signed.
 */
export async function prepareCuratedPackage(runs: readonly CuratedWorkContext[], account: Address): Promise<boolean> {
  if (runs.every((run) => run.item && run.packageRoot && run.proof)) return false;
  const instance = getStreamInstance();
  const artistId = await artistIdFor(account);
  const built = await Promise.all(
    runs.map(async (run) => {
      if (run.collectionId === null) throw new CreateRunError("failed", "no collection yet");
      const draft = await curatedDraftOf({
        artist: run.artist,
        artistId,
        collectionId: run.collectionId,
        media: run.media,
        record: run.record,
        editionCap: run.editionCap,
        extras: run.extras,
      });
      const item = buildItem(draft);
      if (itemProblems(item).length > 0) throw new CreateRunError("invalidSplit", itemProblems(item).map((problem) => problem.rule).join(", "));
      return { item, mediaList: mediaListOf(draft), itemHash: itemHashOf(item) };
    })
  );
  const tree = packageTree(built.map((entry) => entry.itemHash));
  if (instance.itemPreview) {
    // Every item, with its proof, before the runs are filled: a run counts as prepared
    // (and "Continue" skips this) only once the registry has checked all of them.
    await Promise.all(
      built.map((entry) =>
        getStreamClient().readContract({
          address: instance.addresses.packageRegistry,
          abi: packageRegistryAbi,
          functionName: "preview",
          args: [
            instance.addresses.stream,
            encodeStreamMint({ packageRoot: tree.root, item: entry.item, proof: tree.proofOf(entry.itemHash), nonce: 0n, deadline: 0n, signature: "0x" }),
          ],
        })
      )
    );
  }
  for (const [index, run] of runs.entries()) {
    const entry = built[index]!;
    run.artistId = artistId;
    run.item = entry.item;
    run.mediaList = entry.mediaList;
    run.itemHash = entry.itemHash;
    run.packageRoot = tree.root;
    run.proof = tree.proofOf(entry.itemHash);
  }
  return false;
}
