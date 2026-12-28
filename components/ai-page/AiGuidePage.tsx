"use client";

import { useSetTitle } from "@/contexts/TitleContext";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import {
  ArrowDownTrayIcon,
  ArrowRightIcon,
  CheckIcon,
} from "@heroicons/react/24/outline";
import Link from "next/link";

import ValidatorFold from "@/components/validator-page/ValidatorFold";
import { CODE } from "@/components/validator-page/validatorStyles";
import type { MessageLocale } from "@/i18n/locales";
import { t, tRich, type MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/ai-download";
import {
  getAiFirstChat,
  getAiGuideSystems,
  type AiGuideSystem,
  type AiGuideSystemKey,
} from "@/lib/ai-page/content/guide";
import type { AiRelease } from "@/lib/ai-page/releaseFeed";
import {
  getAiDownloadPath,
  groupAiReleaseFiles,
  type AiInstallerKind,
} from "@/lib/ai-page/releaseFiles";
import { AI_SCREENSHOTS } from "@/lib/ai-page/screenshots";
import type { VisitorPlatform } from "@/lib/validator-page/detectSystem";
import AiCodeBlock from "./AiCodeBlock";
import AiGuideSteps, { AiStepBody } from "./AiGuideSteps";
import AiPageFrame, {
  AI_BODY,
  AI_BUTTON,
  AI_CARD,
  AI_H2,
  AI_H3,
  AI_MUTED,
} from "./AiPageFrame";
import AiReportProblem from "./AiReportProblem";
import AiScreenshot from "./AiScreenshot";
import AiSystemLogo from "./AiSystemLogo";
import AiTabs from "./AiTabs";
import { formatAiFileSize } from "./formatAiFileSize";

const FIRST_MODEL = "qwen3-4b-gguf";
const FIRST_MODEL_BYTES = 2_500_000_000;
// The name of the page's Keys screen, as the app shows it.
const KEYS_SCREEN = "Keys";

const IMAGES: Readonly<Record<AiGuideSystemKey, string>> = {
  mac: "/macos.png",
  windows: "/windows.png",
  linux: "/linux.png",
};

/** The downloads each system's "What you need" offers. */
const DOWNLOADS: Readonly<
  Record<
    AiGuideSystemKey,
    readonly { readonly kind: AiInstallerKind; readonly label?: MessageKey }[]
  >
> = {
  mac: [{ kind: "macos" }],
  windows: [{ kind: "windows" }],
  linux: [
    { kind: "linux-x64", label: "ai.files.linux.x64" },
    { kind: "linux-x64-cuda", label: "ai.files.linux.cuda" },
    { kind: "linux-arm64", label: "ai.files.linux.arm64" },
    { kind: "linux-arm64-cuda", label: "ai.files.linux.arm64Cuda" },
  ],
};

/** The visitor's system, or the Mac for a phone or anything else. */
function initialSystem(platform: VisitorPlatform): AiGuideSystemKey {
  return platform.system === "other" ? "mac" : platform.system;
}

function DownloadButtons({
  locale,
  release,
  system,
}: {
  readonly locale: MessageLocale;
  readonly release: AiRelease | undefined;
  readonly system: AiGuideSystem;
}) {
  if (!release) {
    return null;
  }
  const { installers } = groupAiReleaseFiles(release);
  const buttons = DOWNLOADS[system.key].flatMap(({ kind, label }) => {
    const installer = installers.find((item) => item.kind === kind);
    return installer ? [{ installer, label }] : [];
  });
  if (buttons.length === 0) {
    return null;
  }
  return (
    <div className="tw-mt-5 tw-grid tw-gap-2 sm:tw-flex sm:tw-flex-wrap sm:tw-items-center">
      {buttons.some((button) => button.label) && (
        <span className="tw-text-sm tw-text-iron-400 sm:tw-mr-1">
          {t(locale, "ai.guide.downloadDeb")}
        </span>
      )}
      {buttons.map(({ installer, label }) => {
        const size = formatAiFileSize(installer.file.size, locale);
        const text = label
          ? t(locale, label)
          : t(locale, "ai.guide.download", { system: system.label });
        return (
          <a
            key={installer.kind}
            href={getAiDownloadPath(release, installer.file)}
            className={AI_BUTTON}
            aria-label={t(locale, "ai.download.button.ariaLabel", {
              button: text,
              file: installer.file.name,
            })}
          >
            <ArrowDownTrayIcon aria-hidden="true" className="tw-size-4" />
            {text}
            {size && !label && (
              <span className="tw-font-normal tw-tabular-nums tw-text-iron-400">
                {size}
              </span>
            )}
          </a>
        );
      })}
    </div>
  );
}

function SystemPanel({
  locale,
  release,
  system,
}: {
  readonly locale: MessageLocale;
  readonly release: AiRelease | undefined;
  readonly system: AiGuideSystem;
}) {
  return (
    <div className="tw-flex tw-flex-col tw-gap-14">
      <section
        aria-labelledby={`needs-${system.key}`}
        className={`${AI_CARD} tw-p-5`}
      >
        <h2 id={`needs-${system.key}`} className={AI_H3}>
          {t(locale, "ai.guide.needs")}
        </h2>
        <ul className="tw-m-0 tw-mt-3 tw-flex tw-list-none tw-flex-col tw-gap-2 tw-p-0">
          {system.needs.map((need) => (
            <li
              key={need}
              className="tw-flex tw-gap-2.5 tw-text-sm tw-leading-6 tw-text-iron-300"
            >
              <CheckIcon
                aria-hidden="true"
                className="tw-mt-1 tw-size-4 tw-flex-none tw-text-iron-500"
              />
              <span>{need}</span>
            </li>
          ))}
        </ul>
        <DownloadButtons locale={locale} release={release} system={system} />
      </section>

      <section aria-labelledby={`install-${system.key}`}>
        <h2 id={`install-${system.key}`} className={`tw-mb-5 ${AI_H2}`}>
          {t(locale, "ai.guide.install")}
        </h2>
        <AiGuideSteps
          locale={locale}
          steps={system.steps}
          screenshots={{
            placement: (
              <AiScreenshot
                locale={locale}
                slot={AI_SCREENSHOTS.placement}
                alt={t(locale, "ai.guide.placementShot")}
                caption={t(locale, "ai.guide.placementCaption")}
              />
            ),
          }}
        />
        <div className="tw-mt-14">
          <h3 className={`tw-mb-2 ${AI_H3}`}>
            {t(locale, "ai.guide.openAgain")}
          </h3>
          <AiStepBody locale={locale} step={system.openAgain} />
        </div>
      </section>

      <div className="tw-flex tw-flex-col tw-gap-3">
        {system.more && (
          <ValidatorFold small title={system.more.title}>
            <AiStepBody locale={locale} step={system.more.step} />
          </ValidatorFold>
        )}
        <ValidatorFold small title={t(locale, "ai.guide.troubleshooting")}>
          <div className="tw-flex tw-flex-col tw-gap-3">
            <p className={`tw-m-0 ${AI_BODY}`}>
              {t(locale, "ai.guide.troubleshooting.body")}
            </p>
            <AiCodeBlock
              locale={locale}
              code={system.log.code}
              label={system.log.label}
              what={system.log.code}
            />
          </div>
        </ValidatorFold>
        <ValidatorFold small title={t(locale, "ai.guide.uninstall")}>
          <AiStepBody locale={locale} step={system.uninstall} />
        </ValidatorFold>
      </div>
    </div>
  );
}

/**
 * The install guide: a tab per system, opening on the visitor's, with
 * numbered steps and what each one shows; then the first chat, and where
 * to report a problem.
 */
export default function AiGuidePage({
  release,
  platform,
}: {
  readonly release: AiRelease | undefined;
  readonly platform: VisitorPlatform;
}) {
  const locale = useBrowserLocale();
  useSetTitle(t(locale, "ai.meta.guide.title"));
  const systems = getAiGuideSystems(release, locale);
  return (
    <AiPageFrame
      locale={locale}
      current="guide"
      eyebrow={t(locale, "ai.guide.eyebrow")}
      version={release?.version}
      title={t(locale, "ai.guide.title")}
      lead={t(locale, "ai.guide.lead")}
    >
      <div className="tw-mt-10">
        <AiTabs
          label={t(locale, "ai.guide.tabs")}
          initial={initialSystem(platform)}
          listClassName="tw-w-full sm:tw-w-auto"
          panelClassName="tw-mt-8"
          tabs={systems.map((system) => ({
            key: system.key,
            label: system.label,
            icon: <AiSystemLogo src={IMAGES[system.key]} size="sm" />,
            panel: (
              <SystemPanel locale={locale} release={release} system={system} />
            ),
          }))}
        />
      </div>

      <section aria-labelledby="first-chat" className="tw-mt-16">
        <h2 id="first-chat" className={`tw-mb-5 ${AI_H2}`}>
          {t(locale, "ai.guide.firstChat")}
        </h2>
        <AiGuideSteps locale={locale} steps={getAiFirstChat(locale)} />
        <div
          className={`${AI_CARD} tw-mt-6 tw-flex tw-flex-wrap tw-items-baseline tw-gap-x-3 tw-gap-y-1 tw-px-5 tw-py-4`}
        >
          <span className="tw-text-xs tw-font-semibold tw-uppercase tw-tracking-wider tw-text-primary-300">
            {t(locale, "ai.guide.tryFirst.title")}
          </span>
          <code className="tw-font-mono tw-text-[15px] tw-text-iron-50">
            {FIRST_MODEL}
          </code>
          <span className={AI_MUTED}>
            {t(locale, "ai.guide.tryFirst.body", {
              size: formatAiFileSize(FIRST_MODEL_BYTES, locale) ?? "2.5 GB",
            })}
          </span>
        </div>
        <div className="tw-mt-6 empty:tw-hidden">
          <AiScreenshot
            locale={locale}
            slot={AI_SCREENSHOTS.firstChat}
            alt={t(locale, "ai.guide.chatShot")}
            caption={t(locale, "ai.guide.chatCaption")}
          />
        </div>
      </section>

      <div className="tw-mt-16 tw-flex tw-flex-col tw-gap-6 tw-border-0 tw-border-t tw-border-solid tw-border-white/[0.06] tw-pt-8">
        <section aria-labelledby="validator">
          <h2 id="validator" className={`tw-mb-1 ${AI_H3}`}>
            {t(locale, "ai.guide.validator.title")}
          </h2>
          <p className={`tw-m-0 tw-max-w-2xl ${AI_MUTED}`}>
            {t(locale, "ai.guide.validator.body")}
          </p>
        </section>
        <section aria-labelledby="other-programs">
          <h2 id="other-programs" className={`tw-mb-1 ${AI_H3}`}>
            {t(locale, "ai.guide.api.title")}
          </h2>
          <p className={`tw-m-0 tw-max-w-2xl ${AI_MUTED}`}>
            {tRich(locale, "ai.guide.api.body", {
              path: (
                <code key="path" className={CODE}>
                  /v1
                </code>
              ),
              keys: (
                <strong
                  key="keys"
                  className="tw-font-semibold tw-text-iron-100"
                >
                  {KEYS_SCREEN}
                </strong>
              ),
            })}
          </p>
        </section>
      </div>

      <Link
        href="/ai/use"
        className={`${AI_CARD} tw-group tw-mt-10 tw-flex tw-items-center tw-justify-between tw-gap-4 tw-p-5 tw-no-underline tw-transition hover:tw-border-primary-400/40 focus:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400`}
      >
        <span className="tw-flex tw-min-w-0 tw-flex-col tw-gap-1">
          <span className="tw-text-base tw-font-semibold tw-text-iron-50">
            {t(locale, "ai.guide.next")}
          </span>
          <span className={AI_MUTED}>{t(locale, "ai.guide.nextBody")}</span>
        </span>
        <ArrowRightIcon
          aria-hidden="true"
          className="tw-size-5 tw-flex-none tw-text-primary-300 tw-transition group-hover:tw-translate-x-0.5"
        />
      </Link>

      <div className="tw-mt-10">
        <AiReportProblem locale={locale} />
      </div>
    </AiPageFrame>
  );
}
