"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatUtcDate } from "@/i18n/format";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/emma";
import "@/i18n/namespaces/network-browse";
import { useSetTitle } from "@/contexts/TitleContext";
import { useNftPurchasingVisibility } from "@/hooks/useNftPurchasingVisibility";
import {
  XTDH_GRANTS_FILE_DAYS,
  XTDH_GRANTS_NEWEST_PATH,
  xtdhGrantsDayLabel,
  xtdhGrantsDayPath,
} from "@/lib/open-data/xtdhGrantsFile";
import {
  ArrowDownTrayIcon,
  BellIcon,
  ChartBarIcon,
  CpuChipIcon,
  CurrencyDollarIcon,
  SparklesIcon,
  UserGroupIcon,
} from "@heroicons/react/24/outline";
import Link from "next/link";
import type { ReactNode } from "react";

interface DownloadCardProps {
  readonly href: string;
  readonly title: string;
  readonly icon: ReactNode;
}

function DownloadCard({ href, title, icon }: DownloadCardProps) {
  return (
    <Link
      href={href}
      className="tw-group tw-relative tw-flex tw-h-24 tw-w-full tw-items-center tw-gap-4 tw-rounded-xl tw-border tw-border-solid tw-border-white/10 tw-bg-gradient-to-br tw-from-iron-950 tw-to-iron-900/50 tw-px-6 tw-py-4 tw-no-underline tw-shadow-sm tw-shadow-black/20 tw-transition-all tw-duration-300 tw-ease-out focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-500 desktop-hover:hover:tw-translate-y-[-2px] desktop-hover:hover:tw-border-white/20 desktop-hover:hover:tw-shadow-lg desktop-hover:hover:tw-shadow-black/40 sm:tw-mx-auto sm:tw-max-w-2xl"
    >
      <div className="tw-absolute tw-inset-0 tw-rounded-xl tw-bg-gradient-to-br tw-from-white/0 tw-to-white/0 tw-transition-opacity tw-duration-300 desktop-hover:group-hover:tw-from-white/5 desktop-hover:group-hover:tw-to-white/0" />
      <div className="tw-relative tw-flex tw-h-10 tw-w-10 tw-items-center tw-justify-center tw-text-white tw-transition-transform tw-duration-300 desktop-hover:group-hover:tw-scale-110">
        {icon}
      </div>
      <span className="tw-relative tw-text-lg tw-font-semibold tw-text-white tw-transition-colors tw-duration-300 desktop-hover:group-hover:tw-text-iron-100">
        {title}
      </span>
    </Link>
  );
}

// Plain <a> links that open in a new tab, like the other Open Data file
// links: each one redirects to a CSV on the media host, so next/link would
// have no page to prefetch.
function XtdhGrantsCard() {
  const uiLocale = useBrowserLocale();

  return (
    <section
      aria-labelledby="xtdh-grants-title"
      className="tw-flex tw-w-full tw-flex-col tw-gap-3 tw-rounded-xl tw-border tw-border-solid tw-border-white/10 tw-bg-gradient-to-br tw-from-iron-950 tw-to-iron-900/50 tw-px-6 tw-py-4 tw-shadow-sm tw-shadow-black/20 sm:tw-mx-auto sm:tw-max-w-2xl"
    >
      <h2 id="xtdh-grants-title" className="tw-m-0 tw-text-lg">
        <a
          href={XTDH_GRANTS_NEWEST_PATH}
          target="_blank"
          rel="noopener noreferrer"
          className="tw-flex tw-items-center tw-gap-4 tw-font-semibold tw-text-white tw-no-underline focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-500 desktop-hover:hover:tw-text-iron-100"
        >
          <span className="tw-flex tw-h-10 tw-w-10 tw-shrink-0 tw-items-center tw-justify-center">
            <ArrowDownTrayIcon
              aria-hidden="true"
              className="tw-h-full tw-w-full"
            />
          </span>
          {t(uiLocale, "networkBrowse.xtdhGrants")}
        </a>
      </h2>
      <p className="tw-m-0 tw-text-sm tw-text-iron-300">
        {t(uiLocale, "networkBrowse.noteDailyCsvGrantFile", {
          startDate: formatUtcDate(uiLocale, XTDH_GRANTS_FILE_DAYS[0], {
            dateStyle: "long",
          }),
          endDate: formatUtcDate(uiLocale, XTDH_GRANTS_FILE_DAYS.at(-1), {
            dateStyle: "long",
          }),
        })}
      </p>
      <ul className="tw-m-0 tw-flex tw-list-none tw-flex-wrap tw-gap-x-4 tw-gap-y-1 tw-p-0 tw-text-sm">
        {XTDH_GRANTS_FILE_DAYS.map((day) => (
          <li key={day}>
            <a
              href={xtdhGrantsDayPath(day)}
              target="_blank"
              rel="noopener noreferrer"
              className="tw-text-primary-400 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-500 desktop-hover:hover:tw-text-primary-300"
            >
              {xtdhGrantsDayLabel(day)}
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function CommunityDownloads() {
  const locale = useBrowserLocale();
  const { hideNftPurchasing: hideSubscriptions } = useNftPurchasingVisibility();
  const title = t(locale, "networkBrowse.downloads.openDataHeading");
  useSetTitle(title);

  const items = [
    {
      href: "/open-data/network-metrics",
      title: t(locale, "networkBrowse.headingNetworkMetrics"),
      icon: <ChartBarIcon className="tw-h-full tw-w-full" />,
    },
    {
      href: "/open-data/6529bot",
      title: t(locale, "networkBrowse.heading6529botUsage"),
      icon: <CpuChipIcon className="tw-h-full tw-w-full" />,
    },
    ...(!hideSubscriptions
      ? [
          {
            href: "/open-data/meme-subscriptions",
            title: t(locale, "emma.labelMemeSubscriptions"),
            icon: <BellIcon className="tw-h-full tw-w-full" />,
          },
        ]
      : []),
    {
      href: "/open-data/rememes",
      title: t(locale, "networkBrowse.labelRememes"),
      icon: <SparklesIcon className="tw-h-full tw-w-full" />,
    },
    {
      href: "/open-data/team",
      title: t(locale, "networkBrowse.labelTeam"),
      icon: <UserGroupIcon className="tw-h-full tw-w-full" />,
    },
    {
      href: "/open-data/royalties",
      title: t(locale, "networkBrowse.labelRoyalties"),
      icon: <CurrencyDollarIcon className="tw-h-full tw-w-full" />,
    },
  ];

  return (
    <div className="tw-container tw-mx-auto tw-px-4 tw-py-4 sm:tw-px-6 lg:tw-px-8">
      <div className="tw-mb-12">
        <h1>{title}</h1>
      </div>
      <div className="tw-flex tw-flex-col tw-gap-4">
        <XtdhGrantsCard />
        {items.map((item) => (
          <DownloadCard
            key={item.href}
            href={item.href}
            title={item.title}
            icon={item.icon}
          />
        ))}
      </div>
    </div>
  );
}
