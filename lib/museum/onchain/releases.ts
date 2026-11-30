import type { OnchainMuseumRecord } from "./museum";
import type { RegistryRelease } from "./registry";

/**
 * The records a release holds a version of. A record's current version names
 * its release, and its first version falls in the release whose sequence
 * range holds the subject's first sequence. So after a later release gives
 * every subject a new version, the earlier release still counts the subjects
 * it first published. A version between the first and the current one is not
 * read, so a release holding only such versions counts none of them.
 */
export function recordsInRelease(
  records: readonly OnchainMuseumRecord[],
  release: RegistryRelease
): OnchainMuseumRecord[] {
  const end = release.firstSequence + release.recordCount;
  return records.filter(
    (record) =>
      record.version.releaseId === release.releaseId ||
      (record.firstSequence >= release.firstSequence &&
        record.firstSequence < end)
  );
}
