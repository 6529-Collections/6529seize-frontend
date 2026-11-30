import {
  decodeSegment,
  downloadResponseParams,
  findListedFile,
  type ReleaseDownloadResult,
} from "@/lib/release-section/download";
import {
  getReleaseObjectKey,
  presignBucketObject,
} from "@/lib/validator-page/releasesBucket";

import { getDesktopReleasesLocation } from "./releaseList";
import {
  getDesktopReleases,
  getNewestDesktopRelease,
  type DesktopRelease,
} from "./releases";

/** A presigned URL works this long after the redirect. */
const DOWNLOAD_URL_TTL_SECONDS = 300;

// Text files open in the browser; the installers download under their name.
const INLINE_TYPES: Readonly<Record<string, string>> = {
  SHA256SUMS: "text/plain; charset=utf-8",
  "release.json": "application/json; charset=utf-8",
};

/**
 * The release a download path names. `<file>` names the newest release.
 * `<version>/<file>` names the release with exactly that version: the
 * newest, or an older one the list still lists and does not list as unsafe
 * (`unsafe_versions`). 6529 Desktop's Windows updater fetches its own
 * version's installer this way while a newer release is out (the owner,
 * 2026-11-30).
 */
function releaseForPath(
  releases: readonly DesktopRelease[],
  segments: readonly string[]
): DesktopRelease | undefined {
  const newest = getNewestDesktopRelease(releases);
  if (!newest || segments.length !== 2) {
    return newest;
  }
  const version = decodeSegment(segments[0]);
  if (version === newest.version) {
    return newest;
  }
  return releases.find(
    (release) => release.version === version && release.unsafeReason === null
  );
}

/**
 * Finds a file of a release in 6529 Desktop's verified list and presigns it
 * from the Desktop releases bucket, at `releases/<version>/<file>`. A path
 * names `<file>` of the newest release, or `<version>/<file>` of a listed
 * release (see `releaseForPath`). A file the release does not list is never
 * fetched, so the path cannot reach any other object in the bucket.
 */
export async function resolveDesktopDownload(
  segments: readonly string[]
): Promise<ReleaseDownloadResult> {
  const { state, releases } = await getDesktopReleases();
  if (state === "error") {
    return { state: "unavailable" };
  }
  const release = releaseForPath(releases, segments);
  const fileName = release ? findListedFile(release, segments) : null;
  if (!release || !fileName) {
    return { state: "not-found" };
  }
  try {
    const url = await presignBucketObject(
      getDesktopReleasesLocation(),
      getReleaseObjectKey(release.version, fileName),
      {
        expiresInSeconds: DOWNLOAD_URL_TTL_SECONDS,
        responseParams: downloadResponseParams(fileName, INLINE_TYPES),
      }
    );
    return { state: "found", url };
  } catch (error) {
    console.warn(
      "[desktop-releases] could not sign a download",
      error instanceof Error ? error.message : error
    );
    return { state: "unavailable" };
  }
}
