"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { getMessageLocale, t } from "@/i18n/messages";

export default function SkipToMain({
  targetId,
}: {
  readonly targetId: string;
}) {
  const locale = useBrowserLocale();

  return (
    <a
      href={`#${targetId}`}
      lang={getMessageLocale(locale, "navigation.skipToMain")}
      className="tw-fixed tw-left-2 tw-top-0 -tw-translate-y-[150%] focus:tw-top-[calc(max(var(--desktop-top-inset,0px),env(safe-area-inset-top,0px))+0.5rem)] focus:tw-z-[90] focus:tw-inline-flex focus:tw-max-w-[calc(100vw-1rem)] focus:tw-translate-y-0 focus:tw-items-center focus:tw-rounded focus:tw-bg-iron-950 focus:tw-px-3 focus:tw-py-2 focus:tw-text-sm focus:tw-font-medium focus:tw-text-white focus:tw-underline focus:tw-shadow-md focus:tw-outline focus:tw-outline-2 focus:tw-outline-primary-300"
      onClick={(event) => {
        const target = document.getElementById(targetId);
        if (!target) {
          return;
        }
        event.preventDefault();
        target.focus();
      }}
    >
      {t(locale, "navigation.skipToMain")}
    </a>
  );
}
