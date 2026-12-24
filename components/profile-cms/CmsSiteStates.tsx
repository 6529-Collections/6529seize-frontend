"use client";

import type { ReactNode } from "react";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import {
  DEFAULT_LOCALE,
  type SupportedLocale,
  type RouteLocale,
} from "@/i18n/locales";
import { t } from "@/i18n/messages";

type ProfileCmsStateProps = {
  readonly title: string;
  readonly children: ReactNode;
  readonly action?: ReactNode | undefined;
  readonly locale?: SupportedLocale | undefined;
};

export function ProfileCmsState({
  title,
  children,
  action,
  locale = DEFAULT_LOCALE,
}: ProfileCmsStateProps) {
  return (
    <div
      lang={locale}
      className="tailwind-scope [overflow-wrap:anywhere] tw-min-h-[60vh] tw-bg-black tw-px-4 tw-py-16 tw-text-iron-100 sm:tw-px-6 lg:tw-px-8"
    >
      <div className="tw-mx-auto tw-max-w-3xl tw-border tw-border-solid tw-border-iron-800 tw-bg-iron-950 tw-p-6 sm:tw-p-8">
        <p className="tw-mb-2 tw-text-sm tw-font-semibold tw-uppercase tw-tracking-wide tw-text-primary-300">
          {t(locale, "profileCms.state.eyebrow")}
        </p>
        <h1 className="tw-mb-3 tw-text-2xl tw-font-semibold tw-text-white">
          {title}
        </h1>
        <div className="tw-text-base tw-leading-7 tw-text-iron-300">
          {children}
        </div>
        {action ? <div className="tw-mt-6">{action}</div> : null}
      </div>
    </div>
  );
}

export function ProfileCmsEmptyState({
  requested,
  kind,
}: {
  readonly requested: RouteLocale | undefined;
  readonly kind: "site" | "route" | "page";
}) {
  const locale = useBrowserLocale("page", requested);
  const title =
    kind === "route"
      ? t(locale, "profileCms.state.routeUnavailable.title")
      : t(locale, "profileCms.state.empty.title");
  return (
    <ProfileCmsState locale={locale} title={title}>
      {kind !== "site" && (
        <p>{t(locale, "profileCms.state.empty.description")}</p>
      )}
    </ProfileCmsState>
  );
}
