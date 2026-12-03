import clsx from "clsx";
import type { Metadata } from "next";

import {
  ABOUT_LEAD_TEXT_CLASS_NAME,
  ABOUT_PAGE_TITLE_CLASS_NAME,
  CONTENT_PAGE_CONTAINER_CLASS,
  CONTENT_PAGE_MAIN_CLASS,
} from "@/components/about/AboutLayout";
import { getAppMetadata } from "@/components/providers/metadata";
import BotGrantSigner from "@/components/tools/bot-grant/BotGrantSigner";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import { PINNED_BOT_GRANTS } from "@/lib/bot-grants/pinned-grants";
import styles from "@/styles/Home.module.css";

const BOT_GRANT_PAGE_LOCALE = DEFAULT_LOCALE;

// A one-off page for the holders of 6529.io's bot wallets, linked from
// nowhere and kept out of search. It takes no URL input: what a wallet signs
// is pinned in reviewed code (lib/bot-grants/pinned-grants.ts).
export const metadata: Metadata = getAppMetadata(
  {
    title: t(BOT_GRANT_PAGE_LOCALE, "tools.botGrant.metadata.title"),
    description: t(
      BOT_GRANT_PAGE_LOCALE,
      "tools.botGrant.metadata.description"
    ),
  },
  { robots: { index: false, follow: false } }
);

export default function BotGrantPage() {
  const locale = BOT_GRANT_PAGE_LOCALE;
  return (
    <main className={clsx(styles["main"], CONTENT_PAGE_MAIN_CLASS)}>
      <div
        className={clsx(
          CONTENT_PAGE_CONTAINER_CLASS,
          "tw-mx-auto tw-flex tw-w-full tw-max-w-xl tw-flex-col tw-gap-6 sm:tw-pt-10"
        )}
      >
        <header>
          <p className="tw-m-0 tw-mb-2 tw-text-label tw-font-semibold tw-uppercase tw-text-iron-400">
            {t(locale, "tools.botGrant.eyebrow")}
          </p>
          <h1 className={ABOUT_PAGE_TITLE_CLASS_NAME}>
            {t(locale, "tools.botGrant.title")}
          </h1>
          <p className={clsx(ABOUT_LEAD_TEXT_CLASS_NAME, "tw-m-0 tw-mt-3")}>
            {t(locale, "tools.botGrant.lead")}
          </p>
        </header>
        <BotGrantSigner grants={PINNED_BOT_GRANTS} />
      </div>
    </main>
  );
}
