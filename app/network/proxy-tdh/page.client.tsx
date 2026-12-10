"use client";

import { AboutContentsDropdown } from "@/components/about/AboutContentsDropdown";
import {
  NETWORK_REFERENCE_BLACK_PAGE_CLASSES,
  NETWORK_REFERENCE_DROPDOWN_ROW_CLASSES,
  NETWORK_REFERENCE_SECTION_HEADING_CLASSES,
} from "@/components/network/networkPageLayoutClasses";
import { useSetTitle } from "@/contexts/TitleContext";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import type { SupportedLocale } from "@/i18n/locales";
import { t, type MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/proxy-tdh";

const SECTIONS = [
  ["whatHeading", "whatBody"],
  ["coversHeading", "coversBody"],
  ["startsHeading", "startsBody"],
  ["endsHeading", "endsBody"],
  ["seeHeading", "seeBody"],
] as const;

const key = (name: string): MessageKey =>
  `proxyTdh.network.${name}` as MessageKey;

/** /network/proxy-tdh: what proxy TDH is, the picture first. */
export default function ProxyTdhNetworkPage() {
  const locale = useBrowserLocale();
  useSetTitle(t(locale, "proxyTdh.network.pageTitle"));

  return (
    <main className={NETWORK_REFERENCE_BLACK_PAGE_CLASSES}>
      <div className="tw-w-full">
        <AboutContentsDropdown
          className={NETWORK_REFERENCE_DROPDOWN_ROW_CLASSES}
          currentHref="/network/proxy-tdh"
          desktopFlush
          withDivider
        />
        <article
          aria-labelledby="proxy-tdh-network-heading"
          className="tw-max-w-3xl tw-pb-12 tw-pt-4 max-sm:tw-px-1 sm:tw-pt-8"
        >
          <h1
            id="proxy-tdh-network-heading"
            className={NETWORK_REFERENCE_SECTION_HEADING_CLASSES}
          >
            {t(locale, "proxyTdh.network.heading")}
          </h1>
          <ProxyTdhDiagram locale={locale} />
          <p className="tw-m-0 tw-mt-6 tw-text-base tw-leading-7 tw-text-iron-200">
            {t(locale, "proxyTdh.tab.intro")}
          </p>
          {SECTIONS.map(([heading, body]) => (
            <section key={heading} className="tw-mt-8">
              <h2 className="tw-m-0 tw-text-base tw-font-semibold tw-text-iron-100">
                {t(locale, key(heading))}
              </h2>
              <p className="tw-m-0 tw-mt-2 tw-text-base tw-leading-7 tw-text-iron-300">
                {t(locale, key(body))}
              </p>
            </section>
          ))}
        </article>
      </div>
    </main>
  );
}

/**
 * The picture: your TDH goes, as proxy TDH with an amount and an end date,
 * to another identity that votes with it for you; either side can end it.
 */
function ProxyTdhDiagram({ locale }: { readonly locale: SupportedLocale }) {
  const say = (name: string) => t(locale, key(`diagram.${name}`));
  return (
    <figure className="tw-m-0 tw-mt-6" data-testid="proxy-tdh-diagram">
      <svg
        viewBox="0 0 640 230"
        role="img"
        aria-labelledby="proxy-tdh-diagram-title"
        className="tw-h-auto tw-w-full tw-max-w-2xl"
      >
        <title id="proxy-tdh-diagram-title">{say("alt")}</title>
        <rect
          x="8"
          y="40"
          width="200"
          height="96"
          rx="14"
          className="tw-fill-iron-900 tw-stroke-iron-700"
        />
        <text
          x="108"
          y="80"
          textAnchor="middle"
          className="tw-fill-iron-100 tw-text-[17px] tw-font-semibold"
        >
          {say("you")}
        </text>
        <text
          x="108"
          y="106"
          textAnchor="middle"
          className="tw-fill-iron-400 tw-text-[14px]"
        >
          {say("yourTdh")}
        </text>
        <rect
          x="432"
          y="40"
          width="200"
          height="96"
          rx="14"
          className="tw-fill-iron-900 tw-stroke-primary-500"
        />
        <text
          x="532"
          y="80"
          textAnchor="middle"
          className="tw-fill-iron-100 tw-text-[17px] tw-font-semibold"
        >
          {say("other")}
        </text>
        <text
          x="532"
          y="106"
          textAnchor="middle"
          className="tw-fill-iron-400 tw-text-[14px]"
        >
          {say("votesForYou")}
        </text>
        <line
          x1="216"
          y1="88"
          x2="414"
          y2="88"
          strokeWidth="3"
          className="tw-stroke-primary-400"
        />
        <polygon
          points="414,80 428,88 414,96"
          className="tw-fill-primary-400"
        />
        <text
          x="320"
          y="72"
          textAnchor="middle"
          className="tw-fill-primary-300 tw-text-[15px] tw-font-semibold"
        >
          {say("amount")}
        </text>
        <text
          x="320"
          y="114"
          textAnchor="middle"
          className="tw-fill-iron-300 tw-text-[14px]"
        >
          {say("until")}
        </text>
        <text
          x="320"
          y="190"
          textAnchor="middle"
          className="tw-fill-iron-300 tw-text-[15px]"
        >
          {say("eitherEnds")}
        </text>
      </svg>
    </figure>
  );
}
