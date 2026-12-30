"use client";

import {
  ArrowDownTrayIcon,
  ArrowPathIcon,
  ChatBubbleLeftRightIcon,
} from "@heroicons/react/24/outline";
import Link from "next/link";
import type { ReactNode } from "react";

import { ABOUT_CARD_CLASS_NAME } from "@/components/about/AboutLayout";
import ReleaseSectionEmpty from "@/components/release-section/ReleaseSectionEmpty";
import {
  BODY,
  LINK,
  PRIMARY_BUTTON,
  SECONDARY_BUTTON,
  SECTION_HEADING,
} from "@/components/validator-page/validatorStyles";
import { getWaveRoute } from "@/helpers/navigation.helpers";
import { formatDate } from "@/i18n/format";
import { useSetTitle } from "@/contexts/TitleContext";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import type { MessageLocale } from "@/i18n/locales";
import { t, tRich, type MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/desktop-download";
import {
  DESKTOP_FEEDBACK_WAVE_ID,
  DESKTOP_WINDOWS_PUBLISHER,
  getDesktopRunsOnText,
  getDesktopSystemsText,
} from "@/lib/desktop-releases/content";
import {
  getDesktopDownloadPath,
  getDesktopInstallers,
  hasDesktopInstaller,
  isUniversalMacFile,
  requiresManualMacUpgrade,
  type DesktopInstaller,
  type DesktopInstallerKind,
} from "@/lib/desktop-releases/releaseFiles";
import type {
  DesktopRelease,
  DesktopReleases,
} from "@/lib/desktop-releases/releases";
import type { VisitorPlatform } from "@/lib/validator-page/detectSystem";
import DesktopAllFiles, { DesktopCheckDownload } from "./DesktopAllFiles";
import DesktopPageFrame from "./DesktopPageFrame";
import { formatDesktopFileSize } from "./desktopFileWords";

// The list's day, as a calendar date: the same day in every time zone.
const PUBLISHED_DATE: Intl.DateTimeFormatOptions = {
  year: "numeric",
  month: "long",
  day: "numeric",
};

const KIND_TEXT: Readonly<
  Record<
    DesktopInstallerKind,
    { readonly button: MessageKey; readonly summary: MessageKey }
  >
> = {
  windows: {
    button: "desktopPage.download.button.windows",
    summary: "desktopPage.download.summary.windows",
  },
  macos: {
    button: "desktopPage.download.button.macos",
    summary: "desktopPage.download.summary.macos",
  },
  linux: {
    button: "desktopPage.download.button.linux",
    summary: "desktopPage.download.summary.linux",
  },
};

const FEEDBACK_HREF = getWaveRoute({
  waveId: DESKTOP_FEEDBACK_WAVE_ID,
  isDirectMessage: false,
  isApp: false,
});

// What 6529 Desktop is, as facts in the style of the download card's.
// The first, the systems it runs on, follows the newest release; a fact
// with `withLinux` says it that way once the newest release lists Linux.
const ABOUT_FACTS: readonly {
  readonly label: MessageKey;
  readonly value: MessageKey;
  readonly withLinux?: MessageKey;
}[] = [
  {
    label: "desktopPage.about.facts.shows.label",
    value: "desktopPage.about.facts.shows.value",
  },
  {
    label: "desktopPage.about.facts.signIn.label",
    value: "desktopPage.about.facts.signIn.value",
  },
  {
    label: "desktopPage.about.facts.updates.label",
    value: "desktopPage.about.facts.updates.value",
    withLinux: "desktopPage.about.facts.updates.valueWithLinux",
  },
  {
    label: "desktopPage.about.facts.replaces.label",
    value: "desktopPage.about.facts.replaces.value",
  },
];

/**
 * The installers for this computer: one, or Windows and Mac when the system
 * is unknown or no installer fits it. A Linux computer gets the Linux
 * installer first only when the release lists one and the computer is not
 * an ARM one (the AppImage is for x86-64).
 */
function kindsFor(
  platform: VisitorPlatform,
  hasLinux: boolean
): DesktopInstallerKind[] {
  switch (platform.system) {
    case "mac":
      return ["macos"];
    case "windows":
      return ["windows"];
    case "linux":
      return hasLinux && platform.cpu !== "arm64"
        ? ["linux"]
        : ["windows", "macos"];
    case "other":
      return ["windows", "macos"];
  }
}

function summaryOf(installer: DesktopInstaller, locale: MessageLocale): string {
  // The universal Mac image runs on Intel Macs too.
  const summary = t(
    locale,
    installer.kind === "macos" && isUniversalMacFile(installer.file)
      ? "desktopPage.download.summary.macosUniversal"
      : KIND_TEXT[installer.kind].summary
  );
  const size = formatDesktopFileSize(installer.file.size, locale);
  return size
    ? t(locale, "desktopPage.download.summaryWithSize", { summary, size })
    : summary;
}

function buttonLabel(
  installer: DesktopInstaller,
  locale: MessageLocale
): string {
  return t(locale, "desktopPage.download.button.ariaLabel", {
    button: t(locale, KIND_TEXT[installer.kind].button),
    file: installer.file.name,
  });
}

function Fact({
  label,
  children,
}: {
  readonly label: string;
  readonly children: ReactNode;
}) {
  return (
    <div className="tw-min-w-0">
      <dt className="tw-text-xs tw-font-semibold tw-uppercase tw-tracking-wide tw-text-iron-500">
        {label}
      </dt>
      <dd className="tw-m-0 tw-mt-1 tw-text-sm tw-leading-6 tw-text-iron-100">
        {children}
      </dd>
    </div>
  );
}

/**
 * One big button for this computer, chosen from the User-Agent header, the
 * other installer one click away, and the release's facts under them.
 */
function DownloadPanel({
  release,
  platform,
}: {
  readonly release: DesktopRelease;
  readonly platform: VisitorPlatform;
}) {
  const locale = useBrowserLocale();
  const installers = getDesktopInstallers(release);
  const hasLinux = installers.some((entry) => entry.kind === "linux");
  const kinds = kindsFor(platform, hasLinux);
  const primary = installers.filter((entry) => kinds.includes(entry.kind));
  const others = installers.filter((entry) => !kinds.includes(entry.kind));
  return (
    <div className={`${ABOUT_CARD_CLASS_NAME} tw-p-5 sm:tw-p-6`}>
      {platform.system === "mac" && requiresManualMacUpgrade(release) && (
        <p className={`tw-m-0 tw-mb-4 ${BODY}`}>
          {t(locale, "desktopPage.download.manualMac")}
        </p>
      )}
      {installers.length === 0 ? (
        <p className={`tw-m-0 ${BODY}`}>
          {t(locale, "desktopPage.download.noInstallers")}
        </p>
      ) : (
        <div
          className={`tw-grid tw-gap-4 ${primary.length > 1 ? "sm:tw-grid-cols-2" : "sm:tw-max-w-md"}`}
        >
          {primary.map((installer) => (
            <div key={installer.kind} className="tw-flex tw-flex-col tw-gap-2">
              <a
                href={getDesktopDownloadPath(release, installer.file)}
                className={PRIMARY_BUTTON}
                aria-label={buttonLabel(installer, locale)}
              >
                <ArrowDownTrayIcon aria-hidden="true" className="tw-size-6" />
                {t(locale, KIND_TEXT[installer.kind].button)}
              </a>
              <p className="tw-m-0 tw-text-center tw-text-sm tw-leading-6 tw-text-iron-400">
                {summaryOf(installer, locale)}
              </p>
            </div>
          ))}
        </div>
      )}
      {others.length > 0 && (
        <div className="tw-mt-4 tw-flex tw-flex-wrap tw-items-center tw-gap-x-3 tw-gap-y-2">
          <span className="tw-text-sm tw-leading-6 tw-text-iron-300">
            {t(locale, "desktopPage.download.alsoFor")}
          </span>
          {others.map((installer) => (
            <a
              key={installer.kind}
              href={getDesktopDownloadPath(release, installer.file)}
              className={SECONDARY_BUTTON}
              aria-label={buttonLabel(installer, locale)}
            >
              <ArrowDownTrayIcon aria-hidden="true" className="tw-size-4" />
              {t(locale, KIND_TEXT[installer.kind].button)}
              <span className="tw-font-normal tw-text-iron-400">
                {formatDesktopFileSize(installer.file.size, locale)}
              </span>
            </a>
          ))}
        </div>
      )}
      <dl className="tw-m-0 tw-mt-6 tw-grid tw-grid-cols-1 tw-gap-4 tw-border-0 tw-border-t tw-border-solid tw-border-white/[0.06] tw-pt-5 sm:tw-grid-cols-3">
        <Fact label={t(locale, "desktopPage.download.facts.version")}>
          <span className="tw-font-mono">{release.version}</span>
        </Fact>
        <Fact label={t(locale, "desktopPage.download.facts.published")}>
          {formatDate(locale, release.publishedAt.slice(0, 10), PUBLISHED_DATE)}
        </Fact>
        <Fact label={t(locale, "desktopPage.download.facts.signed")}>
          {t(
            locale,
            hasLinux
              ? "desktopPage.download.facts.signedValueWithLinux"
              : "desktopPage.download.facts.signedValue",
            { publisher: DESKTOP_WINDOWS_PUBLISHER }
          )}
        </Fact>
      </dl>
    </div>
  );
}

const NOTE_CLASS = "tw-mb-0 tw-mt-4 tw-text-sm tw-leading-6 tw-text-iron-400";

/**
 * A line under the downloads. Before a release lists Linux: which computers
 * it is for (another system) or that Linux comes later. Once it does: what
 * the Linux version cannot do, for a Linux visitor, or which processors it
 * needs, for an ARM Linux one.
 */
function PlatformNote({
  platform,
  release,
}: {
  readonly platform: VisitorPlatform;
  readonly release: DesktopRelease | undefined;
}) {
  const locale = useBrowserLocale();
  const hasLinux = hasDesktopInstaller(release, "linux");
  if (platform.system === "other") {
    return (
      <p className={NOTE_CLASS}>
        {t(
          locale,
          hasLinux
            ? "desktopPage.download.otherSystemWithLinux"
            : "desktopPage.download.otherSystem",
          { systems: getDesktopSystemsText(release, "full", locale) }
        )}
      </p>
    );
  }
  if (!hasLinux) {
    return (
      <p className={NOTE_CLASS}>{t(locale, "desktopPage.download.linux")}</p>
    );
  }
  if (platform.system !== "linux") {
    return null;
  }
  if (platform.cpu === "arm64") {
    return (
      <p className={NOTE_CLASS}>{t(locale, "desktopPage.download.linuxArm")}</p>
    );
  }
  return (
    <p className={NOTE_CLASS}>
      {tRich(locale, "desktopPage.download.linuxListed", {
        guide: (
          <Link key="guide" href="/desktop/guide" className={LINK}>
            {t(locale, "desktopPage.download.guideLink")}
          </Link>
        ),
      })}
    </p>
  );
}

function Section({
  id,
  heading,
  children,
}: {
  readonly id: string;
  readonly heading: string;
  readonly children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="tw-mb-14 tw-scroll-mt-24">
      <h2 id={id} className={`tw-mb-5 ${SECTION_HEADING}`}>
        {heading}
      </h2>
      {children}
    </section>
  );
}

function AboutFacts({
  release,
}: {
  readonly release: DesktopRelease | undefined;
}) {
  const locale = useBrowserLocale();
  const hasLinux = hasDesktopInstaller(release, "linux");
  const facts = [
    {
      label: t(locale, "desktopPage.about.facts.runsOn.label"),
      value: getDesktopRunsOnText(release, locale),
    },
    ...ABOUT_FACTS.map((fact) => ({
      label: t(locale, fact.label),
      value: t(locale, (hasLinux ? fact.withLinux : undefined) ?? fact.value),
    })),
  ];
  return (
    <dl
      className={`${ABOUT_CARD_CLASS_NAME} tw-m-0 tw-divide-y tw-divide-white/[0.06] tw-px-5`}
    >
      {facts.map((fact) => (
        <div
          key={fact.label}
          className="tw-grid tw-gap-1 tw-py-4 sm:tw-grid-cols-[11rem_minmax(0,1fr)] sm:tw-gap-6"
        >
          <dt className="tw-text-sm tw-font-semibold tw-leading-6 tw-text-iron-100">
            {fact.label}
          </dt>
          <dd className="tw-m-0 tw-text-sm tw-leading-6 tw-text-iron-300">
            {fact.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export default function DesktopDownloadPage({
  releases,
  platform,
}: {
  readonly releases: DesktopReleases;
  /** The server's guess at the visitor's system, from the User-Agent. */
  readonly platform: VisitorPlatform;
}) {
  const locale = useBrowserLocale();
  useSetTitle(t(locale, "desktopPage.meta.download.title"));
  const release = releases.releases[0];
  return (
    <DesktopPageFrame
      current="download"
      eyebrow={
        release
          ? t(locale, "desktopPage.download.eyebrow.release", {
              version: release.version,
            })
          : t(locale, "desktopPage.download.eyebrow.none")
      }
      title={t(locale, "desktopPage.download.title")}
      lead={t(locale, "desktopPage.download.lead", {
        systems: getDesktopSystemsText(release, "short", locale),
      })}
    >
      <section
        id="download"
        aria-label={t(locale, "desktopPage.download.section")}
        className="tw-mb-14 tw-scroll-mt-24"
      >
        {release ? (
          <DownloadPanel release={release} platform={platform} />
        ) : (
          <ReleaseSectionEmpty
            tone={releases.state === "error" ? "error" : "info"}
            message={t(
              locale,
              releases.state === "error"
                ? "desktopPage.download.unavailable"
                : "desktopPage.download.notOutYet"
            )}
            action={
              releases.state === "error" ? (
                <Link href="/desktop" className={SECONDARY_BUTTON}>
                  <ArrowPathIcon aria-hidden="true" className="tw-size-4" />
                  {t(locale, "desktopPage.download.reload")}
                </Link>
              ) : undefined
            }
          />
        )}
        <PlatformNote platform={platform} release={release} />
      </section>

      {release && (
        <Section
          id="desktop-check"
          heading={t(locale, "desktopPage.check.heading")}
        >
          <DesktopCheckDownload release={release} />
        </Section>
      )}

      {release && (
        <Section
          id="all-files-title"
          heading={t(locale, "desktopPage.files.heading")}
        >
          <DesktopAllFiles release={release} />
        </Section>
      )}

      {release?.notes && (
        <Section
          id="release-notes"
          heading={t(locale, "desktopPage.download.notes.heading", {
            version: release.version,
          })}
        >
          <p lang="en-US" className={`tw-m-0 tw-whitespace-pre-line ${BODY}`}>
            {release.notes}
          </p>
        </Section>
      )}

      <Section
        id="desktop-about"
        heading={t(locale, "desktopPage.about.heading")}
      >
        <AboutFacts release={release} />
      </Section>

      <Section
        id="desktop-feedback"
        heading={t(locale, "desktopPage.feedback.heading")}
      >
        <div
          className={`${ABOUT_CARD_CLASS_NAME} tw-flex tw-flex-col tw-gap-4 tw-p-5 sm:tw-flex-row sm:tw-items-center sm:tw-justify-between`}
        >
          <p className={`tw-m-0 ${BODY}`}>
            {t(locale, "desktopPage.feedback.body")}
          </p>
          <Link
            href={FEEDBACK_HREF}
            className={`${SECONDARY_BUTTON} tw-flex-none`}
          >
            <ChatBubbleLeftRightIcon aria-hidden="true" className="tw-size-4" />
            {t(locale, "desktopPage.feedback.wave")}
          </Link>
        </div>
        <p className="tw-mb-0 tw-mt-3 tw-text-sm tw-leading-6 tw-text-iron-400">
          {tRich(locale, "desktopPage.download.next", {
            guide: (
              <Link key="guide" href="/desktop/guide" className={LINK}>
                {t(locale, "desktopPage.download.guideLink")}
              </Link>
            ),
          })}
        </p>
      </Section>
    </DesktopPageFrame>
  );
}
