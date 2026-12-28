"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import Button from "@/components/utils/button/Button";
import { formatInteger } from "@/i18n/format";
import { useEffect, useRef } from "react";

export function MetricTile({
  label,
  value,
}: {
  readonly label: string;
  readonly value: number;
}) {
  const locale = useBrowserLocale();
  return (
    <div className="rep-category-metric tw-rounded-lg tw-border tw-border-solid tw-border-white/[0.08] tw-bg-white/[0.03] tw-px-4 tw-py-3">
      <p className="rep-category-metric-label tw-mb-1 tw-text-xs tw-font-semibold tw-uppercase tw-text-iron-500">
        {label}
      </p>
      <p className="rep-category-metric-value tw-mb-0 tw-text-xl tw-font-semibold tw-text-primary-300">
        {formatInteger(locale, value)}
      </p>
    </div>
  );
}

export function StateBlock({
  title,
  message,
  onRetry,
}: {
  readonly title: string;
  readonly message: string;
  readonly onRetry?: (() => void) | undefined;
}) {
  const locale = useBrowserLocale();
  return (
    <div className="rep-category-state tw-rounded-lg tw-border tw-border-solid tw-border-white/[0.08] tw-bg-white/[0.03] tw-p-5">
      <p className="tw-mb-1 tw-mt-0 tw-text-sm tw-font-semibold tw-text-iron-100">
        {title}
      </p>
      <p className="tw-mb-0 tw-mt-0 tw-text-sm tw-text-iron-400">{message}</p>
      {onRetry && (
        <Button
          variant="tertiary"
          size="sm"
          onClick={onRetry}
          className="tw-mt-4"
        >
          {t(locale, "common.retry")}
        </Button>
      )}
    </div>
  );
}

export function LoadMoreSentinel({
  canLoadMore,
  isLoading,
  onLoadMore,
}: {
  readonly canLoadMore: boolean;
  readonly isLoading: boolean;
  readonly onLoadMore: () => void;
}) {
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const node = sentinelRef.current;
    if (!node || !canLoadMore || isLoading) {
      return;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          onLoadMore();
        }
      },
      { rootMargin: "240px 0px" }
    );
    observer.observe(node);

    return () => observer.disconnect();
  }, [canLoadMore, isLoading, onLoadMore]);

  if (!canLoadMore) {
    return null;
  }

  return (
    <div ref={sentinelRef} aria-hidden="true" className="tw-h-1 tw-w-full" />
  );
}

export function getErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}
