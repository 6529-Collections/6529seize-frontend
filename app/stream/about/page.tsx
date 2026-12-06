import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { getAppMetadata } from "@/components/providers/metadata";
import { publicEnv } from "@/config/env";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import type { MessageKey } from "@/i18n/messages/en-US.complete";
import "@/i18n/namespaces/stream";

const LINK =
  "tw-font-medium tw-text-primary-300 tw-underline tw-decoration-primary-400/50 tw-underline-offset-4 hover:tw-text-primary-400";

/** Each section: a heading and one or two short paragraphs. */
const SECTIONS: readonly (readonly [MessageKey, readonly MessageKey[]])[] = [
  ["stream.about.oneTitle", ["stream.about.one1", "stream.about.one2"]],
  ["stream.about.editionsTitle", ["stream.about.editions1", "stream.about.editions2"]],
  ["stream.about.finishTitle", ["stream.about.finish1"]],
  ["stream.about.paidTitle", ["stream.about.paid1"]],
  ["stream.about.independentTitle", ["stream.about.independent1"]],
  ["stream.about.testnetTitle", ["stream.about.testnet1"]],
];

/** /stream/about: how a 6529 Stream sale works, in a few short sections. */
export default function StreamAboutPage() {
  if (publicEnv.STREAM_ENABLED !== true) notFound();
  const locale = DEFAULT_LOCALE;
  return (
    <article className="tw-max-w-2xl">
      <nav aria-label={t(locale, "stream.nav.label")} className="tw-mb-4 tw-text-sm">
        <Link href="/stream" className={LINK}>
          <span aria-hidden="true">← </span>
          {t(locale, "stream.about.back")}
        </Link>
      </nav>
      <h1 className="tw-m-0 tw-text-2xl tw-font-semibold tw-leading-tight tw-tracking-tight tw-text-iron-50 sm:tw-text-3xl">
        {t(locale, "stream.about.title")}
      </h1>
      {SECTIONS.map(([title, paragraphs]) => (
        <section key={title} className="tw-mt-8">
          <h2 className="tw-m-0 tw-text-lg tw-font-semibold tw-leading-6 tw-text-iron-100">{t(locale, title)}</h2>
          {paragraphs.map((paragraph) => (
            <p key={paragraph} className="tw-m-0 tw-mt-2 tw-text-sm tw-leading-6 tw-text-iron-300">
              {t(locale, paragraph)}
            </p>
          ))}
        </section>
      ))}
      <p className="tw-m-0 tw-mt-10 tw-text-sm">
        <Link href="/stream/developers" className={LINK}>
          {t(locale, "stream.about.developers")}
        </Link>
      </p>
    </article>
  );
}

export function generateMetadata(): Metadata {
  return getAppMetadata(
    {
      title: t(DEFAULT_LOCALE, "stream.about.metaTitle"),
      description: t(DEFAULT_LOCALE, "stream.about.metaDescription"),
    },
    { robots: { index: false, follow: false } }
  );
}
