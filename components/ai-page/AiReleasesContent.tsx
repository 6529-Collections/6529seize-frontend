"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import ReleaseFilesTable, {
  type ReleaseFileRow,
} from "@/components/release-section/ReleaseFilesTable";
import ReleaseHistoryEntry, {
  type ReleaseFact,
} from "@/components/release-section/ReleaseHistoryEntry";
import ReleaseSectionEmpty from "@/components/release-section/ReleaseSectionEmpty";
import { CODE } from "@/components/validator-page/validatorStyles";
import { formatDate } from "@/i18n/format";
import type { MessageLocale } from "@/i18n/locales";
import { t, tRich, type MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/ai-download";
import type {
  AiRelease,
  AiReleaseFeedSnapshot,
  AiSystem,
} from "@/lib/ai-page/releaseFeed";
import {
  getAiDownloadPath,
  groupAiReleaseFiles,
  type AiFileEntry,
} from "@/lib/ai-page/releaseFiles";
import AiPageFrame, { AI_BODY } from "./AiPageFrame";
import { signedByText } from "./AiTrustBadges";
import { formatAiFileSize } from "./formatAiFileSize";

// The list's day, as a calendar date: the same day in every time zone.
const RELEASE_DATE: Intl.DateTimeFormatOptions = {
  year: "numeric",
  month: "long",
  day: "numeric",
};

const SYSTEM_TITLES: Readonly<Record<AiSystem, MessageKey>> = {
  "macos-arm64": "ai.files.family.mac",
  "windows-x64": "ai.files.family.windows",
  "linux-x86_64-cpu": "ai.releases.file.linuxX64",
  "linux-x86_64-cuda": "ai.releases.file.linuxCuda",
  "linux-arm64-cpu": "ai.releases.file.linuxArm64",
  "linux-arm64-cuda": "ai.releases.file.linuxArm64Cuda",
};

function toRow(
  locale: MessageLocale,
  publisher: string,
  release: AiRelease,
  entry: AiFileEntry,
  offered: boolean
): ReleaseFileRow {
  const { file } = entry;
  return {
    name: file.name,
    title: t(
      locale,
      file.system ? SYSTEM_TITLES[file.system] : "ai.releases.file.other"
    ),
    // A package's kind ("Disk image"), or what a release file holds.
    what: file.system ? entry.label : entry.detail,
    size:
      formatAiFileSize(file.size, locale) ??
      t(locale, "ai.releases.sizeUnknown"),
    sha256: file.sha256,
    copyText: {
      copy: t(locale, "ai.code.copy"),
      copied: t(locale, "ai.code.copied"),
      subject: "SHA-256 · " + file.name,
    },
    copyLabel: t(locale, "ai.files.sha256.label", { file: file.name }),
    publisher: file.signedBy
      ? signedByText(locale, publisher, file.signedBy)
      : undefined,
    // Only the newest release's files are handed out.
    href: offered ? getAiDownloadPath(release, file) : undefined,
    downloadLabel: t(locale, "ai.files.download.label", { file: file.name }),
  };
}

function facts(locale: MessageLocale, release: AiRelease): ReleaseFact[] {
  return [
    {
      term: t(locale, "ai.releases.published"),
      value: formatDate(locale, release.date, RELEASE_DATE),
    },
    { term: t(locale, "ai.releases.channel"), value: release.channel },
    ...(release.commit
      ? [
          {
            term: t(locale, "ai.releases.commit"),
            value: <span className="tw-font-mono">{release.commit}</span>,
          },
        ]
      : []),
  ];
}

/**
 * One release. The newest is Latest unless the list calls it unsafe; only
 * its files link to a download.
 */
function Release({
  publisher,
  locale,
  release,
  offered,
}: {
  readonly publisher: string;
  readonly locale: MessageLocale;
  readonly release: AiRelease;
  readonly offered: boolean;
}) {
  const rows = groupAiReleaseFiles(release, locale).groups.flatMap((group) =>
    group.entries.map((entry) =>
      toRow(locale, publisher, release, entry, offered)
    )
  );
  return (
    <ReleaseHistoryEntry
      version={release.version}
      latest={offered ? t(locale, "ai.releases.latest") : undefined}
      unsafe={
        release.unsafeReason
          ? {
              badge: t(locale, "ai.releases.unsafe"),
              line: t(locale, "ai.releases.unsafeLine", {
                reason: release.unsafeReason,
              }),
            }
          : undefined
      }
      facts={facts(locale, release)}
      notes={release.notes}
      filesHeading={t(locale, "ai.releases.files")}
      files={
        rows.length > 0 ? (
          <ReleaseFilesTable
            rows={rows}
            columns={{
              file: t(locale, "ai.releases.column.file"),
              size: t(locale, "ai.releases.column.size"),
              sha256: t(locale, "ai.releases.column.sha256"),
              publisher: t(locale, "ai.releases.column.signer"),
              download: t(locale, "ai.releases.column.download"),
            }}
            downloadText={t(locale, "ai.files.download.text")}
            fullHash
          />
        ) : undefined
      }
    />
  );
}

function ListLinks({ locale }: { readonly locale: MessageLocale }) {
  const link = (key: string, href: string) => (
    <a key={key} href={href} className={CODE}>
      {href}
    </a>
  );
  return (
    <p className={`tw-m-0 ${AI_BODY}`}>
      {tRich(locale, "ai.releases.list", {
        list: link("list", "/ai/releases.json"),
        signature: link("signature", "/ai/releases.json.sig"),
      })}
    </p>
  );
}

/**
 * Every release in 6529 AI's signed release list, newest first, each under
 * its version as anchor, with its notes and each file's full SHA-256.
 */
export default function AiReleasesContent({
  releases,
  state,
  publisher,
}: {
  readonly releases: readonly {
    readonly release: AiRelease;
    readonly offered: boolean;
  }[];
  readonly state: AiReleaseFeedSnapshot["state"];
  readonly publisher: string;
}) {
  const locale = useBrowserLocale();
  return (
    <AiPageFrame
      locale={locale}
      current="releases"
      eyebrow={t(locale, "ai.releases.eyebrow")}
      title={t(locale, "ai.releases.title")}
      lead={t(locale, "ai.releases.lead")}
    >
      <div className="tw-mt-10 tw-flex tw-flex-col tw-gap-10">
        {releases.length === 0 ? (
          <ReleaseSectionEmpty
            tone={state === "error" ? "error" : "info"}
            message={t(
              locale,
              state === "error" ? "ai.releases.unavailable" : "ai.releases.none"
            )}
          />
        ) : (
          releases.map(({ release, offered }) => (
            <Release
              locale={locale}
              key={release.version}
              release={release}
              publisher={publisher}
              offered={offered}
            />
          ))
        )}
        {state === "ok" && <ListLinks locale={locale} />}
      </div>
    </AiPageFrame>
  );
}
