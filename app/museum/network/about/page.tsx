import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Breadcrumbs } from "@/components/museum/catalogue/Breadcrumbs";
import {
  ethereumAddressUrl,
  sepoliaAddressUrl,
  shortenValue,
} from "@/components/museum/catalogue/explorer";
import { museumMetadata } from "@/components/museum/catalogue/metadata";
import { LIST_LINK, TEXT_LINK } from "@/components/museum/catalogue/styles";
import { compareLocalized, formatInteger } from "@/i18n/format";
import { getWavePathRoute } from "@/helpers/navigation.helpers";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t, type MessageKey } from "@/i18n/messages";
import { museumRoutes } from "@/lib/museum/catalogue/routes";
import { getCatalogue } from "@/lib/museum/catalogue/runtime.server";
import type { Catalogue } from "@/lib/museum/catalogue/types";
import {
  LinkList,
  ReadingHeader,
  ReadingPage,
  ReadingSection,
  RichMessage,
} from "../_reading/ReadingParts";
import { aboutFigures } from "./aboutFigures";
import { aboutTextGroups, type AboutTextGroup } from "./aboutTexts";

const locale = DEFAULT_LOCALE;

/** The 6529 Network Museum wave on 6529.io, where corrections are raised. */
const MUSEUM_WAVE_ID = "5f207393-5418-4a75-8738-e40edb44a94d";
const CORRECTIONS_URL = getWavePathRoute(MUSEUM_WAVE_ID);
const PATHS_ANCHOR = "how-works-come-in";

export const metadata: Metadata = museumMetadata({
  title: t(locale, "museum.catalogue.about.title"),
  description: t(locale, "museum.catalogue.about.description"),
  path: museumRoutes.about,
});

const PATHS: readonly { term: MessageKey; body: MessageKey }[] = [
  {
    term: "museum.catalogue.about.paths.gift.term",
    body: "museum.catalogue.about.paths.gift.body",
  },
  {
    term: "museum.catalogue.about.paths.communityPurchase.term",
    body: "museum.catalogue.about.paths.communityPurchase.body",
  },
  {
    term: "museum.catalogue.about.paths.memeCardFunding.term",
    body: "museum.catalogue.about.paths.memeCardFunding.body",
  },
  {
    term: "museum.catalogue.about.paths.openCall.term",
    body: "museum.catalogue.about.paths.openCall.body",
  },
];

const PROSE = "tw-m-0 tw-text-base tw-leading-7 tw-text-iron-300";
const LINK_ROW =
  "tw-m-0 tw-mt-4 tw-flex tw-flex-wrap tw-gap-x-6 tw-gap-y-2 tw-text-base tw-leading-7";

/** Works, artists and decisions as figures, each only when there are some. */
function Figures({ catalogue }: Readonly<{ catalogue: Catalogue }>) {
  const figures = aboutFigures(catalogue);
  if (figures.length === 0) return null;
  return (
    <dl
      aria-label={t(locale, "museum.catalogue.about.counts")}
      className="tw-m-0 tw-mt-8 tw-grid tw-grid-cols-2 tw-gap-x-6 tw-gap-y-5 sm:tw-flex sm:tw-flex-wrap sm:tw-gap-x-10"
    >
      {figures.map((figure) => (
        <div key={figure.label} className="tw-flex tw-flex-col-reverse">
          <dt className="tw-text-sm tw-leading-6 tw-text-iron-400">
            {t(locale, figure.label)}
          </dt>
          <dd className="tw-m-0 tw-text-3xl tw-font-semibold tw-tabular-nums tw-text-iron-50">
            {formatInteger(locale, figure.value)}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** The texts on how the Museum works, by group; absent when there are none. */
function AboutTexts({
  groups,
}: Readonly<{ groups: readonly AboutTextGroup[] }>) {
  if (groups.length === 0) return null;
  return (
    <ReadingSection
      id="how-the-museum-works"
      heading={t(locale, "museum.catalogue.about.texts.heading")}
    >
      <div className="tw-space-y-8">
        {groups.map((group) => (
          <div key={group.documentClass}>
            <h3 className="tw-m-0 tw-mb-3 tw-text-xl tw-font-semibold tw-text-iron-50">
              {t(locale, group.heading)}
            </h3>
            <LinkList links={group.links} linkClassName={LIST_LINK} />
          </div>
        ))}
      </div>
    </ReadingSection>
  );
}

export default async function MuseumAboutPage() {
  await connection();
  const state = await getCatalogue();
  const catalogue = state.status === "ready" ? state.catalogue : null;
  const policies =
    catalogue === null
      ? []
      : [...catalogue.policies].sort((left, right) =>
          compareLocalized(locale, left.title, right.title)
        );
  const textGroups = aboutTextGroups(catalogue?.aboutTexts ?? []);
  const registry = catalogue?.source.registryAddress ?? null;
  const custody = catalogue?.source.custodyAccount ?? null;
  const title = t(locale, "museum.catalogue.about.title");

  return (
    <ReadingPage>
      <Breadcrumbs
        items={[
          {
            label: t(locale, "museum.catalogue.shell.name"),
            href: museumRoutes.home,
          },
          { label: title, href: museumRoutes.about },
        ]}
      />
      <ReadingHeader title={title}>
        <p className="tw-m-0 tw-mt-5 tw-text-lg tw-leading-8 tw-text-iron-100 sm:tw-text-xl sm:tw-leading-9">
          {t(locale, "museum.catalogue.about.intro")}
        </p>
        <p className={`${PROSE} tw-mt-4`}>
          {custody === null ? (
            t(locale, "museum.catalogue.about.custody")
          ) : (
            <RichMessage
              messageKey="museum.catalogue.about.custodyAccount"
              params={{
                address: (
                  <a
                    href={ethereumAddressUrl(custody)}
                    rel="noreferrer"
                    title={custody}
                    className={TEXT_LINK}
                  >
                    <span aria-hidden="true">{shortenValue(custody)}</span>
                    <span className="tw-sr-only">{custody}</span>
                  </a>
                ),
              }}
            />
          )}
        </p>
        {catalogue === null ? null : <Figures catalogue={catalogue} />}
      </ReadingHeader>

      <ReadingSection
        id="paths"
        heading={t(locale, "museum.catalogue.about.paths.heading")}
      >
        <p className={PROSE}>
          {t(locale, "museum.catalogue.about.paths.intro")}
        </p>
        <dl className="tw-m-0 tw-mt-5 tw-space-y-4">
          {PATHS.map((path) => (
            <div key={path.term}>
              <dt className="tw-text-base tw-font-semibold tw-leading-7 tw-text-iron-50">
                {t(locale, path.term)}
              </dt>
              <dd className={`${PROSE} tw-m-0`}>{t(locale, path.body)}</dd>
            </div>
          ))}
        </dl>
        <p className={LINK_ROW}>
          <Link
            href={`${museumRoutes.home}#${PATHS_ANCHOR}`}
            prefetch={false}
            className={TEXT_LINK}
          >
            {t(locale, "museum.catalogue.about.paths.link")}
          </Link>
          <Link
            href={museumRoutes.acquisitions}
            prefetch={false}
            className={TEXT_LINK}
          >
            {t(locale, "museum.catalogue.about.paths.acquisitions")}
          </Link>
        </p>
      </ReadingSection>

      <ReadingSection
        id="records"
        heading={t(locale, "museum.catalogue.about.record.heading")}
      >
        <p className={PROSE}>
          {t(locale, "museum.catalogue.about.record.body")}
        </p>
        <p className={`${PROSE} tw-mt-4`}>
          {t(locale, "museum.catalogue.about.record.network")}
        </p>
        {registry === null ? null : (
          <p className={LINK_ROW}>
            <a
              href={sepoliaAddressUrl(registry)}
              rel="noreferrer"
              className={TEXT_LINK}
            >
              {t(locale, "museum.catalogue.about.record.registryLink")}
            </a>
          </p>
        )}
        <p className={`${PROSE} tw-mt-4`}>
          {t(locale, "museum.catalogue.about.record.open")}
        </p>
        <p className={LINK_ROW}>
          <Link href="/provenance" prefetch={false} className={TEXT_LINK}>
            {t(locale, "museum.catalogue.about.record.protocolLink")}
          </Link>
          <Link
            href="/provenance/deploy"
            prefetch={false}
            className={TEXT_LINK}
          >
            {t(locale, "museum.catalogue.about.record.deployLink")}
          </Link>
          <Link
            href="/provenance/deploy#front-door"
            prefetch={false}
            className={TEXT_LINK}
          >
            {t(locale, "museum.catalogue.about.record.frontDoorLink")}
          </Link>
        </p>
      </ReadingSection>

      <ReadingSection
        id="decisions"
        heading={t(locale, "museum.catalogue.about.decisions.heading")}
      >
        <p className={PROSE}>
          {t(locale, "museum.catalogue.about.decisions.body")}
        </p>
        <p className={LINK_ROW}>
          <Link
            href={museumRoutes.decisions}
            prefetch={false}
            className={TEXT_LINK}
          >
            {t(locale, "museum.catalogue.about.decisions.link")}
          </Link>
        </p>
        {policies.length === 0 ? null : (
          <div className="tw-mt-8">
            <h3 className="tw-m-0 tw-mb-3 tw-text-xl tw-font-semibold tw-text-iron-50">
              {t(locale, "museum.catalogue.about.policies.heading")}
            </h3>
            <LinkList
              links={policies.map((policy) => ({
                label: policy.title,
                href: policy.href,
              }))}
              linkClassName={LIST_LINK}
            />
          </div>
        )}
      </ReadingSection>

      <AboutTexts groups={textGroups} />

      <ReadingSection
        id="corrections"
        heading={t(locale, "museum.catalogue.about.corrections.heading")}
      >
        <p className={PROSE}>
          {t(locale, "museum.catalogue.about.corrections.body")}
        </p>
        <p className={LINK_ROW}>
          <Link href={CORRECTIONS_URL} className={TEXT_LINK}>
            {t(locale, "museum.catalogue.about.corrections.link")}
          </Link>
        </p>
      </ReadingSection>
    </ReadingPage>
  );
}
