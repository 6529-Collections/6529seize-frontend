import Link from "next/link";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";

export default function MuseumNetworkNotFound() {
  return (
    <div className="tailwind-scope tw-flex tw-min-h-[60vh] tw-items-center tw-bg-iron-950 tw-py-12 sm:tw-px-6">
      <div className="tw-[overflow-wrap:anywhere] tw-mx-auto tw-w-full tw-min-w-0 tw-max-w-xl tw-rounded-2xl tw-border tw-border-white/10 tw-bg-iron-900 tw-px-2 tw-py-6 tw-text-center sm:tw-px-6">
        <h1 className="tw-m-0 tw-text-lg tw-font-semibold tw-text-white sm:tw-text-2xl">
          {t(DEFAULT_LOCALE, "museum.network.notFound.title")}
        </h1>
        <p className="tw-m-0 tw-mt-3 tw-text-sm tw-leading-6 tw-text-iron-300">
          {t(DEFAULT_LOCALE, "museum.network.notFound.description")}
        </p>
        <Link
          href="/museum/network"
          className="tw-mt-6 tw-inline-flex tw-min-h-10 tw-items-center tw-rounded-lg tw-bg-primary-500 tw-px-4 tw-text-sm tw-font-semibold tw-text-white tw-no-underline hover:tw-bg-primary-400 focus-visible:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-300"
        >
          {t(DEFAULT_LOCALE, "museum.network.notFound.back")}
        </Link>
      </div>
    </div>
  );
}
