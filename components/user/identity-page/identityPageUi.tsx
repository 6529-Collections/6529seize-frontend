"use client";

import type { ReactNode } from "react";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/identity-page";

/** A card on the identity page's tabs. */
export const IDENTITY_CARD_BASE_CLASS =
  "tw-rounded-xl tw-bg-iron-950 tw-p-4 sm:tw-p-5";
export const IDENTITY_CARD_CLASS = `${IDENTITY_CARD_BASE_CLASS} tw-border tw-border-solid tw-border-iron-800`;

export function IdentitySection({
  id,
  heading,
  headingClassName = "",
  aside,
  children,
}: {
  readonly id: string;
  readonly heading: ReactNode;
  readonly headingClassName?: string;
  readonly aside?: ReactNode;
  readonly children: ReactNode;
}) {
  return (
    <section aria-labelledby={`${id}-heading`} className="tw-space-y-3">
      <div className="tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-2">
        <h2
          id={`${id}-heading`}
          className={`tw-m-0 tw-flex tw-items-center tw-gap-2 tw-text-lg tw-font-semibold tw-text-iron-100 ${headingClassName}`}
        >
          {heading}
        </h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

/** One label and value of a definition list. */
export function IdentityFact({
  label,
  children,
}: {
  readonly label: ReactNode;
  readonly children: ReactNode;
}) {
  return (
    <div className="tw-min-w-0">
      <dt className="tw-text-[13px] tw-leading-5 tw-text-iron-400">{label}</dt>
      <dd className="tw-m-0 tw-mt-0.5 tw-break-words tw-text-sm tw-font-medium tw-leading-6 tw-text-iron-100">
        {children}
      </dd>
    </div>
  );
}

/** A row for something this page will show once its read exists. */
export function ComingRow({ label }: { readonly label: ReactNode }) {
  const locale = useBrowserLocale();
  return (
    <div
      className="tw-flex tw-items-center tw-justify-between tw-gap-3 tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-iron-800 tw-py-3 first:tw-border-t-0"
      data-coming=""
    >
      <span className="tw-text-sm tw-text-iron-300">{label}</span>
      <span className="tw-rounded-full tw-bg-iron-900 tw-px-2.5 tw-py-0.5 tw-text-xs tw-font-medium tw-text-iron-300 tw-ring-1 tw-ring-inset tw-ring-iron-700">
        {t(locale, "identityPage.common.coming")}
      </span>
    </div>
  );
}

/**
 * What a chain read shows before its answer: reading, a failure with
 * Try again, or that this build doesn't read the 6529 chain.
 */
export function ChainReadState({
  state,
  onRetry,
  errorText,
}: {
  readonly state: "reading" | "error" | "no-gateway";
  readonly onRetry?: (() => void) | undefined;
  /** What failed, in place of "Couldn't read the 6529 chain." */
  readonly errorText?: string | undefined;
}) {
  const locale = useBrowserLocale();
  if (state === "reading") {
    return (
      <p role="status" className="tw-m-0 tw-text-sm tw-text-iron-400">
        {t(locale, "identityPage.common.reading")}
      </p>
    );
  }
  if (state === "no-gateway") {
    return (
      <p className="tw-m-0 tw-text-sm tw-text-iron-400">
        {t(locale, "identityPage.common.noGateway")}
      </p>
    );
  }
  return (
    <div role="alert" className="tw-flex tw-flex-wrap tw-items-center tw-gap-3">
      <p className="tw-m-0 tw-text-sm tw-text-iron-300">
        {errorText ?? t(locale, "identityPage.common.readError")}
      </p>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="tw-min-h-9 tw-rounded-lg tw-border tw-border-solid tw-border-iron-700 tw-bg-iron-900 tw-px-3 tw-text-sm tw-font-medium tw-text-iron-100 desktop-hover:hover:tw-bg-iron-800"
        >
          {t(locale, "identityPage.common.retry")}
        </button>
      ) : null}
    </div>
  );
}
