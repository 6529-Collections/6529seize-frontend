"use client";

import { darkCheckboxClassName } from "@/components/utils/input/dark-input-styles";
import Button from "@/components/utils/button/Button";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatNumber } from "@/i18n/format";
import "@/i18n/namespaces/collect";
import { t } from "@/i18n/messages";
import { useId, useState, type ReactNode } from "react";
import { ChevronDownIcon } from "@heroicons/react/24/outline";
import { compactCollectReviewAmount } from "./collect-review-presentation";
import CollectBatchDestination from "./CollectBatchDestination";
import CollectBatchReviewItem from "./CollectBatchReviewItem";
import {
  collectBatchReviewIssue,
  collectBatchReviewScope,
  collectBatchEthAmount,
} from "./collect-batch-review.helpers";
import type {
  CollectBatchAllocation,
  CollectBatchDraft,
} from "./collect-batch.types";
import { collectListingKey } from "./collect-buy.helpers";
import { defaultCollectRecipient } from "./collect-recipient.helpers";
import {
  collectSelectionTotal,
  type CollectSelectedListing,
} from "./collect-selection.helpers";

interface Props {
  readonly items: readonly CollectSelectedListing[];
  readonly profile: ApiIdentity | null;
  readonly payingWallet?: string;
  readonly initialRecipient?: string;
  readonly loading?: boolean;
  readonly error?: string | null | undefined;
  readonly disabledReason?: string | null | undefined;
  readonly connectionAction?: ReactNode;
  readonly maxItems?: number;
  readonly maxAllocations?: number;
  readonly onPrepare: (draft: CollectBatchDraft) => void;
  readonly onClose: () => void;
}

export default function CollectBatchReviewForm(props: Props) {
  return <BatchReviewDraft key={collectBatchReviewScope(props)} {...props} />;
}

function BatchReviewDraft({
  items,
  profile,
  payingWallet,
  initialRecipient,
  loading = false,
  error,
  disabledReason,
  connectionAction,
  maxItems = 128,
  maxAllocations = 256,
  onPrepare,
  onClose,
}: Props) {
  const locale = useBrowserLocale();
  const id = useId();
  const [selected, setSelected] = useState(
    () => new Set(items.map((item) => collectListingKey(item.order)))
  );
  const [delivery, setDelivery] = useState<CollectBatchAllocation>(() => ({
    recipient:
      initialRecipient ?? defaultCollectRecipient(profile, payingWallet),
    acknowledgeExternalRecipient: false,
    quantity: "1",
  }));
  const [overrides, setOverrides] = useState<
    Readonly<Record<string, readonly CollectBatchAllocation[]>>
  >({});
  const [submitted, setSubmitted] = useState(false);
  const allocationsFor = (item: CollectSelectedListing) =>
    overrides[collectListingKey(item.order)] ?? [
      { ...delivery, quantity: item.quantity },
    ];
  const chosen = items.filter((item) =>
    selected.has(collectListingKey(item.order))
  );
  const draft: CollectBatchDraft = {
    items: chosen.map((item) => ({
      ...item,
      allocations: allocationsFor(item),
    })),
  };
  const issue = collectBatchReviewIssue(
    draft.items,
    profile,
    maxItems,
    maxAllocations
  );
  const total = collectSelectionTotal(chosen);
  const compactTotal =
    total === null ? null : compactCollectReviewAmount(locale, total);
  const estimatedTotal =
    compactTotal === null
      ? t(locale, "collect.buy.listingChanged")
      : t(locale, "collect.batchReview.estimate", {
          price: `${compactTotal.approximate ? "≈ " : ""}${t(locale, "collect.batchReview.ethAmount", { amount: compactTotal.text })}`,
        });
  const allocationCount = draft.items.reduce(
    (count, item) => count + item.allocations.length,
    0
  );
  const all = chosen.length === items.length && items.length > 0;
  const showIssue =
    submitted || issue === "limit" || issue === "allocationLimit";
  const issueText =
    issue !== null && showIssue
      ? t(locale, `collect.batchReview.invalid.${issue}`, {
          max: formatNumber(locale, maxItems),
          allocations: formatNumber(locale, maxAllocations),
        })
      : null;
  return (
    <form
      aria-label={t(locale, "collect.batchReview.title")}
      className="tw-flex tw-min-w-0 tw-flex-col tw-gap-6"
      onSubmit={(event) => {
        event.preventDefault();
        setSubmitted(true);
        if (issue === null && total !== null && !loading && !disabledReason)
          onPrepare(draft);
      }}
    >
      <p className="tw-m-0 tw-text-xs tw-leading-5 tw-text-iron-400">
        {t(locale, "collect.batchReview.description")}
      </p>
      <div className="tw-rounded-xl tw-border tw-border-solid tw-border-white/10 tw-bg-white/[0.025]">
        {(Boolean(disabledReason) || Boolean(connectionAction)) && (
          <div className="tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-3 tw-border-0 tw-border-b tw-border-solid tw-border-white/10 tw-p-4">
            {disabledReason && (
              <p className="tw-m-0 tw-min-w-0 tw-flex-1 tw-basis-56 tw-text-xs tw-leading-5 tw-text-iron-300">
                {disabledReason}
              </p>
            )}
            {connectionAction}
          </div>
        )}
        <fieldset
          disabled={loading}
          className="tw-m-0 tw-min-w-0 tw-border-0 tw-px-4 tw-pb-4 tw-pt-3 [&>div]:tw-clear-both [&_[data-collect-delivery-change]]:tw-ml-auto [&_[data-collect-delivery-change]]:tw-border [&_[data-collect-delivery-change]]:tw-border-solid [&_[data-collect-delivery-change]]:tw-border-white/15 [&_[data-collect-delivery-change]]:tw-px-4 [&_[data-collect-delivery-change]]:tw-no-underline [&_[data-collect-delivery-separator]]:tw-hidden"
        >
          <legend className="tw-float-left tw-mb-1 tw-w-full tw-text-xs tw-font-medium tw-text-iron-400">
            {t(locale, "collect.batchReview.defaultDelivery")}
          </legend>
          <CollectBatchDestination
            allocation={delivery}
            profile={profile}
            payingWallet={payingWallet}
            disabled={loading}
            onChange={setDelivery}
          />
        </fieldset>
      </div>
      <div className="tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-2 tw-border-x-0 tw-border-b tw-border-t-0 tw-border-solid tw-border-white/10 tw-pb-2">
        <label className="tw-flex tw-min-h-11 tw-cursor-pointer tw-items-center tw-gap-3 tw-text-xs tw-text-iron-200">
          <input
            type="checkbox"
            checked={all}
            disabled={loading || items.length === 0}
            ref={(element) => {
              if (element) element.indeterminate = chosen.length > 0 && !all;
            }}
            onChange={() =>
              setSelected(
                all
                  ? new Set()
                  : new Set(items.map((item) => collectListingKey(item.order)))
              )
            }
            className={darkCheckboxClassName}
          />
          {t(locale, "collect.batchReview.selectAll")}
        </label>
        <span
          aria-live="polite"
          className="tw-text-xs tw-tabular-nums tw-text-iron-400"
        >
          {t(locale, "collect.batchReview.selected", {
            selected: formatNumber(locale, chosen.length),
            total: formatNumber(locale, items.length),
          })}
        </span>
      </div>
      <ul className="-tw-mt-6 tw-mb-0 tw-list-none tw-p-0">
        {items.map((item) => {
          const key = collectListingKey(item.order);
          return (
            <CollectBatchReviewItem
              key={key}
              item={item}
              selected={selected.has(key)}
              allocations={allocationsFor(item)}
              customized={overrides[key] !== undefined}
              profile={profile}
              payingWallet={payingWallet}
              disabled={loading}
              canAddAllocation={allocationCount < maxAllocations}
              onToggle={() =>
                setSelected((current) => {
                  const next = new Set(current);
                  if (next.has(key)) next.delete(key);
                  else next.add(key);
                  return next;
                })
              }
              onChange={(allocations) =>
                setOverrides((current) => ({ ...current, [key]: allocations }))
              }
              onReset={() =>
                setOverrides((current) => {
                  const next = { ...current };
                  delete next[key];
                  return next;
                })
              }
            />
          );
        })}
      </ul>
      {(issueText ?? error) && (
        <p
          id={`${id}-error`}
          role="alert"
          className="tw-m-0 tw-text-xs tw-leading-5 tw-text-red"
        >
          {issueText ?? error}
        </p>
      )}
      <div className="tw-sticky tw-bottom-0 tw-z-20 tw-mt-auto tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-4 tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-white/10 tw-bg-iron-950 tw-py-4">
        <div
          aria-live="polite"
          className="tw-min-w-0 tw-flex-1 tw-basis-64 tw-space-y-1"
        >
          {total !== null && compactTotal?.approximate ? (
            <details className="tw-group/total tw-min-w-0">
              <summary
                aria-label={t(locale, "collect.batchReview.estimate", {
                  price: `${t(locale, "collect.checkout.approximate")} ${t(locale, "collect.batchReview.ethAmount", { amount: compactTotal.text })}`,
                })}
                className="tw-flex tw-min-h-11 tw-cursor-pointer tw-list-none tw-items-center tw-gap-1 tw-rounded-md tw-text-sm tw-font-medium tw-tabular-nums tw-text-iron-100 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-400 [&::-webkit-details-marker]:tw-hidden"
              >
                {estimatedTotal}
                <ChevronDownIcon
                  aria-hidden="true"
                  className="tw-size-3 tw-shrink-0 tw-text-iron-400 group-open/total:tw-rotate-180"
                />
              </summary>
              <p className="tw-m-0 tw-text-xs tw-leading-5 tw-text-iron-400 [overflow-wrap:anywhere]">
                <span className="tw-block">
                  {t(locale, "collect.review.exactAmounts")}
                </span>
                {collectBatchEthAmount(locale, total)}
              </p>
            </details>
          ) : (
            <p className="tw-m-0 tw-text-sm tw-font-medium tw-tabular-nums tw-text-iron-100">
              {estimatedTotal}
            </p>
          )}
          <p className="tw-m-0 tw-text-pretty tw-text-xs tw-leading-5 tw-text-iron-400">
            {t(locale, "collect.batchReview.nextStep")}
          </p>
        </div>
        <div className="tw-flex tw-w-full tw-flex-wrap tw-gap-2 sm:tw-w-auto">
          <Button
            type="submit"
            variant="action"
            size="lg"
            className="tw-flex-1 sm:tw-flex-none"
            loading={loading}
            disabled={
              issue !== null || total === null || Boolean(disabledReason)
            }
            aria-describedby={issueText || error ? `${id}-error` : undefined}
          >
            {t(locale, "collect.batchReview.prepare")}
          </Button>
          <Button
            variant="secondary"
            size="lg"
            className="tw-flex-1 sm:tw-flex-none"
            disabled={loading}
            onClick={onClose}
          >
            {t(locale, "collect.batchReview.back")}
          </Button>
        </div>
      </div>
    </form>
  );
}
