import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import { HistoryNotice } from "@/components/stream-sepolia/HistoryNotice";
import { InstanceNotice, InstanceSwitch } from "@/components/stream-sepolia/InstanceSwitch";
import { RefundBanner } from "@/components/stream-sepolia/RefundBanner";
import { TxResultBar } from "@/components/stream-sepolia/TxResultBar";
import { StreamClients } from "@/components/stream-sepolia/StreamClients";
import { StreamNav } from "@/components/stream-sepolia/StreamNav";
import { publicEnv } from "@/config/env";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/stream";
import "@/i18n/namespaces/stream-sepolia";

/**
 * The 6529 Stream Sepolia test pages. They exist only where the site's wallet
 * stack includes Sepolia (staging and local testing), never in production.
 */
export default function StreamSepoliaLayout({ children }: { readonly children: ReactNode }) {
  if (publicEnv.STREAM_ENABLED !== true) {
    notFound();
  }
  return (
    <main className="tailwind-scope tw-min-h-screen tw-bg-[#0D0D0F] tw-pb-16 tw-text-iron-100">
      <StreamClients />
      <div
        role="note"
        className="tw-border-0 tw-border-b tw-border-solid tw-border-amber-400/20 tw-bg-amber-400/[0.06] tw-px-4 tw-py-2 tw-text-center tw-text-[13px] tw-text-amber-200"
      >
        {t(DEFAULT_LOCALE, "streamSepolia.notice")}
      </div>
      <div className="tw-mx-auto tw-max-w-7xl tw-px-4 sm:tw-px-6 lg:tw-px-8">
        {/* The nav has its own full-width row, so it never competes with the eyebrow for space. */}
        <div className="tw-flex tw-flex-col tw-gap-3 tw-border-0 tw-border-b tw-border-solid tw-border-white/[0.07] tw-pt-6">
          <Link
            href="/stream/developers"
            className="tw-text-sm tw-font-medium tw-text-primary-300 tw-underline tw-decoration-primary-400/50 tw-underline-offset-4 hover:tw-text-primary-400"
          >
            <span aria-hidden="true">← </span>
            {t(DEFAULT_LOCALE, "stream.dev.title")}
          </Link>
          <p className="tw-m-0 tw-text-[11px] tw-font-semibold tw-uppercase tw-tracking-wider tw-text-iron-400">
            {t(DEFAULT_LOCALE, "streamSepolia.eyebrow")}
          </p>
          <StreamNav />
        </div>
        <div className="tw-pt-8">
          <InstanceNotice />
          <HistoryNotice />
          <RefundBanner />
          <TxResultBar />
          {children}
        </div>
        <footer className="tw-mt-16 tw-border-0 tw-border-t tw-border-solid tw-border-white/[0.07] tw-pt-6">
          <InstanceSwitch />
        </footer>
      </div>
    </main>
  );
}
