"use client";

import {
  ArrowDownTrayIcon,
  ChevronDownIcon,
} from "@heroicons/react/24/outline";
import { useQuery } from "@tanstack/react-query";
import Image from "next/image";
import { useId, useSyncExternalStore } from "react";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import type { MessageLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import { getDesktopPlatform } from "./desktopPlatform";
import styles from "./DesktopAppDownloads.module.css";
import {
  fetchDesktopAppVersions,
  type DesktopAppVersion,
  type DesktopDownload,
  type DesktopRelease,
} from "./appDownloads";

// Platform is stable for this document; the null server snapshot defers OS
// detection until hydration without changing later manual accordion choices.
const subscribeToPlatform = () => () => undefined;
const getServerPlatform = () => null;
const getClientPlatform = () => getDesktopPlatform(navigator);
const FOCUS =
  "focus:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400 focus-visible:tw-ring-offset-2 focus-visible:tw-ring-offset-iron-950";

function observeDisclosureContent(content: HTMLDivElement | null) {
  if (!content) return;
  const disclosure = content.closest("details");
  if (!disclosure) return;
  // Attribute observers run before paint, including when native name grouping
  // closes a sibling. Do not wait for the separately queued toggle event.
  const syncInert = () => content.toggleAttribute("inert", !disclosure.open);
  syncInert();
  const observer = new MutationObserver(syncInert);
  observer.observe(disclosure, { attributes: true, attributeFilter: ["open"] });
  return () => observer.disconnect();
}

export function DesktopAppDownloads({
  platformResetKey = 0,
}: {
  readonly platformResetKey?: number;
}) {
  const locale = useBrowserLocale();
  const platform = useSyncExternalStore(
    subscribeToPlatform,
    getClientPlatform,
    getServerPlatform
  );
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["desktop-app-versions"],
    queryFn: ({ signal }) => fetchDesktopAppVersions(signal),
    staleTime: 5 * 60 * 1000,
    retry: 1,
    retryDelay: 1_000,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });

  if (isLoading) {
    return (
      <div className="tw-grid tw-gap-3 tw-px-5 tw-pb-5 sm:tw-px-6">
        <output className="tw-sr-only">
          {t(locale, "apps.desktop.loading")}
        </output>
        {["windows", "mac", "linux"].map((platform) => (
          <div
            key={platform}
            aria-hidden="true"
            className="tw-h-[70px] tw-animate-pulse tw-rounded-lg tw-bg-iron-800/70 motion-reduce:tw-animate-none"
          />
        ))}
      </div>
    );
  }
  if (!data)
    return <DownloadError locale={locale} onRetry={() => void refetch()} />;

  return (
    <div>
      {isError && (
        <DownloadError locale={locale} partial onRetry={() => void refetch()} />
      )}
      {data.map((app) => (
        <PlatformDownloads
          locale={locale}
          key={`${app.name}-${platformResetKey}`}
          app={app}
          initiallyOpen={app.name === platform}
          onRetry={() => void refetch()}
        />
      ))}
    </div>
  );
}

function DownloadError({
  locale,
  onRetry,
  partial = false,
}: {
  readonly locale: MessageLocale;
  readonly onRetry: () => void;
  readonly partial?: boolean;
}) {
  return (
    <div className="tw-px-5 tw-py-4 tw-text-sm tw-text-iron-300 sm:tw-px-6">
      <output className="tw-block tw-leading-6">
        {t(
          locale,
          partial ? "apps.desktop.partialError" : "apps.desktop.error"
        )}
      </output>
      <button
        type="button"
        onClick={onRetry}
        className={`tw-mt-2 tw-min-h-8 tw-min-w-11 tw-rounded-md tw-border-0 tw-bg-transparent tw-px-1 tw-text-sm tw-text-iron-50 tw-underline tw-underline-offset-4 touch-only:tw-min-h-11 ${FOCUS}`}
      >
        {t(locale, "apps.desktop.retry")}
      </button>
    </div>
  );
}

function PlatformDownloads({
  locale,
  app,
  initiallyOpen,
  onRetry,
}: {
  readonly locale: MessageLocale;
  readonly app: DesktopAppVersion;
  readonly initiallyOpen: boolean;
  readonly onRetry: () => void;
}) {
  const platformId = useId();
  return (
    <details
      name="desktop-download-platform"
      open={initiallyOpen}
      className={`${styles["disclosure"] ?? ""} tw-group/platform tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-white/10`}
    >
      <summary
        className={`tw-flex tw-min-h-[70px] tw-cursor-pointer tw-list-none tw-items-center tw-gap-3 tw-px-5 tw-py-4 hover:tw-bg-iron-900/60 sm:tw-px-6 [&::-webkit-details-marker]:tw-hidden ${FOCUS}`}
      >
        <span className="tw-flex tw-size-10 tw-shrink-0 tw-items-center tw-justify-center tw-rounded-md tw-bg-white">
          <Image
            unoptimized
            src={app.image}
            alt=""
            width={28}
            height={28}
            className="tw-size-7 tw-object-contain"
          />
        </span>
        <span
          id={platformId}
          className="tw-flex-1 tw-text-base tw-font-semibold tw-text-iron-50"
        >
          {app.displayName}
        </span>
        <ChevronDownIcon
          aria-hidden="true"
          className="tw-size-4 tw-shrink-0 tw-text-iron-300 group-open/platform:tw-rotate-180 motion-safe:tw-transition-transform motion-safe:tw-duration-[180ms] motion-safe:tw-ease-out"
        />
      </summary>
      <div ref={observeDisclosureContent} inert={!initiallyOpen}>
        <div className="tw-px-5 tw-pb-5 sm:tw-pl-[76px] sm:tw-pr-6">
          {app.releases.map((release) => (
            <ReleaseDownloads
              platformId={platformId}
              locale={locale}
              key={`${release.version}-${release.legacyMac}`}
              app={app}
              release={release}
            />
          ))}
        </div>
        {app.hasUnavailableRelease && (
          <DownloadError
            locale={locale}
            partial={app.releases.length > 0}
            onRetry={onRetry}
          />
        )}
      </div>
    </details>
  );
}

function ReleaseDownloads({
  platformId,
  locale,
  app,
  release,
}: {
  readonly locale: MessageLocale;
  readonly app: DesktopAppVersion;
  readonly release: DesktopRelease;
  readonly platformId: string;
}) {
  const versionId = useId();
  return (
    <section className="tw-pt-3 [&+section]:tw-mt-4 [&+section]:tw-border-x-0 [&+section]:tw-border-b-0 [&+section]:tw-border-t [&+section]:tw-border-solid [&+section]:tw-border-white/10 [&+section]:tw-pt-4">
      <div className="tw-mb-1 tw-flex tw-flex-wrap tw-items-center tw-gap-2">
        <h3
          id={versionId}
          className="tw-m-0 tw-text-sm tw-font-semibold tw-leading-6 tw-text-iron-50"
        >
          {t(locale, "apps.desktop.version", { version: release.version })}
        </h3>
      </div>
      {release.minimumMacOS !== undefined && (
        <p className="tw-mb-2 tw-mt-0 tw-text-xs tw-leading-5 tw-text-iron-300">
          {t(
            locale,
            release.legacyMac
              ? "apps.desktop.mac12Requirement"
              : "apps.desktop.macRequirement",
            { version: release.minimumMacOS }
          )}
        </p>
      )}
      {app.name === "linux" && (
        <p className="tw-mb-2 tw-mt-0 tw-text-xs tw-text-iron-300">
          {t(locale, "apps.desktop.file.x64")}
        </p>
      )}
      <div>
        {release.downloads.map((file) => (
          <DownloadRow
            platformId={platformId}
            versionId={versionId}
            locale={locale}
            key={file.fileName}
            app={app}
            release={release}
            file={file}
          />
        ))}
      </div>
      {release.legacyMac && (
        <p className="tw-mb-0 tw-mt-4 tw-text-xs tw-leading-5 tw-text-iron-300">
          {t(locale, "apps.desktop.macRecovery", {
            version: release.version,
          })}
        </p>
      )}
    </section>
  );
}

function DownloadRow({
  platformId,
  versionId,
  locale,
  app,
  release,
  file,
}: {
  readonly locale: MessageLocale;
  readonly app: DesktopAppVersion;
  readonly release: DesktopRelease;
  readonly file: DesktopDownload;
  readonly platformId: string;
  readonly versionId: string;
}) {
  const fileId = useId();
  const downloadId = useId();
  const mirrorId = useId();
  const label = t(locale, `apps.desktop.file.${file.label}`);
  const download = t(locale, "apps.desktop.download");
  const mirror = t(locale, "apps.desktop.mirror");
  const details = {
    platform: app.displayName,
    version: release.version,
    file: label,
  };

  // Some translations inflect the action differently in a full sentence.
  // In that case, name the link from its visible text and row headings.
  const linkName = (id: string, action: string, fullName: string) =>
    fullName.includes(action)
      ? { "aria-label": fullName }
      : { "aria-labelledby": `${id} ${platformId} ${versionId} ${fileId}` };

  return (
    <div className="tw-grid tw-min-h-11 tw-grid-cols-1 tw-items-center tw-gap-x-6 tw-gap-y-1.5 tw-py-1.5 sm:tw-grid-cols-[minmax(8rem,1fr)_auto]">
      <div id={fileId} className="tw-min-w-0 tw-text-sm tw-text-iron-50">
        {label}
      </div>
      <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-3">
        <a
          href={file.url}
          target="_blank"
          rel="noopener noreferrer"
          {...linkName(
            downloadId,
            download,
            t(locale, "apps.desktop.fileDownloadAria", details)
          )}
          className={`tw-inline-flex tw-min-h-[30px] tw-items-center tw-gap-1.5 tw-rounded-md tw-border tw-border-solid tw-border-iron-100 tw-bg-iron-100 tw-px-2 tw-py-1 tw-text-xs tw-font-semibold tw-leading-[18px] tw-text-iron-950 tw-no-underline hover:tw-border-iron-400 hover:tw-bg-iron-300 hover:tw-text-iron-950 touch-only:tw-min-h-11 ${FOCUS}`}
        >
          <ArrowDownTrayIcon aria-hidden="true" className="tw-size-3" />
          <span id={downloadId}>{download}</span>
        </a>
        {file.arweaveUrl ? (
          <a
            href={file.arweaveUrl}
            target="_blank"
            rel="noopener noreferrer"
            {...linkName(
              mirrorId,
              mirror,
              t(locale, "apps.desktop.mirrorAria", details)
            )}
            className={`tw-inline-flex tw-min-h-[30px] tw-items-center tw-rounded-md tw-text-[11px] tw-leading-4 tw-text-iron-400 tw-underline tw-underline-offset-4 hover:tw-text-iron-50 touch-only:tw-min-h-11 ${FOCUS}`}
          >
            <span id={mirrorId}>{mirror}</span>
          </a>
        ) : (
          <span className="tw-text-[11px] tw-leading-4 tw-text-iron-400">
            {t(locale, "apps.desktop.mirrorPending")}
          </span>
        )}
      </div>
    </div>
  );
}
