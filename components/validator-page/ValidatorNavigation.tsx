"use client";

import Link from "next/link";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { getMessageLocale, type MessageKey, t } from "@/i18n/messages";
import "@/i18n/namespaces/validator-guide";
import "@/i18n/namespaces/validator-files";
import type { ValidatorSection } from "./ValidatorPageFrame";

function sections(hardwareHref: string): readonly {
  readonly key: ValidatorSection;
  readonly href: string;
  readonly label: MessageKey;
}[] {
  return [
    {
      key: "download",
      href: "/validator",
      label: "validator.files.download.text",
    },
    {
      key: "guide",
      href: "/validator/guide",
      label: "validator.guide.navGuide",
    },
    { key: "hardware", href: hardwareHref, label: "validator.guide.hardware" },
    {
      key: "known-issues",
      href: "/validator/known-issues",
      label: "validator.guide.issues",
    },
    {
      key: "releases",
      href: "/validator/releases",
      label: "validator.files.build.releasesLink",
    },
  ];
}

export default function ValidatorNavigation({
  current,
  hardwareHref,
}: {
  readonly current: ValidatorSection;
  readonly hardwareHref: string;
}) {
  const locale = useBrowserLocale();
  return (
    <nav
      lang={getMessageLocale(locale, "validator.guide.pages")}
      aria-label={t(locale, "validator.guide.pages")}
      className="tw-mb-8 sm:tw-mb-10"
    >
      <ul className="tw-m-0 tw-flex tw-list-none tw-flex-wrap tw-gap-2 tw-p-0">
        {sections(hardwareHref).map((section) => {
          const isCurrent = section.key === current;
          return (
            <li key={section.key}>
              <Link
                href={section.href}
                aria-current={isCurrent ? "page" : undefined}
                className={`tw-inline-flex tw-min-h-9 tw-items-center tw-rounded-full tw-border tw-border-solid tw-px-3.5 tw-text-sm tw-font-medium tw-no-underline tw-transition tw-duration-150 focus:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400 ${
                  isCurrent
                    ? "tw-border-primary-400/60 tw-bg-primary-500/10 tw-text-iron-50"
                    : "tw-border-white/10 tw-bg-transparent tw-text-iron-400 hover:tw-border-white/20 hover:tw-text-iron-100"
                }`}
              >
                {t(locale, section.label)}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
