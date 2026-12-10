"use client";

import { InformationCircleIcon } from "@heroicons/react/24/outline";
import { useId } from "react";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/xtdh-ending";

import XtdhRecordDownload from "./record/XtdhRecordDownload";

/**
 * Says that xTDH is ending: new grants have stopped, and on 14 December the
 * balances leave 6529.io. Shown on every xTDH page. A signed-in identity
 * also gets its xTDH record to download.
 */
export default function XtdhEndingNotice({
  className = "",
}: {
  readonly className?: string;
}) {
  const locale = useBrowserLocale();
  const headingId = useId();
  return (
    <section
      aria-labelledby={headingId}
      data-testid="xtdh-ending-notice"
      className={`tailwind-scope tw-flex tw-items-start tw-gap-3 tw-rounded-xl tw-border tw-border-solid tw-border-primary-400/30 tw-bg-primary-400/5 tw-px-4 tw-py-3 ${className}`.trim()}
    >
      <InformationCircleIcon
        aria-hidden="true"
        className="tw-mt-0.5 tw-size-5 tw-shrink-0 tw-text-primary-300"
      />
      <div className="tw-min-w-0 tw-space-y-1">
        <h2
          id={headingId}
          className="tw-m-0 tw-text-sm tw-font-semibold tw-leading-6 tw-text-iron-100"
        >
          {t(locale, "xtdh.ending.heading")}
        </h2>
        <p className="tw-m-0 tw-text-sm tw-leading-6 tw-text-iron-300">
          {t(locale, "xtdh.ending.body")}
        </p>
        <XtdhRecordDownload />
      </div>
    </section>
  );
}
