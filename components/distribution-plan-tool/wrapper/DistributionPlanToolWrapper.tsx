"use client";

import { useSetTitle } from "@/contexts/TitleContext";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/emma";

export default function DistributionPlanToolWrapper({
  children,
  title,
}: {
  readonly children: React.ReactNode;
  readonly title?: string;
}) {
  const locale = useBrowserLocale();
  useSetTitle(title ?? t(locale, "emma.entryTitle"));

  return (
    <div className="tw-bg-iron-900">
      <div
        id="allowlist-tool"
        className="tailwind-scope tw-relative tw-min-h-screen tw-overflow-y-auto tw-overflow-x-hidden"
      >
        {children}
      </div>
    </div>
  );
}
