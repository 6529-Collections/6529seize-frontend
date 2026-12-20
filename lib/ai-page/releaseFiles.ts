import { DEFAULT_LOCALE, type MessageLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/ai-download";
import type { AiRelease, AiReleaseFile, AiSystem } from "./releaseFeed";

/** The packages the page offers as a button, one per system. */
export type AiInstallerKind =
  | "macos"
  | "windows"
  | "linux-x64"
  | "linux-x64-cuda"
  | "linux-arm64"
  | "linux-arm64-cuda";

/** File names in code-unit order: technical names, not words to collate. */
function compareNames(a: string, b: string): number {
  if (a === b) {
    return 0;
  }
  return a < b ? -1 : 1;
}

/** The groups of the downloads list. */
export type AiFileFamily = "mac" | "windows" | "linux" | "checks";

export type AiFileEntry = {
  readonly family: AiFileFamily;
  /** What kind of file it is: "Disk image", "Debian package". */
  readonly label: string;
  /** Who it is for, or what it holds: "x86-64 · NVIDIA GPU (CUDA)". */
  readonly detail: string;
  readonly file: AiReleaseFile;
};

export type AiInstaller = AiFileEntry & {
  readonly kind: AiInstallerKind;
  /** The system it needs, in a line: "macOS 13.3 or later, Apple silicon". */
  readonly needs: string;
};

type InstallerRule = Omit<AiInstaller, "file"> & {
  readonly system: AiSystem;
  readonly pattern: RegExp;
};

function getInstallers(locale: MessageLocale) {
  const DEB = t(locale, "ai.files.description.debian");
  const DEB_NEEDS = t(locale, "ai.files.description.debianNeeds");

  const INSTALLERS: readonly InstallerRule[] = [
    {
      kind: "macos",
      family: "mac",
      system: "macos-arm64",
      pattern: /\.dmg$/,
      label: t(locale, "ai.files.description.disk"),
      detail: "Apple silicon",
      needs: t(locale, "ai.files.description.macNeeds"),
    },
    {
      kind: "windows",
      family: "windows",
      system: "windows-x64",
      pattern: /-setup\.exe$/,
      label: t(locale, "ai.files.description.installer"),
      detail: t(locale, "ai.files.description.windowsDetail"),
      needs: t(locale, "ai.files.description.windowsNeeds"),
    },
    {
      kind: "linux-x64",
      family: "linux",
      system: "linux-x86_64-cpu",
      pattern: /_amd64\.deb$/,
      label: DEB,
      detail: DEB_NEEDS,
      needs: t(locale, "ai.files.description.linuxX64"),
    },
    {
      kind: "linux-x64-cuda",
      family: "linux",
      system: "linux-x86_64-cuda",
      pattern: /_amd64\.deb$/,
      label: DEB,
      detail: DEB_NEEDS,
      needs: t(locale, "ai.files.description.linuxCuda"),
    },
    {
      kind: "linux-arm64",
      family: "linux",
      system: "linux-arm64-cpu",
      pattern: /_arm64\.deb$/,
      label: DEB,
      detail: DEB_NEEDS,
      needs: t(locale, "ai.files.description.linuxArm"),
    },
    // 64-bit ARM with an NVIDIA GPU, such as NVIDIA's DGX Spark.
    {
      kind: "linux-arm64-cuda",
      family: "linux",
      system: "linux-arm64-cuda",
      pattern: /_arm64\.deb$/,
      label: DEB,
      detail: DEB_NEEDS,
      needs: t(locale, "ai.files.description.linuxArmCuda"),
    },
  ];

  return INSTALLERS;
}
function describeOther(
  file: AiReleaseFile,
  locale: MessageLocale
): AiFileEntry {
  const ARCHIVE_DETAILS: Readonly<Record<AiSystem, string>> = {
    "macos-arm64": "Apple silicon",
    "windows-x64": t(locale, "ai.files.description.windowsDetail"),
    "linux-x86_64-cpu": t(locale, "ai.files.description.linux"),
    "linux-x86_64-cuda": t(locale, "ai.files.description.linux"),
    "linux-arm64-cpu": t(locale, "ai.files.description.linux"),
    "linux-arm64-cuda": t(locale, "ai.files.description.linux"),
  };

  const FAMILY_OF_SYSTEM: Readonly<Record<AiSystem, AiFileFamily>> = {
    "macos-arm64": "mac",
    "windows-x64": "windows",
    "linux-x86_64-cpu": "linux",
    "linux-x86_64-cuda": "linux",
    "linux-arm64-cpu": "linux",
    "linux-arm64-cuda": "linux",
  };

  const CHECK_FILES: Readonly<Record<string, string>> = {
    SHA256SUMS: t(locale, "ai.files.description.sums"),
    "SHA256SUMS.sig": t(locale, "ai.files.description.signature"),
    "manifest.json": t(locale, "ai.files.description.manifest"),
    "NOTES.md": t(locale, "ai.files.description.notes"),
  };

  if (file.system) {
    return {
      family: FAMILY_OF_SYSTEM[file.system],
      label: file.name.endsWith(".tar.gz")
        ? t(locale, "ai.files.description.archive")
        : t(locale, "ai.files.description.other"),
      detail: ARCHIVE_DETAILS[file.system],
      file,
    };
  }
  return {
    family: "checks",
    label: file.name,
    detail: CHECK_FILES[file.name] ?? t(locale, "ai.files.description.other"),
    file,
  };
}

type AiFileGroup = {
  readonly family: AiFileFamily;
  readonly entries: readonly AiFileEntry[];
};

type AiReleaseDownloads = {
  /** The buttons, in the order of INSTALLERS. */
  readonly installers: readonly AiInstaller[];
  /** Every file, by system: Mac, Windows, Linux, then the checks. */
  readonly groups: readonly AiFileGroup[];
};

const FAMILY_ORDER: readonly AiFileFamily[] = [
  "mac",
  "windows",
  "linux",
  "checks",
];

/**
 * Sorts a release's files into the page's buttons, by the system the feed
 * names and the file's name, and into groups for the downloads list.
 */
export function groupAiReleaseFiles(
  release: AiRelease,
  locale: MessageLocale = DEFAULT_LOCALE
): AiReleaseDownloads {
  const INSTALLERS = getInstallers(locale);
  const installers: AiInstaller[] = [];
  const others: AiFileEntry[] = [];
  for (const file of release.files) {
    const rule = INSTALLERS.find(
      (entry) => entry.system === file.system && entry.pattern.test(file.name)
    );
    if (rule && !installers.some((item) => item.kind === rule.kind)) {
      installers.push({
        kind: rule.kind,
        family: rule.family,
        label: rule.label,
        detail: rule.detail,
        needs: rule.needs,
        file,
      });
    } else {
      others.push(describeOther(file, locale));
    }
  }
  const order = INSTALLERS.map((entry) => entry.kind);
  installers.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
  // The archives in the buttons' order (x86-64, its CUDA, ARM64, its
  // CUDA), then by name.
  const systemOrder = INSTALLERS.map((entry) => entry.system);
  const rank = (entry: AiFileEntry) => {
    const index = entry.file.system
      ? systemOrder.indexOf(entry.file.system)
      : -1;
    return index === -1 ? systemOrder.length : index;
  };
  others.sort(
    (a, b) => rank(a) - rank(b) || compareNames(a.file.name, b.file.name)
  );
  const groups = FAMILY_ORDER.map((family) => ({
    family,
    entries: [
      ...installers.filter((entry) => entry.family === family),
      ...others.filter((entry) => entry.family === family),
    ],
  })).filter((group) => group.entries.length > 0);
  return { installers, groups };
}

// How a Mac file's `signed` text begins and ends, in lower case.
const DEVELOPER_ID = "developer id application:";
const NOTARIZED = "notarized by apple";

/**
 * The feed's `signed` text as the badges show it: who signed the file, and
 * whether Apple notarized it. "Developer ID Application: 6529 Collection
 * LLC, notarized by Apple" reads as 6529 Collection LLC, notarized.
 */
export function describeCodeSignature(signed: string | null): {
  readonly signer: string | null;
  readonly notarized: boolean;
} {
  if (!signed) {
    return { signer: null, notarized: false };
  }
  let signer = signed.trim();
  const notarized = signer.toLowerCase().endsWith(NOTARIZED);
  if (notarized) {
    signer = signer.slice(0, -NOTARIZED.length).trimEnd();
    if (signer.endsWith(",")) {
      signer = signer.slice(0, -1);
    }
  }
  if (signer.toLowerCase().startsWith(DEVELOPER_ID)) {
    signer = signer.slice(DEVELOPER_ID.length);
  }
  signer = signer.trim();
  return { signer: signer || null, notarized };
}

/** The site path that hands out one file of the newest release. */
export function getAiDownloadPath(
  release: Pick<AiRelease, "version">,
  file: Pick<AiReleaseFile, "name">
): string {
  return `/ai/download/${encodeURIComponent(release.version)}/${encodeURIComponent(file.name)}`;
}
