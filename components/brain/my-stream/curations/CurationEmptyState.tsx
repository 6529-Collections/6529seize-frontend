"use client";
import "@/i18n/namespaces/wave-stream-controls";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";

import { t } from "@/i18n/messages";

interface CurationEmptyStateProps {
  readonly curationTitle: string;
  readonly containerClassName?: string | undefined;
  readonly description?: string | undefined;
}

const DEFAULT_CONTAINER_CLASS_NAME =
  "tw-flex tw-min-h-[20rem] tw-items-center tw-justify-center tw-px-6";

export default function CurationEmptyState({
  curationTitle,
  containerClassName = DEFAULT_CONTAINER_CLASS_NAME,
  description,
}: CurationEmptyStateProps) {
  const locale = useBrowserLocale();

  return (
    <div className={containerClassName}>
      <div className="tw-max-w-md tw-rounded-2xl tw-border tw-border-dashed tw-border-iron-700 tw-bg-iron-950/70 tw-px-6 tw-py-8 tw-text-center">
        <p className="tw-mb-2 tw-text-base tw-font-semibold tw-text-iron-100">
          {t(locale, "waveStreamControls.curationEmpty", {
            title: curationTitle,
          })}
        </p>
        <p className="tw-mb-0 tw-text-sm tw-text-iron-400">
          {description ?? t(locale, "waveStreamControls.curationEmptyHint")}
        </p>
      </div>
    </div>
  );
}
