"use client";

import { ArrowUpLeftIcon } from "@heroicons/react/24/outline";
import Link from "next/link";
import type { ApiWave } from "@/generated/models/ApiWave";
import { getWavePathRoute } from "@/helpers/navigation.helpers";
import { getParentWaveName } from "@/helpers/waves/waves.helpers";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/wave-thread";
import { t } from "@/i18n/messages";

interface WaveParentNavigationProps {
  readonly parentWave: ApiWave["parent_wave"];
  readonly variant?: "compact-header" | "detail" | "header" | undefined;
}

export default function WaveParentNavigation({
  parentWave,
  variant = "detail",
}: WaveParentNavigationProps) {
  const locale = useBrowserLocale();
  const parentWaveName = getParentWaveName(parentWave);

  if (!parentWave || !parentWaveName) {
    return null;
  }

  const isCompactHeader = variant === "compact-header";
  const isHeader = variant === "header" || isCompactHeader;
  const headerAlignment = isCompactHeader ? "tw-items-end" : "md:tw-items-end";
  const linkTitle = t(locale, "waves.header.parentNavigation.linkTitle", {
    parentWaveName,
  });

  return (
    <nav
      aria-label={t(locale, "waves.header.parentNavigation.regionLabel")}
      className={`tw-flex tw-min-w-0 tw-max-w-full tw-items-center tw-gap-x-1.5 tw-text-xs tw-leading-4 ${
        variant === "header" ? "tw-mb-0.5 md:tw-mb-0" : ""
      }`}
    >
      <span
        className={
          isHeader
            ? "tw-sr-only"
            : "tw-shrink-0 tw-font-medium tw-text-iron-400"
        }
      >
        {t(locale, "waves.header.parentNavigation.relationshipLabel")}
      </span>
      <Link
        href={getWavePathRoute(parentWave.id)}
        aria-label={
          isHeader
            ? t(locale, "waves.header.parentNavigation.linkAriaLabel", {
                parentWaveName,
              })
            : linkTitle
        }
        title={linkTitle}
        className={`tw-inline-flex tw-min-w-0 tw-shrink tw-items-center tw-gap-x-1 tw-truncate tw-font-medium tw-no-underline tw-transition tw-duration-200 tw-ease-out focus-visible:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400 focus-visible:tw-ring-offset-2 focus-visible:tw-ring-offset-iron-950 ${
          isCompactHeader ? "tw-max-w-full" : "tw-max-w-[60%]"
        } ${
          isHeader
            ? `desktop-hover:hover:tw-text-primary-200 tw-min-h-6 tw-text-primary-300 ${headerAlignment}`
            : "tw-text-iron-300 desktop-hover:hover:tw-text-iron-100"
        }`}
      >
        {isHeader && (
          <ArrowUpLeftIcon
            aria-hidden="true"
            className="tw-size-3.5 tw-flex-shrink-0"
          />
        )}
        <span className="tw-min-w-0 tw-truncate">{parentWaveName}</span>
      </Link>
    </nav>
  );
}
