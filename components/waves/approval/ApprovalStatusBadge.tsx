"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/wave-thread";
import { getMessageLocale, t } from "@/i18n/messages";
import "@/i18n/namespaces/wave-results-panel";
import { CheckCircleIcon } from "@heroicons/react/24/solid";

interface ApprovalStatusBadgeProps {
  readonly approvedAt?: number | null | undefined;
  readonly size?: "sm" | "md" | undefined;
}

export default function ApprovalStatusBadge({
  approvedAt = null,
  size = "sm",
}: ApprovalStatusBadgeProps) {
  const locale = useBrowserLocale();
  const label = t(locale, "waves.leaderboard.grid.status.approved");
  const date = typeof approvedAt === "number" ? new Date(approvedAt) : null;
  const timestamp =
    date && Number.isFinite(date.getTime()) ? date.toISOString() : null;
  const title = timestamp
    ? t(locale, "waveResultsPanel.approvedAt", { timestamp })
    : label;
  const sizeClasses =
    size === "md"
      ? "tw-gap-1.5 tw-px-2.5 tw-py-1 tw-text-xs"
      : "tw-gap-1 tw-px-2 tw-py-0.5 tw-text-[11px]";

  return (
    <span
      lang={getMessageLocale(
        locale,
        timestamp
          ? "waveResultsPanel.approvedAt"
          : "waves.leaderboard.grid.status.approved"
      )}
      title={title}
      className={`tw-inline-flex tw-min-w-0 tw-max-w-full tw-items-center tw-rounded-full tw-border tw-border-solid tw-border-emerald-400/25 tw-bg-emerald-400/10 tw-font-semibold tw-leading-none tw-text-emerald-300 ${sizeClasses}`}
    >
      <CheckCircleIcon
        aria-hidden="true"
        className="tw-size-3.5 tw-flex-shrink-0"
      />
      {timestamp ? (
        <time
          dateTime={timestamp}
          aria-label={title}
          className="tw-[overflow-wrap:anywhere] tw-min-w-0 tw-whitespace-normal"
        >
          {label}
        </time>
      ) : (
        <span className="tw-[overflow-wrap:anywhere] tw-min-w-0 tw-whitespace-normal">
          {label}
        </span>
      )}
    </span>
  );
}
