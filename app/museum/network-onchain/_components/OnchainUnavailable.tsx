import Link from "next/link";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import { TEXT_LINK } from "./OnchainParts";

const locale = DEFAULT_LOCALE;

/**
 * The page a visitor gets when the registry or its records cannot be read: what
 * happened, that nothing was shown or changed, a retry and a way out.
 */
export function OnchainUnavailable({
  retryHref,
}: Readonly<{ retryHref: string }>) {
  return (
    <section
      role="alert"
      className="tw-max-w-3xl tw-rounded-2xl tw-border tw-border-solid tw-border-yellow-400/30 tw-bg-yellow-400/10 tw-p-6"
    >
      <h1 className="tw-m-0 tw-text-2xl tw-font-semibold tw-text-iron-50">
        {t(locale, "museum.onchain.unavailable.heading")}
      </h1>
      <p className="tw-m-0 tw-mt-3 tw-text-base tw-leading-7 tw-text-iron-200">
        {t(locale, "museum.onchain.unavailable.body")}
      </p>
      <div className="tw-mt-5 tw-flex tw-flex-wrap tw-items-center tw-gap-x-6 tw-gap-y-3">
        {/* A plain link: the page reads the registry again on the server. */}
        <a
          href={retryHref}
          className="tw-inline-flex tw-min-h-11 tw-items-center tw-rounded-md tw-border tw-border-solid tw-border-iron-500 tw-px-4 tw-text-sm tw-font-medium tw-text-iron-50 tw-no-underline hover:tw-border-primary-400 focus-visible:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400"
        >
          {t(locale, "museum.onchain.unavailable.retry")}
        </a>
        <Link href="/museum/network" className={TEXT_LINK}>
          {t(locale, "museum.onchain.unavailable.exit")}
        </Link>
      </div>
    </section>
  );
}
