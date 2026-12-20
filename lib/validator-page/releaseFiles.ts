import { formatDate, formatNumber } from "@/i18n/format";
import { DEFAULT_LOCALE, type MessageLocale } from "@/i18n/locales";
import type { ValidatorRelease, ValidatorReleaseFile } from "./releaseFeed";

export type ValidatorInstallerKind =
  | "macos"
  | "windows"
  | "deb-x64"
  | "deb-arm64"
  | "appimage";

/** What the page says about one file: the same words in every list. */
type FileFacts = {
  /** "Mac", "Windows", "Linux" or "Any". */
  readonly system: string;
  /** "Apple silicon or Intel", "x86-64", "ARM64", or "" for any. */
  readonly cpu: string;
  /** What kind of file it is: "App (.dmg)", "Terminal archive". */
  readonly what: string;
  /**
   * The publisher the visitor's system should name when it opens the file,
   * from its code signature, or null for a file that carries none. It
   * describes how 6529 builds the file: the site checks the feed's
   * signature and so the file's SHA-256, never the code signature itself.
   */
  readonly publisher: string | null;
  /** What else the system should show, such as Apple's notarization. */
  readonly publisherNote: string | null;
};

export type ValidatorInstaller = FileFacts & {
  readonly kind: ValidatorInstallerKind;
  readonly title: string;
  /** One short line: the systems and CPUs it is for. */
  readonly summary: string;
  readonly file: ValidatorReleaseFile;
};

export type ValidatorFileEntry = FileFacts & {
  readonly title: string;
  readonly file: ValidatorReleaseFile;
};

type ValidatorReleaseDownloads = {
  readonly installers: readonly ValidatorInstaller[];
  readonly archives: readonly ValidatorFileEntry[];
  readonly checksums: ValidatorReleaseFile | null;
  readonly releaseJson: ValidatorReleaseFile | null;
};

const SIGNER = "6529 Collection LLC";
const NOTARIZED = "notarized by Apple";
const DEB = ".deb package";
const TERMINAL_ARCHIVE = "Terminal archive";
const WINDOWS_SUMMARY = "Windows 10 or 11 · 64-bit";

const INSTALLERS: readonly (Omit<ValidatorInstaller, "file"> & {
  readonly pattern: RegExp;
})[] = [
  {
    kind: "macos",
    pattern: /\.dmg$/,
    title: "Mac",
    summary: "macOS 11 or newer · Apple silicon or Intel",
    system: "Mac",
    cpu: "Apple silicon or Intel",
    what: "App (.dmg)",
    publisher: SIGNER,
    publisherNote: NOTARIZED,
  },
  {
    kind: "windows",
    pattern: /-Setup-.+-x64\.exe$/,
    title: "Windows",
    summary: WINDOWS_SUMMARY,
    system: "Windows",
    cpu: "x86-64",
    what: "Installer (Setup.exe)",
    publisher: SIGNER,
    publisherNote: null,
  },
  {
    kind: "deb-x64",
    pattern: /_amd64\.deb$/,
    title: "Linux, x86-64",
    summary: "Ubuntu 22.04, Debian 12 or newer · Intel or AMD",
    system: "Linux",
    cpu: "x86-64",
    what: DEB,
    publisher: null,
    publisherNote: null,
  },
  {
    kind: "deb-arm64",
    pattern: /_arm64\.deb$/,
    title: "Linux, ARM64",
    summary: "Raspberry Pi 4 or 5, other ARM64 · 64-bit OS",
    system: "Linux",
    cpu: "ARM64",
    what: DEB,
    publisher: null,
    publisherNote: null,
  },
  {
    kind: "appimage",
    pattern: /-x86_64\.AppImage$/,
    title: "Linux AppImage, x86-64",
    summary: "Other Linux desktops · runs only while open",
    system: "Linux",
    cpu: "x86-64",
    what: "AppImage",
    publisher: null,
    publisherNote: null,
  },
];

// Setup.exe holds this installer. It goes with the other files, or takes
// the Windows button in a release without a Setup.exe.
const WINDOWS_MSI_PATTERN = /-x64\.msi$/;
const WINDOWS_MSI: FileFacts & { readonly title: string } = {
  title: "Windows .msi, x86-64",
  system: "Windows",
  cpu: "x86-64",
  what: "Installer (.msi), the one inside Setup.exe",
  publisher: SIGNER,
  publisherNote: null,
};

// From rc.8 the validator carries Tor's bridge program, lyrebird, which is
// under the GPL; each release offers its complete source beside the
// downloads. From 0.31.2 the file name may also give the Go version that
// built lyrebird, as in lyrebird-0.10.1-go1.26.11-source.tar.gz. The three
// spellings are listed in full rather than as nested optional groups.
const LYREBIRD_SOURCE_PATTERN =
  /^lyrebird-\d+\.\d+\.\d+-(?:source|go\d+\.\d+-source|go\d+\.\d+\.\d+-source)\.tar\.gz$/;
const LYREBIRD_SOURCE: FileFacts & { readonly title: string } = {
  title: "lyrebird source code",
  system: "Any",
  cpu: "",
  what: "Source of lyrebird, Tor's bridge program in the validator (GPL 3.0 or later)",
  publisher: null,
  publisherNote: null,
};

const ARCHIVE_TARGETS: readonly (FileFacts & {
  readonly target: string;
  readonly title: string;
})[] = [
  {
    target: "aarch64-apple-darwin",
    title: "Mac archive, Apple silicon",
    system: "Mac",
    cpu: "Apple silicon",
    what: TERMINAL_ARCHIVE,
    publisher: SIGNER,
    publisherNote: NOTARIZED,
  },
  {
    target: "x86_64-apple-darwin",
    title: "Mac archive, Intel",
    system: "Mac",
    cpu: "Intel",
    what: TERMINAL_ARCHIVE,
    publisher: SIGNER,
    publisherNote: NOTARIZED,
  },
  {
    target: "x86_64-pc-windows-msvc",
    title: "Windows archive, x86-64",
    system: "Windows",
    cpu: "x86-64",
    what: TERMINAL_ARCHIVE,
    publisher: SIGNER,
    publisherNote: null,
  },
  {
    target: "x86_64-unknown-linux-gnu",
    title: "Linux archive, x86-64",
    system: "Linux",
    cpu: "x86-64",
    what: TERMINAL_ARCHIVE,
    publisher: null,
    publisherNote: null,
  },
  {
    target: "aarch64-unknown-linux-gnu",
    title: "Linux archive, ARM64",
    system: "Linux",
    cpu: "ARM64",
    what: TERMINAL_ARCHIVE,
    publisher: null,
    publisherNote: null,
  },
];

function describeArchive(file: ValidatorReleaseFile): ValidatorFileEntry {
  if (WINDOWS_MSI_PATTERN.test(file.name)) {
    return { ...WINDOWS_MSI, file };
  }
  if (LYREBIRD_SOURCE_PATTERN.test(file.name)) {
    return { ...LYREBIRD_SOURCE, file };
  }
  const known = ARCHIVE_TARGETS.find(
    (entry) =>
      file.name.startsWith("validator-") &&
      (file.name.endsWith(`-${entry.target}.tar.gz`) ||
        file.name.endsWith(`-${entry.target}.zip`))
  );
  if (!known) {
    return {
      title: file.name,
      system: "Any",
      cpu: "",
      what: "Other file",
      publisher: null,
      publisherNote: null,
      file,
    };
  }
  return {
    title: known.title,
    system: known.system,
    cpu: known.cpu,
    what: known.what,
    publisher: known.publisher,
    publisherNote: known.publisherNote,
    file,
  };
}

/**
 * Sorts a release's files into the page's buttons by their names, which stay
 * the same from release to release. Files the page does not know go with the
 * archives.
 */
export function groupReleaseFiles(
  release: ValidatorRelease
): ValidatorReleaseDownloads {
  const installers: ValidatorInstaller[] = [];
  const archives: ValidatorFileEntry[] = [];
  let checksums: ValidatorReleaseFile | null = null;
  let releaseJson: ValidatorReleaseFile | null = null;

  for (const file of release.files) {
    if (file.name === "SHA256SUMS") {
      checksums = file;
      continue;
    }
    if (file.name === "release.json") {
      releaseJson = file;
      continue;
    }
    const installer = INSTALLERS.find((entry) => entry.pattern.test(file.name));
    if (installer && !installers.some((item) => item.kind === installer.kind)) {
      installers.push({
        kind: installer.kind,
        title: installer.title,
        summary: installer.summary,
        system: installer.system,
        cpu: installer.cpu,
        what: installer.what,
        publisher: installer.publisher,
        publisherNote: installer.publisherNote,
        file,
      });
      continue;
    }
    archives.push(describeArchive(file));
  }

  const msiIndex = archives.findIndex(
    (archive) => archive.title === WINDOWS_MSI.title
  );
  const msi = archives[msiIndex];
  if (msi && !installers.some((item) => item.kind === "windows")) {
    archives.splice(msiIndex, 1);
    installers.push({
      ...WINDOWS_MSI,
      kind: "windows",
      title: "Windows",
      summary: WINDOWS_SUMMARY,
      // With no Setup.exe in the release, the .msi is the installer.
      what: "Installer (.msi)",
      file: msi.file,
    });
  }

  const order = INSTALLERS.map((entry) => entry.kind);
  installers.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
  const archiveOrder = [
    WINDOWS_MSI.title,
    ...ARCHIVE_TARGETS.map((entry) => entry.title),
    LYREBIRD_SOURCE.title,
  ];
  archives.sort((a, b) => {
    const indexA = archiveOrder.indexOf(a.title);
    const indexB = archiveOrder.indexOf(b.title);
    return (
      (indexA === -1 ? archiveOrder.length : indexA) -
        (indexB === -1 ? archiveOrder.length : indexB) ||
      a.file.name.localeCompare(b.file.name)
    );
  });
  return { installers, archives, checksums, releaseJson };
}

/**
 * Every file of a release for the table of all files: the installers, then
 * the other files, then release.json. SHA256SUMS stays out; the page shows
 * it on its own line.
 */
export function listReleaseFiles(
  release: ValidatorRelease
): readonly ValidatorFileEntry[] {
  const { installers, archives, releaseJson } = groupReleaseFiles(release);
  const entries: ValidatorFileEntry[] = installers.map((installer) => ({
    title: installer.title,
    system: installer.system,
    cpu: installer.cpu,
    what: installer.what,
    publisher: installer.publisher,
    publisherNote: installer.publisherNote,
    file: installer.file,
  }));
  entries.push(...archives);
  if (releaseJson) {
    entries.push({
      title: "Release record",
      system: "Any",
      cpu: "",
      what: "release.json: its commit and each program's SHA-256",
      publisher: null,
      publisherNote: null,
      file: releaseJson,
    });
  }
  return entries;
}

/**
 * The two .deb file names for the Linux install command, or null when the
 * release (or the feed) has no pair, so the page never shows a stale name.
 */
export function getDebNames(
  release: ValidatorRelease | undefined
): { readonly x64: string; readonly arm64: string } | null {
  if (!release) {
    return null;
  }
  const { installers } = groupReleaseFiles(release);
  const x64 = installers.find((item) => item.kind === "deb-x64")?.file.name;
  const arm64 = installers.find((item) => item.kind === "deb-arm64")?.file.name;
  return x64 && arm64 ? { x64, arm64 } : null;
}

/** The site path that hands out one file of one release. */
export function getReleaseDownloadPath(
  release: Pick<ValidatorRelease, "version">,
  file: Pick<ValidatorReleaseFile, "name">
): string {
  return `/validator/download/${encodeURIComponent(release.version)}/${encodeURIComponent(file.name)}`;
}

/** "55.1 MB" style sizes, in decimal megabytes like most download pages. */
export function formatFileSize(
  bytes: number | null,
  locale: MessageLocale = DEFAULT_LOCALE
): string | null {
  if (bytes === null) {
    return null;
  }
  if (bytes < 1_000_000) {
    const kilobytes = Math.max(1, Math.round(bytes / 1000));
    return `${formatNumber(locale, kilobytes, { useGrouping: false })} kB`;
  }
  if (locale === DEFAULT_LOCALE) {
    return `${(bytes / 1_000_000).toFixed(1)} MB`;
  }
  return `${formatNumber(locale, bytes / 1_000_000, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })} MB`;
}

/** Keep the feed's calendar day, including the original US ISO display. */
export function formatReleaseDate(
  locale: MessageLocale,
  publishedAt: string
): string {
  const day = publishedAt.slice(0, 10);
  return locale === DEFAULT_LOCALE ? day : formatDate(locale, day);
}

/** The first characters of a commit, as `git log --oneline` shows them. */
export function shortCommit(commit: string | null): string | null {
  return commit ? commit.slice(0, 7) : null;
}
