"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatInteger, formatNumber, formatPercent } from "@/i18n/format";
import type { MessageLocale } from "@/i18n/locales";
import { getMessageLocale, t, type MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/reviewbot-admin";
import type { ReviewbotAdminFailure } from "@/services/reviewbot-admin-api";
import { useId, type ReactNode } from "react";
import { formatDateTime } from "./reviewbot-admin.format";

type AdminKey = Extract<MessageKey, `reviewbotAdmin.${string}`>;
type LabelId<Key extends AdminKey = AdminKey> =
  Key extends `reviewbotAdmin.${infer Id}` ? Id : never;
type UsageKey = Extract<MessageKey, `reviewbotUsage.${string}`>;

export function AdminText(
  props: Readonly<
    | { id: LabelId; params?: Record<string, string | number> }
    | { usage: UsageKey; params?: Record<string, string | number> }
  >
) {
  const locale = useBrowserLocale();
  const key: MessageKey =
    "id" in props ? `reviewbotAdmin.${props.id}` : props.usage;
  return (
    <span lang={getMessageLocale(locale, key)}>
      {t(locale, key, props.params)}
    </span>
  );
}

export function AdminFailure({
  failure,
}: Readonly<{ failure: ReviewbotAdminFailure }>) {
  if (failure.kind === "http") {
    return <AdminText id="failure.http" params={{ status: failure.status }} />;
  }
  return (
    <AdminText
      id={failure.kind === "invalid" ? "failure.invalid" : "failure.load"}
    />
  );
}

function formatCurrency(locale: MessageLocale, value: number) {
  return formatNumber(locale, value, {
    currency: "USD",
    maximumFractionDigits: 2,
    style: "currency",
  });
}

function formatShare(locale: MessageLocale, value: number) {
  return formatNumber(locale, value / 100, {
    style: "percent",
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
}

export function AdminNumber({
  value,
  format = "integer",
}: Readonly<{
  value: number;
  format?: "integer" | "currency" | "percent" | "share";
}>) {
  const locale = useBrowserLocale();
  switch (format) {
    case "currency":
      return formatCurrency(locale, value);
    case "percent":
      return formatPercent(locale, value / 100);
    case "share":
      return formatShare(locale, value);
    case "integer":
      return formatInteger(locale, value);
  }
}

export function AdminTime({ value }: Readonly<{ value: string }>) {
  const locale = useBrowserLocale();
  return formatDateTime(value, locale);
}

export function AdminTopCost({
  name,
  cost,
  percent,
}: Readonly<{ name: string; cost: number; percent: number }>) {
  const locale = useBrowserLocale();
  return (
    <AdminText
      usage="reviewbotUsage.values.topCost"
      params={{
        name,
        cost: formatCurrency(locale, cost),
        percent: formatShare(locale, percent),
      }}
    />
  );
}

const tableTitles = {
  requestors: "reviewbotAdmin.requestors",
  prAuthors: "reviewbotAdmin.prAuthors",
  repositories: "reviewbotUsage.sections.repositories",
  providersModels: "reviewbotUsage.sections.providersModels",
  pullRequests: "reviewbotAdmin.pullRequests",
} as const satisfies Record<string, MessageKey>;

export type AdminTableTitle = keyof typeof tableTitles;

// Only the visible rows cross this boundary. The endpoint responses and
// operator checks stay on the server.
export function AdminTable({
  title,
  count,
  children,
}: Readonly<{
  title: AdminTableTitle;
  count: number;
  children: ReactNode;
}>) {
  const locale = useBrowserLocale();
  const id = useId();
  const key = tableTitles[title];
  const heading = t(locale, key);
  return (
    <section className="tw-mt-10">
      <div className="tw-mb-4 tw-flex tw-flex-wrap tw-items-baseline tw-justify-between tw-gap-4">
        <h2
          id={id}
          lang={getMessageLocale(locale, key)}
          className="tw-mb-0 tw-text-2xl tw-font-semibold tw-text-white"
        >
          {heading}
        </h2>
        <span className="tw-text-sm tw-text-iron-400">
          <AdminText
            id="rowCount"
            params={{ count: formatInteger(locale, count) }}
          />
        </span>
      </div>
      {count > 0 ? (
        <div
          className="tw-overflow-x-auto focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:-tw-outline-offset-2 focus-visible:tw-outline-primary-300"
          role="region"
          tabIndex={0}
          aria-label={t(locale, "reviewbotUsage.table.scrollableLabel", {
            title: heading,
          })}
        >
          <table
            aria-labelledby={id}
            className="tw-min-w-full tw-border-collapse"
          >
            {children}
          </table>
        </div>
      ) : (
        <p className="tw-mb-0 tw-border-t tw-border-solid tw-border-white/10 tw-pt-4 tw-text-sm tw-text-iron-400">
          <AdminText id="noRows" />
        </p>
      )}
    </section>
  );
}
