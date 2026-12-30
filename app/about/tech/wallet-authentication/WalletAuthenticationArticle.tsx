"use client";

import Link from "next/link";
import { useSetTitle } from "@/contexts/TitleContext";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { getMessageLocale, t } from "@/i18n/messages";

export default function WalletAuthenticationArticle() {
  const locale = useBrowserLocale();
  useSetTitle(t(locale, "about.tech.walletAuth.metadata.title"));

  return (
    <article
      lang={getMessageLocale(locale, "about.tech.walletAuth.title")}
      className="tw-w-full tw-text-iron-50 [overflow-wrap:anywhere]"
    >
      <Link
        href="/about/tech"
        className="hover:tw-text-primary-200 tw-mb-5 tw-inline-flex tw-min-h-6 tw-items-center tw-text-sm tw-font-semibold tw-text-primary-300 tw-no-underline focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-400"
      >
        {t(locale, "about.tech.walletAuth.backToTech")}
      </Link>

      <header className="tw-w-full tw-pb-4">
        <p className="tw-mb-2 tw-text-xs tw-font-semibold tw-uppercase tw-leading-4 tw-text-iron-50">
          {t(locale, "about.tech.walletAuth.eyebrow")}
        </p>
        <h1 className="tw-mb-4 tw-text-3xl tw-font-semibold tw-leading-tight tw-text-iron-50 md:tw-text-4xl">
          {t(locale, "about.tech.walletAuth.title")}
        </h1>
        <p className="tw-mb-0 tw-text-base tw-leading-7 tw-text-iron-50">
          {t(locale, "about.tech.walletAuth.lead")}
        </p>
      </header>

      <div className="tw-flex tw-w-full tw-flex-col tw-gap-8 tw-text-base tw-leading-7 tw-text-iron-50">
        <section aria-labelledby="what-is-changing-heading">
          <h2
            id="what-is-changing-heading"
            className="tw-mb-3 tw-text-2xl tw-font-semibold tw-text-iron-50"
          >
            {t(locale, "about.tech.walletAuth.whatIsChanging.title")}
          </h2>
          <p className="tw-mb-3">
            {t(locale, "about.tech.walletAuth.whatIsChanging.identity")}
          </p>
          <p className="tw-mb-0">
            {t(locale, "about.tech.walletAuth.whatIsChanging.session")}
          </p>
        </section>

        <section aria-labelledby="what-to-do-heading">
          <h2
            id="what-to-do-heading"
            className="tw-mb-3 tw-text-2xl tw-font-semibold tw-text-iron-50"
          >
            {t(locale, "about.tech.walletAuth.whatToDo.title")}
          </h2>
          <ul className="tw-mb-0 tw-grid tw-gap-3 tw-pl-5">
            <li>
              {t(locale, "about.tech.walletAuth.whatToDo.upgrade", {
                prompt: t(locale, "about.tech.walletAuth.whatToDo.prompt"),
              })}
            </li>
            <li>{t(locale, "about.tech.walletAuth.whatToDo.noGas")}</li>
            <li>
              {t(locale, "about.tech.walletAuth.whatToDo.reminder", {
                action: t(
                  locale,
                  "about.tech.walletAuth.whatToDo.reminderAction"
                ),
              })}
            </li>
          </ul>
        </section>

        <section aria-labelledby="why-now-heading">
          <h2
            id="why-now-heading"
            className="tw-mb-3 tw-text-2xl tw-font-semibold tw-text-iron-50"
          >
            {t(locale, "about.tech.walletAuth.whyNow.title")}
          </h2>
          <p className="tw-mb-3">
            {t(locale, "about.tech.walletAuth.whyNow.deadline")}
          </p>
          <p className="tw-mb-0">
            {t(locale, "about.tech.walletAuth.whyNow.features")}
          </p>
        </section>

        <section aria-labelledby="safe-heading">
          <h2
            id="safe-heading"
            className="tw-mb-3 tw-text-2xl tw-font-semibold tw-text-iron-50"
          >
            {t(locale, "about.tech.walletAuth.same.title")}
          </h2>
          <ul className="tw-mb-0 tw-grid tw-gap-3 tw-pl-5">
            <li>{t(locale, "about.tech.walletAuth.same.profile")}</li>
            <li>{t(locale, "about.tech.walletAuth.same.assets")}</li>
            <li>{t(locale, "about.tech.walletAuth.same.desktop")}</li>
          </ul>
        </section>

        <section aria-labelledby="api-builders-heading">
          <h2
            id="api-builders-heading"
            className="tw-mb-3 tw-text-2xl tw-font-semibold tw-text-iron-50"
          >
            {t(locale, "about.tech.walletAuth.builders.title")}
          </h2>
          <p className="tw-mb-3">
            {t(locale, "about.tech.walletAuth.builders.body")}
          </p>
          <Link
            href="/tools/api/authentication"
            className="hover:tw-text-primary-200 tw-font-semibold tw-text-primary-300 tw-no-underline focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-400"
          >
            {t(locale, "about.tech.walletAuth.builders.link")}
          </Link>
        </section>
      </div>
    </article>
  );
}
