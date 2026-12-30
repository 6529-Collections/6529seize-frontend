"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { useSetTitle } from "@/contexts/TitleContext";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { getMessageLocale, type MessageKey, t, tRich } from "@/i18n/messages";
import "@/i18n/namespaces/validator-guide";
import "@/i18n/namespaces/validator-files";
import ValidatorFold from "./ValidatorFold";
import { BODY, CODE, LINK } from "./validatorStyles";

const downloadLabels = {
  eyebrow: "validator.access.eyebrow",
  deadline: "validator.guide.deadline",
  error: "validator.guide.error",
  intro: "validator.guide.intro",
  release: "validator.guide.release",
  steps: "validator.guide.steps",
  unavailable: "validator.guide.unavailable",
  unsafe: "validator.guide.unsafe",
  urgent: "validator.guide.urgent",
} as const satisfies Record<string, MessageKey>;

export function ValidatorLabel({
  id,
  params,
}: {
  readonly id: keyof typeof downloadLabels;
  readonly params?: Record<string, string>;
}) {
  const locale = useBrowserLocale();
  return (
    <span lang={getMessageLocale(locale, downloadLabels[id])}>
      {t(locale, downloadLabels[id], params)}
    </span>
  );
}

export function DownloadRegion({ children }: { readonly children: ReactNode }) {
  const locale = useBrowserLocale();
  useSetTitle(t(locale, "apps.validator.title"));
  return (
    <section
      id="download"
      lang={getMessageLocale(locale, "validator.files.download.text")}
      aria-label={t(locale, "validator.files.download.text")}
      className="tw-mb-12 tw-scroll-mt-24"
    >
      {children}
    </section>
  );
}

export function InstallFold({
  id,
  children,
}: {
  readonly id: "linux-and-the-terminal" | "all-files";
  readonly children: ReactNode;
}) {
  const locale = useBrowserLocale();
  const key =
    id === "all-files"
      ? "validator.guide.allFiles"
      : "validator.guide.linuxTitle";
  return (
    <ValidatorFold
      id={id}
      title={t(locale, key)}
      lang={getMessageLocale(locale, key)}
    >
      {children}
    </ValidatorFold>
  );
}

export function SetupGuideLink() {
  const locale = useBrowserLocale();
  return (
    <p
      lang={getMessageLocale(locale, "validator.guide.guide")}
      className={`tw-mb-0 tw-mt-6 ${BODY}`}
    >
      {tRich(locale, "validator.guide.guide", {
        guide: (
          <Link key="guide" href="/validator/guide" className={LINK}>
            {t(locale, "validator.guide.guideLink")}
          </Link>
        ),
      })}
    </p>
  );
}

export function LinuxAdvice() {
  const locale = useBrowserLocale();
  return (
    <>
      <p className={`tw-mb-4 ${BODY}`}>
        {tRich(locale, "validator.guide.debInstall", {
          command: (
            <code key="command" className={CODE}>
              sudo apt install ./
            </code>
          ),
          guide: (
            <Link
              key="guide"
              href="/validator/guide/your-computer"
              className={LINK}
            >
              {t(locale, "validator.guide.guideLink")}
            </Link>
          ),
          pi: (
            <Link
              key="pi"
              href="/validator/guide/home-box#raspberry-pi-5"
              className={LINK}
            >
              Raspberry Pi
            </Link>
          ),
        })}
      </p>
      <p className={`tw-mb-4 ${BODY}`}>
        {tRich(locale, "validator.guide.appInstall", {
          command: (
            <code key="command" className={CODE}>
              chmod +x 6529-Validator-*-x86_64.AppImage
            </code>
          ),
          star: (
            <code key="star" className={CODE}>
              *
            </code>
          ),
        })}
      </p>
    </>
  );
}
