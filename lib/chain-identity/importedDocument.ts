import type { ChainIdentity } from "./gateway";

/**
 * Whether the identity points at the import's own document: version 1,
 * written at or below the import's doneHeight. A missing height counts as
 * the import's, so nothing is lost. A later document is one the holder
 * signed.
 */
export function isImportedVersionOne(
  identity: Pick<ChainIdentity, "profile">,
  doneHeight: unknown
): boolean {
  const updatedHeight: unknown = identity.profile?.updatedHeight;
  const writtenAfterImport =
    typeof doneHeight === "number" &&
    typeof updatedHeight === "number" &&
    updatedHeight > doneHeight;
  return identity.profile?.version === 1 && !writtenAfterImport;
}
