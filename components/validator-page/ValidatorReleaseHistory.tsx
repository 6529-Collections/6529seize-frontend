"use client";

import { ArrowDownTrayIcon } from "@heroicons/react/24/outline";
import type { ReactNode } from "react";

import { ABOUT_CARD_CLASS_NAME } from "@/components/about/AboutLayout";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { getMessageLocale, t, tRich } from "@/i18n/messages";
import "@/i18n/namespaces/validator-files";
import "@/i18n/namespaces/validator-guide";
import type { ValidatorRelease } from "@/lib/validator-page/releaseFeed";
import {
  formatFileSize,
  formatReleaseDate,
  getReleaseDownloadPath,
} from "@/lib/validator-page/releaseFiles";
import ValidatorCopyButton from "./ValidatorCopyButton";
import ValidatorPageFrame, { ValidatorPageHeader } from "./ValidatorPageFrame";
import { SECONDARY_BUTTON } from "./validatorStyles";

const BODY = "tw-text-base tw-leading-7 tw-text-iron-300";
const LINK =
  "tw-font-medium tw-text-primary-300 tw-underline tw-decoration-primary-300/40 tw-underline-offset-4 hover:tw-decoration-primary-300";
const CODE =
  "tw-break-words tw-rounded tw-bg-iron-900 tw-px-1.5 tw-py-0.5 tw-font-mono tw-text-[0.85em] tw-text-iron-100";

function MetaRow({
  term,
  children,
}: {
  readonly term: string;
  readonly children: ReactNode;
}) {
  return (
    <div className="tw-grid tw-gap-1 sm:tw-grid-cols-[8rem_1fr] sm:tw-gap-3">
      <dt className="tw-text-sm tw-font-semibold tw-text-iron-400">{term}</dt>
      <dd className="tw-m-0 tw-min-w-0 tw-break-all tw-text-sm tw-leading-6 tw-text-iron-200">
        {children}
      </dd>
    </div>
  );
}

function ReleaseEntry({
  release,
  isLatest,
}: {
  readonly release: ValidatorRelease;
  readonly isLatest: boolean;
}) {
  const locale = useBrowserLocale();
  const headingId = `release-${release.version}`;
  return (
    <article
      // The feed's notes_url links here: /validator/releases#0.1.0-rc.6.
      id={release.version}
      aria-labelledby={headingId}
      className={`${ABOUT_CARD_CLASS_NAME} tw-scroll-mt-24 tw-p-5 sm:tw-p-6`}
    >
      <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-3">
        <h2
          id={headingId}
          className="tw-m-0 tw-font-mono tw-text-xl tw-font-semibold tw-text-iron-50"
        >
          {release.version}
        </h2>
        {isLatest && (
          <span className="tw-rounded-full tw-border tw-border-solid tw-border-primary-400/40 tw-bg-primary-500/10 tw-px-2.5 tw-py-0.5 tw-text-xs tw-font-semibold tw-text-iron-100">
            {t(locale, "validatorFiles.history.latest")}
          </span>
        )}
        {release.unsafeReason && (
          <span className="tw-rounded-full tw-border tw-border-solid tw-border-error/40 tw-bg-error/10 tw-px-2.5 tw-py-0.5 tw-text-xs tw-font-semibold tw-text-iron-100">
            {t(locale, "validatorFiles.history.unsafe")}
          </span>
        )}
      </div>
      {release.unsafeReason && (
        <p className={`tw-mb-0 tw-mt-3 ${BODY}`}>
          <strong className="tw-font-semibold tw-text-error">
            {t(locale, "validatorFiles.history.unsafeReason")}
          </strong>{" "}
          <span lang="en-US">{release.unsafeReason}</span>
        </p>
      )}
      <dl className="tw-mb-0 tw-mt-4 tw-grid tw-gap-2">
        <MetaRow term={t(locale, "validatorFiles.history.published")}>
          {formatReleaseDate(locale, release.publishedAt)}
        </MetaRow>
        <MetaRow term={t(locale, "validatorFiles.history.channel")}>
          {release.channel}
        </MetaRow>
        {release.commit && (
          <MetaRow term={t(locale, "validatorFiles.history.commit")}>
            <span className="tw-font-mono">{release.commit}</span>
          </MetaRow>
        )}
        {release.softwareId && (
          <MetaRow term={t(locale, "validatorFiles.history.softwareId")}>
            <span className="tw-font-mono">{release.softwareId}</span>
          </MetaRow>
        )}
      </dl>
      {release.notes && (
        <p
          lang="en-US"
          className={`tw-mb-0 tw-mt-4 tw-whitespace-pre-line ${BODY}`}
        >
          {release.notes}
        </p>
      )}
      <h3 className="tw-mb-3 tw-mt-6 tw-text-base tw-font-semibold tw-text-iron-50">
        {t(locale, "validatorFiles.history.files")}
      </h3>

      <ul className="tw-m-0 tw-list-none tw-divide-x-0 tw-divide-y tw-divide-solid tw-divide-white/[0.06] tw-border-0 tw-border-y tw-border-solid tw-border-white/[0.06] tw-p-0">
        {release.files.map((file) => {
          const size = formatFileSize(file.size, locale);
          return (
            <li
              key={file.name}
              className="tw-flex tw-flex-col tw-gap-2 tw-py-3"
            >
              <div className="tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-x-3 tw-gap-y-2">
                <span className="tw-min-w-0">
                  <span className="tw-break-all tw-font-mono tw-text-sm tw-text-iron-100">
                    {file.name}
                  </span>
                  {size && (
                    <span className="tw-ml-3 tw-text-sm tw-text-iron-500">
                      {size}
                    </span>
                  )}
                </span>
                {isLatest && (
                  <a
                    href={getReleaseDownloadPath(release, file)}
                    className={SECONDARY_BUTTON}
                    aria-label={t(locale, "validator.files.download.label", {
                      file: file.name,
                    })}
                  >
                    <ArrowDownTrayIcon
                      aria-hidden="true"
                      className="tw-size-4"
                    />
                    {t(locale, "validator.files.download.text")}
                  </a>
                )}
              </div>
              <div className="tw-flex tw-items-start tw-gap-3">
                <code className="tw-min-w-0 tw-flex-1 tw-break-all tw-font-mono tw-text-[13px] tw-leading-5 tw-text-iron-300">
                  {file.sha256}
                </code>
                <ValidatorCopyButton
                  value={file.sha256}
                  label={t(locale, "validatorFiles.history.checksum", {
                    file: file.name,
                    version: release.version,
                  })}
                />
              </div>
            </li>
          );
        })}
      </ul>
    </article>
  );
}

export default function ValidatorReleaseHistory({
  releases,
  offeredIndex,
  failed,
}: {
  readonly releases: readonly ValidatorRelease[];
  readonly offeredIndex: number;
  readonly failed: boolean;
}) {
  const locale = useBrowserLocale();
  return (
    <ValidatorPageFrame
      current="releases"
      lang={getMessageLocale(locale, "validatorFiles.history.title")}
    >
      <ValidatorPageHeader
        eyebrow={t(locale, "validator.files.build.releasesLink")}
        title={t(locale, "validatorFiles.history.title")}
      >
        <p className={`tw-mb-0 tw-mt-4 tw-max-w-2xl ${BODY}`}>
          {tRich(locale, "validatorFiles.history.intro", {
            feed: (
              <a key="feed" href="/validator/releases.json" className={LINK}>
                releases.json
              </a>
            ),
            signature: (
              <a
                key="signature"
                href="/validator/releases.json.sig"
                className={LINK}
              >
                releases.json.sig
              </a>
            ),
          })}
        </p>
      </ValidatorPageHeader>
      {releases.length === 0 ? (
        <p className={`${ABOUT_CARD_CLASS_NAME} tw-m-0 tw-p-5 ${BODY}`}>
          {t(
            locale,
            failed ? "validator.guide.error" : "validatorFiles.history.empty"
          )}
        </p>
      ) : (
        <div className="tw-grid tw-gap-5">
          {releases.map((release, index) => (
            <ReleaseEntry
              key={release.version}
              release={release}
              isLatest={index === offeredIndex}
            />
          ))}
        </div>
      )}
      <p className="tw-mb-0 tw-mt-8 tw-text-sm tw-leading-6 tw-text-iron-500">
        {tRich(locale, "validatorFiles.history.check", {
          mac: (
            <code key="mac" className={CODE}>
              shasum -a 256 &lt;file&gt;
            </code>
          ),
          windows: (
            <code key="windows" className={CODE}>
              Get-FileHash &lt;file&gt;
            </code>
          ),
          linux: (
            <code key="linux" className={CODE}>
              sha256sum &lt;file&gt;
            </code>
          ),
        })}
      </p>
    </ValidatorPageFrame>
  );
}
