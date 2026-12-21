"use client";
import { t } from "@/i18n/messages";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/drop-forge";

import {
  DropForgeMintingMode,
  useDropForgeMintingConfig,
} from "@/components/drop-forge/drop-forge-config";

export default function DropForgeTestnetIndicator({
  className = "",
  alignEnd = false,
  padBottom = false,
}: Readonly<{
  className?: string;
  alignEnd?: boolean;
  padBottom?: boolean;
}>) {
  const locale = useBrowserLocale();

  const { mode } = useDropForgeMintingConfig();

  if (mode !== DropForgeMintingMode.TESTNET) {
    return null;
  }

  const indicator = (
    <div
      className={[
        "tw-inline-flex tw-items-center tw-rounded-md tw-border tw-border-amber-400/60 tw-bg-amber-500/15 tw-px-2.5 tw-py-1 tw-text-sm tw-font-semibold tw-text-amber-100 sm:tw-text-base",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {t(locale, "dropForge.testnetBanner")}
    </div>
  );

  if (!alignEnd && !padBottom) {
    return indicator;
  }

  return (
    <div
      className={[
        alignEnd ? "tw-flex tw-justify-end" : "",
        padBottom ? "tw-pb-2" : "",
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {indicator}
    </div>
  );
}
