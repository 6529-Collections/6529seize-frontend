"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useContext } from "react";
import { IdentityActivityContext } from "./IdentityActivityContext";
import { t } from "@/i18n/messages";

export default function ProfileActivityLogsSkeleton() {
  const locale = useBrowserLocale();
  const compact = useContext(IdentityActivityContext);
  return (
    <output
      aria-label={t(locale, "profileActivity.loading")}
      aria-busy="true"
      className={`tw-mt-4 tw-block md:tw-mt-6 ${compact ? "tw-overflow-hidden tw-rounded-xl tw-bg-iron-950" : "tw-space-y-2.5"}`}
    >
      {[0, 1, 2].map((row) => (
        <div
          key={row}
          aria-hidden="true"
          className={`tw-flex tw-items-start tw-gap-3 motion-safe:tw-animate-pulse ${compact ? "tw-mx-4 tw-border-x-0 tw-border-b tw-border-t-0 tw-border-solid tw-border-white/[0.06] tw-py-4 last:tw-border-b-0 md:tw-mx-5" : "tw-rounded-lg tw-border tw-border-solid tw-border-white/[0.06] tw-p-4"}`}
        >
          <div
            className={`tw-h-6 tw-w-6 tw-shrink-0 tw-bg-iron-800 ${compact ? "tw-rounded-full" : "tw-rounded-md"}`}
          />
          <div className="tw-min-w-0 tw-flex-1 tw-space-y-2">
            <div className="tw-h-3 tw-w-3/4 tw-rounded tw-bg-iron-800" />
            <div className="tw-h-3 tw-w-1/3 tw-rounded tw-bg-iron-800/60" />
          </div>
          <div className="tw-h-3 tw-w-12 tw-shrink-0 tw-rounded tw-bg-iron-800/60" />
        </div>
      ))}
    </output>
  );
}
