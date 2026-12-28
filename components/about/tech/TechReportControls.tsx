"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatInteger } from "@/i18n/format";
import { getMessageLocale, t, tRich } from "@/i18n/messages";
import "@/i18n/namespaces/network-browse";
import type { ReactNode } from "react";

const copy = {
  back: "networkBrowse.techReport.back",
  source: "networkBrowse.techReport.source",
  contents: "networkBrowse.techReport.contents",
  view: "networkBrowse.techReport.view",
  prsCovered: "about.tech.index.prsCovered",
  total: "about.tech.report.total",
  repos: "about.tech.report.repos",
  daily: "about.tech.report.daily",
  toc: "about.tech.report.tocDescription",
} as const;

export function ReportLabel({ name }: Readonly<{ name: keyof typeof copy }>) {
  const locale = useBrowserLocale();
  return (
    <span lang={getMessageLocale(locale, copy[name])}>
      {t(locale, copy[name])}
    </span>
  );
}
export function ReportCount({
  value,
  showUnit = false,
}: Readonly<{ value: number; showUnit?: boolean }>) {
  const locale = useBrowserLocale();
  const count = formatInteger(locale, value);
  return (
    <span lang={locale}>
      {showUnit ? t(locale, "about.tech.report.prCount", { count }) : count}
    </span>
  );
}
export function ReportNavigation({
  children,
}: Readonly<{ children: ReactNode }>) {
  const locale = useBrowserLocale();
  return (
    <nav
      lang={locale}
      aria-label={t(locale, "networkBrowse.techReport.navigation")}
    >
      {children}
    </nav>
  );
}

export function ReportActivity({ href }: Readonly<{ href: string }>) {
  const locale = useBrowserLocale();
  return (
    <span lang={locale}>
      {tRich<ReactNode>(locale, "about.tech.report.liveActivity", {
        followTheRepo: (
          <a
            href={href}
            key="follow-the-repo"
            target="_blank"
            rel="noreferrer"
            className="hover:tw-text-primary-200 tw-rounded-sm tw-font-semibold tw-text-primary-300 focus:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400 focus-visible:tw-ring-offset-2 focus-visible:tw-ring-offset-iron-950"
          >
            {t(locale, "about.tech.index.followTheRepo")}
          </a>
        ),
      })}
    </span>
  );
}

export function ReportSummary({
  count,
  focus,
  stateSummary,
}: Readonly<{ count: number; focus: string; stateSummary: string }>) {
  const locale = useBrowserLocale();
  return (
    <span lang={locale}>
      {tRich<ReactNode>(locale, "about.tech.report.repoSummary", {
        count: formatInteger(locale, count),
        focus: (
          <span lang="en-US" key="focus">
            {focus}
          </span>
        ),
        stateSummary: (
          <span lang="en-US" key="state">
            {stateSummary}
          </span>
        ),
      })}
    </span>
  );
}
