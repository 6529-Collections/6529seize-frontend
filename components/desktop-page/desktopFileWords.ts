import type { ReleaseFileRow } from "@/components/release-section/ReleaseFilesTable";
import { DEFAULT_LOCALE, type MessageLocale } from "@/i18n/locales";
import { t, type MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/desktop-download";
import type {
  DesktopFileEntry,
  DesktopFileKind,
} from "@/lib/desktop-releases/releaseFiles";
import { formatReleaseFileSize } from "@/lib/release-section/fileSize";

const KIND_WORDS: Readonly<
  Record<
    DesktopFileKind,
    { readonly title: MessageKey; readonly what: MessageKey }
  >
> = {
  windows: {
    title: "desktopPage.files.kind.windows.title",
    what: "desktopPage.files.kind.windows.what",
  },
  macos: {
    title: "desktopPage.files.kind.macos.title",
    what: "desktopPage.files.kind.macos.what",
  },
  linux: {
    title: "desktopPage.files.kind.linux.title",
    what: "desktopPage.files.kind.linux.what",
  },
  "macos-earlier-name": {
    title: "desktopPage.files.kind.macosEarlierName.title",
    what: "desktopPage.files.kind.macosEarlierName.what",
  },
  "macos-arm64": {
    title: "desktopPage.files.kind.macosArm64.title",
    what: "desktopPage.files.kind.macosArm64.what",
  },
  checksums: {
    title: "desktopPage.files.kind.checksums.title",
    what: "desktopPage.files.kind.checksums.what",
  },
  other: {
    title: "desktopPage.files.kind.other.title",
    what: "desktopPage.files.kind.other.what",
  },
};

/** "86.0 MB"; null when the list gives no size. */
export function formatDesktopFileSize(
  bytes: number | null,
  locale: MessageLocale = DEFAULT_LOCALE
): string | null {
  return formatReleaseFileSize(locale, bytes, {
    kb: "desktopPage.files.size.kb",
    mb: "desktopPage.files.size.mb",
    gb: "desktopPage.files.size.gb",
  });
}

/**
 * A file's row in a table of a release's files; `href` is its download
 * link, or undefined for a release whose files are not handed out.
 */
export function toDesktopFileRow(
  entry: DesktopFileEntry,
  href: string | undefined,
  locale: MessageLocale = DEFAULT_LOCALE
): ReleaseFileRow {
  const { file } = entry;
  const words = KIND_WORDS[entry.kind];
  const copyLabel = t(locale, "desktopPage.files.sha256.copyLabel", {
    file: file.name,
  });
  return {
    name: file.name,
    title: t(locale, words.title),
    what: t(locale, words.what),
    size:
      formatDesktopFileSize(file.size, locale) ??
      t(locale, "desktopPage.files.size.unknown"),
    sha256: file.sha256,
    copyLabel,
    ...(locale === DEFAULT_LOCALE
      ? {}
      : {
          copyText: {
            copy: t(locale, "common.copy"),
            copied: t(locale, "common.copied"),
            subject: copyLabel,
          },
        }),
    href,
    downloadLabel: t(locale, "desktopPage.files.download.label", {
      file: file.name,
    }),
  };
}

/** The headings of a table of a release's files. */
export function desktopFileColumns(locale: MessageLocale = DEFAULT_LOCALE) {
  return {
    file: t(locale, "desktopPage.files.column.file"),
    size: t(locale, "desktopPage.files.column.size"),
    sha256: t(locale, "desktopPage.files.column.sha256"),
    download: t(locale, "desktopPage.files.column.download"),
  };
}
