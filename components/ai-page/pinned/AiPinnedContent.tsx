"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import type { ReactNode } from "react";
import { formatNumber, formatUtcDate } from "@/i18n/format";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/ai-download";
import type { getAiPinnedCounts, AiPinnedSnapshot } from "@/lib/ai-page/pinned";
import { formatTotal } from "./pinnedCopy";
import { LINK } from "@/components/validator-page/validatorStyles";
import ValidatorFold from "@/components/validator-page/ValidatorFold";
import AiPageFrame, { AI_CARD, AI_H2, AI_MUTED } from "../AiPageFrame";
import { formatAiFileSize } from "../formatAiFileSize";
import InlineText from "../InlineText";
import AiPinnedCid from "./AiPinnedCid";
const GITHUB = "https://github.com";
function Stat({
  label,
  value,
  note,
}: {
  readonly label: string;
  readonly value: string;
  readonly note?: string | undefined;
}) {
  return (
    <div className={`${AI_CARD} tw-flex tw-flex-col tw-gap-1 tw-p-4`}>
      <dt className="tw-text-xs tw-font-medium tw-text-iron-400">{label}</dt>
      <dd className="tw-m-0 tw-text-2xl tw-font-semibold tw-tabular-nums tw-tracking-tight tw-text-iron-50">
        {value}
      </dd>
      {note && (
        <dd className="tw-m-0 tw-text-xs tw-tabular-nums tw-text-iron-500">
          {note}
        </dd>
      )}
    </div>
  );
}

/**
 * /ai/models/pinned: every model 6529 has pinned on its IPFS origin for
 * 6529 AI, from a snapshot of the public 6529-ai repository: the counts,
 * where the list comes from, how to pin them, the folded "How to read this
 * page" notes, the entries in a table that opens to each one's files, and
 * the folders the registry leaves out.
 */
export default function AiPinnedContent({
  source,
  origin,
  counts,
  other,
  pinning,
  children,
}: {
  readonly source: Pick<
    AiPinnedSnapshot["source"],
    "repository" | "commit" | "date"
  >;
  readonly origin: Pick<
    AiPinnedSnapshot["origin"],
    "files" | "folders" | "bytes"
  >;
  readonly counts: ReturnType<typeof getAiPinnedCounts>;
  readonly other: AiPinnedSnapshot["other"];
  readonly pinning: ReactNode;
  readonly children: ReactNode;
}) {
  const locale = useBrowserLocale();
  const commitUrl = `${GITHUB}/${source.repository}/tree/${source.commit}`;
  const leftOutUrl = `${GITHUB}/${source.repository}/blob/${source.commit}/pins/registry/left-out.tsv`;
  const copy = {
    copy: t(locale, "ai.pinned.copy"),
    copied: t(locale, "ai.pinned.copied"),
    failed: t(locale, "ai.pinned.copyFailed"),
  };
  return (
    <AiPageFrame
      locale={locale}
      current="models"
      wide
      eyebrow={t(locale, "ai.pinned.eyebrow")}
      title={t(locale, "ai.pinned.title")}
      lead={t(locale, "ai.pinned.lead")}
    >
      <dl className="tw-m-0 tw-mt-6 tw-grid tw-grid-cols-2 tw-gap-3 lg:tw-grid-cols-4">
        <Stat
          label={t(locale, "ai.pinned.stat.entries")}
          value={formatNumber(locale, counts.entries)}
        />
        <Stat
          label={t(locale, "ai.pinned.stat.serves")}
          value={formatNumber(locale, counts.serves)}
        />
        <Stat
          label={t(locale, "ai.pinned.stat.conditional")}
          value={formatNumber(locale, counts.conditional)}
        />
        <Stat
          label={t(locale, "ai.pinned.stat.origin")}
          value={formatTotal(locale, origin.bytes)}
          note={t(locale, "ai.pinned.stat.originNote", {
            files: formatNumber(locale, origin.files),
            folders: formatNumber(locale, origin.folders),
          })}
        />
      </dl>

      <section
        aria-labelledby="pinned-index"
        className={`${AI_CARD} tw-mt-3 tw-flex tw-flex-col tw-gap-3 tw-p-4 sm:tw-p-5`}
      >
        <h2 id="pinned-index" className={AI_H2}>
          {t(locale, "ai.pinned.index.title")}
        </h2>
        <p className={`${AI_MUTED} tw-m-0`}>
          {t(locale, "ai.pinned.index.body", {
            count: formatNumber(locale, counts.limited),
          })}
        </p>
        <p className="tw-m-0 tw-text-xs tw-leading-5 tw-text-iron-500">
          {t(locale, "ai.pinned.source", {
            repository: source.repository,
            commit: source.commit.slice(0, 7),
            date: formatUtcDate(locale, source.date),
          })}{" "}
          <a
            href={commitUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={LINK}
          >
            GitHub
          </a>
        </p>
      </section>

      {pinning}

      <div className="tw-mt-6">
        <ValidatorFold
          id="how-to-read"
          title={t(locale, "ai.pinned.notes")}
          small
        >
          <ul className="tw-m-0 tw-flex tw-flex-col tw-gap-3 tw-pl-5">
            {[
              t(locale, "ai.pinned.notes.cids"),
              t(locale, "ai.pinned.notes.serves", {
                notServed: formatNumber(locale, counts.notServed),
                pytorch: formatNumber(locale, counts.pytorch),
                noRoute: formatNumber(locale, counts.noRoute),
                engineStops: formatNumber(locale, counts.engineStops),
              }),
              t(locale, "ai.pinned.notes.conditional", {
                count: formatNumber(locale, counts.limited),
              }),
              t(locale, "ai.pinned.notes.refusals", {
                count: formatNumber(locale, counts.refusalsRemoved),
              }),
              t(locale, "ai.pinned.notes.audit"),
            ].map((line) => (
              <li key={line} className={`${AI_MUTED} marker:tw-text-iron-600`}>
                <InlineText text={line} />
              </li>
            ))}
          </ul>
        </ValidatorFold>
      </div>

      <div className="tw-mt-6 tw-min-w-0">{children}</div>

      {other.length > 0 && (
        <section aria-labelledby="pinned-other" className="tw-mt-12">
          <h2 id="pinned-other" className={AI_H2}>
            {t(locale, "ai.pinned.other.title")}
          </h2>
          <p className={`${AI_MUTED} tw-mb-4 tw-mt-2`}>
            {t(locale, "ai.pinned.other.lead")}{" "}
            <a
              href={leftOutUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={LINK}
            >
              left-out.tsv
            </a>
          </p>
          <ul className="tw-m-0 tw-grid tw-list-none tw-gap-3 tw-p-0 md:tw-grid-cols-2">
            {other.map((folder) => (
              <li
                key={folder.folder}
                className={`${AI_CARD} tw-flex tw-min-w-0 tw-flex-col tw-gap-1.5 tw-p-4`}
              >
                <div className="tw-flex tw-flex-wrap tw-items-baseline tw-justify-between tw-gap-2">
                  <span className="tw-break-all tw-font-mono tw-text-[13px] tw-font-medium tw-text-iron-50">
                    {folder.folder}
                  </span>
                  <span className="tw-text-xs tw-tabular-nums tw-text-iron-400">
                    {t(locale, "ai.pinned.detail.filesCount", {
                      count: formatNumber(locale, folder.files),
                    })}{" "}
                    · {formatAiFileSize(folder.bytes, locale)}
                  </span>
                </div>
                {folder.dirCid ? (
                  <AiPinnedCid
                    cid={folder.dirCid}
                    text={copy}
                    label={t(locale, "ai.pinned.copyLabel", {
                      what: t(locale, "ai.pinned.copyWhat.folder"),
                      name: folder.folder,
                    })}
                  />
                ) : (
                  <span className="tw-text-xs tw-font-medium tw-text-iron-400">
                    {t(locale, "ai.pinned.other.incomplete")}
                  </span>
                )}
                <p className="tw-m-0 tw-text-sm tw-leading-6 tw-text-iron-400">
                  {t(locale, `ai.pinned.other.${folder.reason}`)}
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </AiPageFrame>
  );
}
