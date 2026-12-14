import type { Hex } from "viem";
import type {
  RegistryDeletion,
  RegistryRelease,
  RegistrySubject,
  RegistryVersion,
} from "./registry";

/**
 * Reads `getVersion` for each request at the snapshot block, one version per
 * request and in order. It throws `registry_read_failed:getVersion` when a
 * read fails.
 */
export type ReadVersions = (
  requests: readonly { readonly subjectId: Hex; readonly version: number }[]
) => Promise<RegistryVersion[]>;

/**
 * The first sequence of the open release, or null when no release is open or
 * the open one holds no version yet (`getRelease` counts an open release's
 * versions live). At most one release is open, and it is the newest (rules
 * REL-2 and REL-4), so it holds every version from that sequence on.
 */
function openReleaseStart(releases: readonly RegistryRelease[]): number | null {
  const open = releases.filter((release) => !release.isSealed);
  return open.every((release) => release.recordCount === 0)
    ? null
    : Math.min(...open.map((release) => release.firstSequence));
}

/**
 * A subject whose newest versions may be in the open release, read from the
 * top down to the newest version a sealed release holds. That is a subject
 * whose live version is in the open release, which is read on down to the
 * newest sealed live version; one with no live version whose latest is in
 * the open release; and one whose live version is sealed with deleted
 * versions above it, which may be sealed or open.
 */
interface SealedWalk {
  readonly subject: RegistrySubject;
  /** Whether the newest sealed live version is still to be found. */
  readonly seeksCurrent: boolean;
  /** The next version to read, going down; 0 once version 1 is read. */
  next: number;
  /** Live versions read so far that the open release holds. */
  openLive: number;
  /** The newest version a sealed release holds, once read. */
  latest: RegistryVersion | null;
  /** The newest live version a sealed release holds, once known. */
  current: RegistryVersion | null;
}

/**
 * The walk a subject needs, or null when its versions are all sealed.
 * `subject.version` is `current`, every version above which is deleted, or
 * `latest` when no version is live.
 */
function startWalk(
  subject: RegistrySubject,
  openFrom: number
): SealedWalk | null {
  const { version, versionCount } = subject;
  const walk = { subject, openLive: 0, latest: null, current: null };
  if (version.deleted) {
    // No version is live, and `version` is the latest.
    return version.sequence < openFrom
      ? null
      : { ...walk, seeksCurrent: false, next: version.version - 1 };
  }
  if (version.sequence >= openFrom) {
    return {
      ...walk,
      seeksCurrent: true,
      next: version.version - 1,
      openLive: 1,
    };
  }
  // The live version is sealed; any version above it is deleted, and only
  // the sealed version count is unknown.
  return version.version === versionCount
    ? null
    : { ...walk, seeksCurrent: false, next: versionCount, current: version };
}

function step(walk: SealedWalk, version: RegistryVersion, openFrom: number) {
  if (version.version !== walk.next) {
    throw new Error("registry_read_failed:getVersion");
  }
  walk.next -= 1;
  if (walk.latest === null) {
    if (version.sequence >= openFrom) {
      if (!version.deleted) walk.openLive += 1;
      return;
    }
    walk.latest = version;
  }
  if (walk.seeksCurrent && walk.current === null && !version.deleted) {
    walk.current = version;
  }
}

function walkDone(walk: SealedWalk): boolean {
  if (walk.latest === null) {
    // Version 1 is sealed, since the subject's first sequence is.
    if (walk.next === 0) throw new Error("registry_read_failed:getVersion");
    return false;
  }
  return !walk.seeksCurrent || walk.current !== null || walk.next === 0;
}

/**
 * Reads each walk's next version, one `getVersion` per subject per round,
 * until every walk is done. An open release usually adds one version to a
 * subject, so most walks end in the first round.
 */
async function walkToSealed(
  readVersions: ReadVersions,
  walks: readonly SealedWalk[],
  openFrom: number
): Promise<void> {
  let pending = walks.filter((walk) => !walkDone(walk));
  while (pending.length > 0) {
    // The live version already read needs no second read.
    for (const walk of pending) {
      if (walk.next === walk.subject.version.version) {
        step(walk, walk.subject.version, openFrom);
      }
    }
    pending = pending.filter((walk) => !walkDone(walk));
    const versions = await readVersions(
      pending.map((walk) => ({
        subjectId: walk.subject.subjectId,
        version: walk.next,
      }))
    );
    pending.forEach((walk, index) => {
      const version = versions[index];
      if (version === undefined) {
        throw new Error("registry_read_failed:getVersion");
      }
      step(walk, version, openFrom);
    });
    pending = pending.filter((walk) => !walkDone(walk));
  }
}

/**
 * A walked subject as the sealed releases leave it. One field can still
 * come from the open release: the owner can republish a subject with no
 * live version under a new record type (rule PUB-6), and versions carry no
 * record type, so such a subject keeps the new one while its sealed versions
 * are all deleted.
 */
function sealedSubject(
  walk: SealedWalk,
  deletions: readonly RegistryDeletion[]
): RegistrySubject {
  const { subject, current } = walk;
  const latest = walk.latest as RegistryVersion;
  // Publishing to a deleted subject restores it and keeps its deletion ID.
  // So the subject is deleted here if its last whole-subject deletion came
  // after every sealed version and no sealed version is live.
  const whole = deletions.find(
    (deletion) => deletion.deletionId === subject.deletionId
  );
  return {
    ...subject,
    versionCount: latest.version,
    liveVersionCount: subject.liveVersionCount - walk.openLive,
    deleted:
      current === null &&
      whole?.wholeSubject === true &&
      whole.toVersion >= latest.version,
    version: current ?? latest,
  };
}

/**
 * The registry as its sealed releases leave it. While a release is open, the
 * Museum is midway through publishing it, over several transactions, so the
 * pages, their counts and Verify leave out that release, the subjects it
 * adds and the versions it adds to others, until it is sealed. A deletion
 * takes effect at once: it clears the deleted version's content on chain, so
 * no reader can show that version again.
 */
export async function sealedReleasesOnly(
  readVersions: ReadVersions,
  listing: {
    readonly releases: readonly RegistryRelease[];
    readonly deletions: readonly RegistryDeletion[];
  },
  subjects: readonly RegistrySubject[]
): Promise<{
  readonly releases: readonly RegistryRelease[];
  readonly subjects: readonly RegistrySubject[];
}> {
  const releases = listing.releases.filter((release) => release.isSealed);
  const openFrom = openReleaseStart(listing.releases);
  if (openFrom === null) return { releases, subjects };
  const sealed = subjects.filter((subject) => subject.firstSequence < openFrom);
  const walks = new Map<Hex, SealedWalk>();
  for (const subject of sealed) {
    const walk = startWalk(subject, openFrom);
    if (walk !== null) walks.set(subject.subjectId, walk);
  }
  await walkToSealed(readVersions, [...walks.values()], openFrom);
  return {
    releases,
    subjects: sealed.map((subject) => {
      const walk = walks.get(subject.subjectId);
      return walk === undefined
        ? subject
        : sealedSubject(walk, listing.deletions);
    }),
  };
}
