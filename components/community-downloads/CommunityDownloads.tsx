"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/emma";
import "@/i18n/namespaces/network-browse";
import { useSetTitle } from "@/contexts/TitleContext";
import { useNftPurchasingVisibility } from "@/hooks/useNftPurchasingVisibility";
import {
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
