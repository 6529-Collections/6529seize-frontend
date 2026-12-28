"use client";

import "@/i18n/namespaces/about-collections";
import { ArrowRightIcon, ArrowUpRightIcon } from "@heroicons/react/24/outline";
import Image from "next/image";
import Link from "next/link";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import type { MessageLocale } from "@/i18n/locales";
import { getMessageLocale, t, type MessageKey } from "@/i18n/messages";
import { AboutSection } from "@/types/enums";
import { useNftPurchasingVisibility } from "@/hooks/useNftPurchasingVisibility";

import {
  ABOUT_PAGE_TITLE_CLASS_NAME,
  ABOUT_EDITORIAL_SECTION_HEADING_CLASS_NAME,
  ABOUT_SECTION_DIVIDER_CLASS_NAME,
} from "./AboutLayout";

type Resource = {
  readonly titleKey: MessageKey;
  readonly href: string;
  readonly destination: string;
  readonly opensNewTab: boolean;
};

const RESOURCES: readonly Resource[] = [
  {
    titleKey: "about.memes.resources.collection.title",
    href: "/the-memes",
    destination: "6529.io/the-memes",
    opensNewTab: true,
  },
  {
    titleKey: "about.memes.resources.network.title",
    href: "/network",
    destination: "6529.io/network",
    opensNewTab: true,
  },
  {
    titleKey: "about.memes.resources.faq.title",
    href: `/about/${AboutSection.FAQ}`,
    destination: "6529.io/about/faq",
    opensNewTab: true,
  },
  {
    titleKey: "about.memes.resources.chat.title",
    href: "/waves/0849642f-1770-4de2-9cbc-70aae59c17ff",
    destination: "Memes-Chat",
    opensNewTab: false,
  },
  {
    titleKey: "about.memes.resources.minting.title",
    href: `/about/${AboutSection.MINTING}`,
    destination: "6529.io/about/minting",
    opensNewTab: true,
  },
];

function ResourceCard({
  resource,
  locale,
}: {
  readonly resource: Resource;
  readonly locale: MessageLocale;
}) {
  const Icon = resource.opensNewTab ? ArrowUpRightIcon : ArrowRightIcon;
  const title = t(locale, resource.titleKey);
  const externalAttributes = resource.opensNewTab
    ? { rel: "noopener noreferrer", target: "_blank" }
    : {};

  return (
    <li className="tw-list-none">
      <Link
        {...externalAttributes}
        aria-label={
          resource.opensNewTab
            ? t(locale, "about.memes.resources.newTabAriaLabel", {
                title,
              })
            : undefined
        }
        className="tw-group tw-grid tw-min-h-20 tw-grid-cols-[minmax(0,1fr)_auto] tw-items-center tw-gap-x-5 tw-gap-y-2 tw-border-x-0 tw-border-b tw-border-t-0 tw-border-solid tw-border-white/10 tw-py-5 tw-text-iron-100 tw-no-underline tw-transition-colors tw-duration-200 hover:tw-border-white/25 hover:tw-text-white hover:tw-no-underline focus:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400 focus-visible:tw-ring-offset-2 focus-visible:tw-ring-offset-[#0D0D0F] sm:tw-grid-cols-[minmax(12rem,0.8fr)_minmax(0,1fr)_auto]"
        href={resource.href}
      >
        <h3 className="tw-m-0 tw-text-base tw-font-semibold tw-leading-6 tw-text-iron-50">
          {title}
        </h3>
        <span className="tw-col-start-1 tw-row-start-2 tw-min-w-0 tw-truncate tw-text-sm tw-font-medium tw-leading-5 tw-text-iron-500 sm:tw-col-start-2 sm:tw-row-start-1 sm:tw-text-iron-400">
          {resource.destination}
        </span>
        <Icon
          aria-hidden="true"
          className="tw-col-start-2 tw-row-span-2 tw-row-start-1 tw-size-5 tw-shrink-0 tw-text-iron-500 tw-transition group-hover:tw-translate-x-0.5 group-hover:tw-text-primary-300 motion-reduce:tw-transition-none sm:tw-col-start-3 sm:tw-row-span-1"
        />
      </Link>
    </li>
  );
}

export default function AboutMemes() {
  const locale = useBrowserLocale();
  const { hideNftPurchasing } = useNftPurchasingVisibility();
  const resources = RESOURCES.filter(
    (resource) =>
      !hideNftPurchasing || resource.href !== `/about/${AboutSection.MINTING}`
  );
  return (
    <article
      lang={locale}
      className="tw-overflow-hidden tw-bg-[#0D0D0F] tw-text-iron-100"
    >
      <header
        className={`tw-border-x-0 tw-border-b tw-border-t-0 tw-border-solid ${ABOUT_SECTION_DIVIDER_CLASS_NAME}`}
      >
        <div className="tw-mx-auto tw-w-full tw-max-w-[1400px] tw-px-4 tw-pb-14 tw-pt-12 sm:tw-px-6 sm:tw-pb-20 sm:tw-pt-16 lg:tw-px-8 lg:tw-pb-24 lg:tw-pt-20">
          <p className="tw-m-0 tw-mb-5 tw-text-xs tw-font-semibold tw-uppercase tw-leading-5 tw-tracking-[0.16em] tw-text-primary-300">
            {t(locale, "about.memes.eyebrow")}
          </p>
          <h1 className={ABOUT_PAGE_TITLE_CLASS_NAME} id="about-memes-title">
            {t(locale, "about.memes.title")}
          </h1>
          <div className="tw-mt-10 sm:tw-mt-14 lg:tw-mt-16">
            <Image
              className="tw-h-auto tw-w-full"
              unoptimized
              loading="eager"
              priority
              width={2187}
              height={801}
              src="/memes-preview.png"
              alt="The Memes"
            />
          </div>
        </div>
      </header>

      <div className="tw-mx-auto tw-w-full tw-max-w-[1400px] tw-px-4 sm:tw-px-6 lg:tw-px-8">
        <section
          aria-labelledby="about-memes-shared-title"
          className={`tw-grid tw-gap-6 tw-border-x-0 tw-border-b tw-border-t-0 tw-border-solid tw-py-10 sm:tw-gap-8 sm:tw-py-16 lg:tw-grid-cols-[minmax(14rem,0.72fr)_minmax(0,1.28fr)] lg:tw-gap-16 lg:tw-py-20 ${ABOUT_SECTION_DIVIDER_CLASS_NAME}`}
        >
          <header className="lg:tw-sticky lg:tw-top-24 lg:tw-self-start">
            <h2
              className="tw-m-0 tw-text-xs tw-font-semibold tw-uppercase tw-leading-5 tw-tracking-[0.16em] tw-text-iron-500"
              id="about-memes-shared-title"
            >
              {t(locale, "about.memes.shared.eyebrow")}
            </h2>
          </header>
          <div className="tw-max-w-3xl">
            <p className="tw-m-0 tw-text-pretty tw-text-lg tw-font-normal tw-leading-7 tw-text-iron-100 sm:tw-text-xl sm:tw-leading-8">
              {t(locale, "about.memes.intro")}
            </p>
            <p className="tw-m-0 tw-mt-5 tw-text-pretty tw-text-base tw-leading-6 tw-text-iron-300 sm:tw-mt-6 sm:tw-text-lg sm:tw-leading-7">
              {t(locale, "about.memes.shared.lead")}
            </p>
            <p className="tw-m-0 tw-mt-5 tw-text-pretty tw-text-base tw-leading-6 tw-text-iron-300 sm:tw-mt-6 sm:tw-text-lg sm:tw-leading-7">
              {t(locale, "about.memes.shared.body")}
            </p>
          </div>
        </section>

        <section
          aria-labelledby="about-memes-collection-title"
          className={`tw-grid tw-gap-6 tw-border-x-0 tw-border-b tw-border-t-0 tw-border-solid tw-py-10 sm:tw-gap-8 sm:tw-py-16 lg:tw-grid-cols-[minmax(14rem,0.72fr)_minmax(0,1.28fr)] lg:tw-gap-16 lg:tw-py-20 ${ABOUT_SECTION_DIVIDER_CLASS_NAME}`}
        >
          <header className="lg:tw-sticky lg:tw-top-24 lg:tw-self-start">
            <p className="tw-m-0 tw-mb-3 tw-text-xs tw-font-semibold tw-uppercase tw-leading-5 tw-tracking-[0.16em] tw-text-iron-500">
              {t(locale, "about.memes.collection.eyebrow")}
            </p>
            <h2
              className={`${ABOUT_EDITORIAL_SECTION_HEADING_CLASS_NAME} tw-max-w-lg`}
              id="about-memes-collection-title"
            >
              {t(locale, "about.memes.collection.title")}
            </h2>
          </header>
          <div className="tw-max-w-3xl tw-space-y-5 sm:tw-space-y-6">
            <p className="tw-m-0 tw-text-pretty tw-text-base tw-leading-6 tw-text-iron-300 sm:tw-text-lg sm:tw-leading-7">
              {t(locale, "about.memes.collection.bodyOne")}
            </p>
            <p className="tw-m-0 tw-text-pretty tw-text-base tw-leading-6 tw-text-iron-300 sm:tw-text-lg sm:tw-leading-7">
              {t(locale, "about.memes.collection.bodyTwo")}
            </p>
            <p
              lang={getMessageLocale(locale, "about.memes.openMetaverse.body")}
              className="tw-m-0 tw-text-pretty tw-text-base tw-leading-6 tw-text-iron-300 sm:tw-text-lg sm:tw-leading-7"
            >
              {t(locale, "about.memes.openMetaverse.body")}
            </p>
          </div>
        </section>

        <section
          aria-labelledby="about-memes-resources-title"
          className="tw-grid tw-gap-6 tw-py-10 sm:tw-gap-8 sm:tw-py-16 lg:tw-grid-cols-[minmax(14rem,0.72fr)_minmax(0,1.28fr)] lg:tw-gap-16 lg:tw-py-20"
        >
          <header className="lg:tw-sticky lg:tw-top-24 lg:tw-self-start">
            <p className="tw-m-0 tw-mb-3 tw-text-xs tw-font-semibold tw-uppercase tw-leading-5 tw-tracking-[0.16em] tw-text-primary-300">
              {t(locale, "about.memes.resources.eyebrow")}
            </p>
            <h2
              className={ABOUT_EDITORIAL_SECTION_HEADING_CLASS_NAME}
              id="about-memes-resources-title"
            >
              {t(locale, "about.memes.resources.title")}
            </h2>
          </header>
          <ul className="tw-m-0 tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-white/10 tw-p-0">
            {resources.map((resource) => (
              <ResourceCard
                key={resource.href}
                resource={resource}
                locale={locale}
              />
            ))}
          </ul>
        </section>
      </div>
    </article>
  );
}
