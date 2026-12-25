import type { ValidatorReleaseFile } from "@/lib/validator-page/releaseFeed";

import type { DesktopRelease } from "./releases";

/** The installers the page offers as a button, one per system. */
export type DesktopInstallerKind = "windows" | "macos" | "linux";

/**
 * What a file of a release is, for the words the page shows beside it.
 * `macos-earlier-name` is the universal Mac image again under the Apple
 * silicon name that earlier versions update from; `macos-arm64` is an
 * Apple silicon image that is not that copy.
 */
export type DesktopFileKind =
  | DesktopInstallerKind
  | "macos-earlier-name"
  | "macos-arm64"
  | "checksums"
  | "other";

export type DesktopFileEntry = {
  readonly kind: DesktopFileKind;
  readonly file: ValidatorReleaseFile;
};

export type DesktopInstaller = DesktopFileEntry & {
  readonly kind: DesktopInstallerKind;
};

// The Mac images: one universal app (Apple silicon and Intel) from the
// release that adds Intel Macs, which the release tool also publishes
// under the Apple silicon name, because earlier versions update only from
// that name.
const MAC_UNIVERSAL = "_macos-universal.dmg";
const MAC_ARM64 = "_macos-arm64.dmg";

// The names 6529 Desktop's release tool gives the installers:
// 6529-Desktop_<version>_windows-x64-setup.exe,
// 6529-Desktop_<version>_macos-universal.dmg (or, before Intel Macs,
// 6529-Desktop_<version>_macos-arm64.dmg) and, from the release that adds
// Linux, 6529-Desktop_<version>_linux-x86_64.AppImage. In the page's order;
// for each system the first ending a file name has wins.
const INSTALLERS: readonly {
  readonly kind: DesktopInstallerKind;
  readonly suffixes: readonly string[];
}[] = [
  { kind: "windows", suffixes: ["_windows-x64-setup.exe"] },
  { kind: "macos", suffixes: [MAC_UNIVERSAL, MAC_ARM64] },
  { kind: "linux", suffixes: ["_linux-x86_64.AppImage"] },
];

function findInstallerFile(
  release: DesktopRelease,
  suffixes: readonly string[]
): ValidatorReleaseFile | undefined {
  for (const suffix of suffixes) {
    const file = release.files.find((entry) => entry.name.endsWith(suffix));
    if (file) {
      return file;
    }
  }
  return undefined;
}

/**
 * The release's installers: at most one per system, Windows first. For the
 * Mac, the universal image when the release lists one, else the Apple
 * silicon one.
 */
export function getDesktopInstallers(
  release: DesktopRelease
): readonly DesktopInstaller[] {
  const installers: DesktopInstaller[] = [];
  for (const { kind, suffixes } of INSTALLERS) {
    const file = findInstallerFile(release, suffixes);
    if (file) {
      installers.push({ kind, file });
    }
  }
  return installers;
}

/** Whether a Mac image is the universal one (Apple silicon and Intel). */
export function isUniversalMacFile(
  file: Pick<ValidatorReleaseFile, "name">
): boolean {
  return file.name.endsWith(MAC_UNIVERSAL);
}

/**
 * Whether the release's Mac installer runs on Intel Macs too. Copy that
 * names Intel Macs is chosen by this, so it never appears before a release
 * offers the universal image.
 */
export function hasUniversalMacInstaller(
  release: DesktopRelease | undefined
): boolean {
  const mac = release
    ? getDesktopInstallers(release).find((entry) => entry.kind === "macos")
    : undefined;
  return mac !== undefined && isUniversalMacFile(mac.file);
}

/** Older Mac clients only recognize the arm64 filename. */
export function requiresManualMacUpgrade(
  release: DesktopRelease | undefined
): boolean {
  return (
    hasUniversalMacInstaller(release) &&
    !release?.files.some((file) => file.name.endsWith(MAC_ARM64))
  );
}

/** What a file that is not an installer is, beside the release's Mac one. */
function otherKind(
  file: ValidatorReleaseFile,
  mac: ValidatorReleaseFile | undefined
): DesktopFileKind {
  if (file.name === "SHA256SUMS") {
    return "checksums";
  }
  if (mac && isUniversalMacFile(mac) && file.name.endsWith(MAC_ARM64)) {
    return file.sha256 === mac.sha256 ? "macos-earlier-name" : "macos-arm64";
  }
  return "other";
}

/**
 * Whether the release lists an installer for that system. Copy about a
 * system the app supports only from some release on (Linux) is chosen by
 * this, so the pages never claim it before a release offers it.
 */
export function hasDesktopInstaller(
  release: DesktopRelease | undefined,
  kind: DesktopInstallerKind
): boolean {
  return release
    ? getDesktopInstallers(release).some((entry) => entry.kind === kind)
    : false;
}

/**
 * Every file of a release for the table: the installers, then SHA256SUMS.
 * A Mac installer that is not the universal image (every release before
 * Intel Macs) is listed as the Apple silicon one it is.
 */
export function listDesktopReleaseFiles(
  release: DesktopRelease
): readonly DesktopFileEntry[] {
  const installers = getDesktopInstallers(release);
  const mac = installers.find((entry) => entry.kind === "macos")?.file;
  const others: DesktopFileEntry[] = release.files
    .filter((file) => !installers.some((entry) => entry.file === file))
    .map((file) => ({ kind: otherKind(file, mac), file }));
  const rows: DesktopFileEntry[] = installers.map((entry) =>
    entry.kind === "macos" && !isUniversalMacFile(entry.file)
      ? { kind: "macos-arm64", file: entry.file }
      : entry
  );
  // SHA256SUMS first, then the rest in name order. The names are machine
  // identifiers shown as written, so they sort the same in every locale.
  others.sort(
    (a, b) =>
      Number(a.kind !== "checksums") - Number(b.kind !== "checksums") ||
      a.file.name.localeCompare(b.file.name, "en")
  );
  return [...rows, ...others];
}

/**
 * The site path that hands out one file of the newest release. Only the
 * newest release's files are handed out (`findListedFile` takes only its
 * version), so link only those; older releases show their SHA-256 alone.
 */
export function getDesktopDownloadPath(
  release: Pick<DesktopRelease, "version">,
  file: Pick<ValidatorReleaseFile, "name">
): string {
  return `/desktop/download/${encodeURIComponent(release.version)}/${encodeURIComponent(file.name)}`;
}
