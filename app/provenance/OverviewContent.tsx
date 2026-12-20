"use client";

import Link from "next/link";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/provenance-site";
import ProvenanceNav from "./_components/ProvenanceNav";
import { ExternalLink, LINK_ROW as ROW, Section } from "./_components/Section";
import {
  BUTTON,
  H1,
  H3,
  LEAD,
  LINK,
  PAGE,
  PRIMARY,
  PROSE,
  SMALL,
} from "./_components/ui";

const USES = ["museum", "collection", "artist", "archive"] as const;
const HOW = ["hash", "versions", "releases", "standards", "check"] as const;

export default function OverviewContent({
  links,
  registryHref,
  toolkitUrl,
}: {
  readonly links: {
    readonly repository: string;
    readonly specification: string;
    readonly deployments: string;
    readonly security: string;
  };
  readonly registryHref: string;
  readonly toolkitUrl: string;
}) {
  const locale = useBrowserLocale();
  return (
    <main className={PAGE}>
      <ProvenanceNav current="overview" />
      <header className="tw-flex tw-flex-col tw-gap-4">
        <h1 className={H1}>{t(locale, "provenance.site.overview.heading")}</h1>
        <p className={LEAD}>{t(locale, "provenance.site.overview.lead")}</p>
        <p className={PROSE}>
          {t(locale, "provenance.site.overview.audience")}
        </p>
        <p className="tw-m-0 tw-flex tw-flex-wrap tw-gap-3">
          <Link href={registryHref} className={PRIMARY}>
            {t(locale, "provenance.site.overview.read")}
          </Link>
          <Link href="/provenance/deploy" className={BUTTON}>
            {t(locale, "provenance.site.overview.deploy")}
          </Link>
        </p>
      </header>

      <Section
        id="uses"
        heading={t(locale, "provenance.site.overview.uses.heading")}
      >
        <dl className="tw-m-0 tw-grid tw-gap-4 sm:tw-grid-cols-2">
          {USES.map((use) => (
            <div key={use} className="tw-flex tw-flex-col tw-gap-1">
              <dt className={H3}>
                {t(locale, `provenance.site.overview.uses.${use}.term`)}
              </dt>
              <dd className={`${SMALL} tw-m-0`}>
                {t(locale, `provenance.site.overview.uses.${use}.body`)}
              </dd>
            </div>
          ))}
        </dl>
      </Section>

      <Section
        id="how"
        heading={t(locale, "provenance.site.overview.how.heading")}
      >
        <dl className="tw-m-0 tw-flex tw-flex-col tw-gap-4">
          {HOW.map((item) => (
            <div key={item} className="tw-flex tw-flex-col tw-gap-1">
              <dt className={H3}>
                {t(locale, `provenance.site.overview.how.${item}.term`)}
              </dt>
              <dd className={`${PROSE} tw-m-0`}>
                {t(locale, `provenance.site.overview.how.${item}.body`)}
              </dd>
            </div>
          ))}
        </dl>
      </Section>

      <Section
        id="parts"
        heading={t(locale, "provenance.site.overview.parts.heading")}
      >
        <div className="tw-flex tw-flex-col tw-gap-2">
          <h3 className={H3}>
            {t(locale, "provenance.site.overview.parts.registry.term")}
          </h3>
          <p className={PROSE}>
            {t(locale, "provenance.site.overview.parts.registry.body")}
          </p>
          <p className={ROW}>
            <ExternalLink href={links.repository}>
              {t(locale, "provenance.site.overview.parts.registry.repo")}
            </ExternalLink>
            <ExternalLink href={links.specification}>
              {t(locale, "provenance.site.overview.parts.registry.spec")}
            </ExternalLink>
          </p>
        </div>
        <div className="tw-flex tw-flex-col tw-gap-2">
          <h3 className={H3}>
            {t(locale, "provenance.site.overview.parts.toolkit.term")}
          </h3>
          <p className={PROSE}>
            {t(locale, "provenance.site.overview.parts.toolkit.body")}
          </p>
          <p className={ROW}>
            <ExternalLink href={toolkitUrl}>
              {t(locale, "provenance.site.overview.parts.toolkit.repo")}
            </ExternalLink>
            <Link href="/provenance/terms" className={LINK}>
              {t(locale, "provenance.site.overview.parts.terms")}
            </Link>
          </p>
        </div>
      </Section>

      <Section
        id="museum"
        heading={t(locale, "provenance.site.overview.museum.heading")}
      >
        <p className={PROSE}>
          {t(locale, "provenance.site.overview.museum.body")}
        </p>
        <p className={ROW}>
          <Link href="/museum/network" className={LINK}>
            {t(locale, "provenance.site.overview.museum.visit")}
          </Link>
          <Link href={registryHref} className={LINK}>
            {t(locale, "provenance.site.overview.museum.registry")}
          </Link>
        </p>
      </Section>

      <Section
        id="status"
        heading={t(locale, "provenance.site.overview.status.heading")}
      >
        <p className={PROSE}>
          {t(locale, "provenance.site.overview.status.body")}
        </p>
        <p className={PROSE}>
          {t(locale, "provenance.site.overview.status.mainnet")}
        </p>
        <p className={ROW}>
          <ExternalLink href={links.deployments}>
            {t(locale, "provenance.site.overview.status.deployments")}
          </ExternalLink>
          <ExternalLink href={links.security}>
            {t(locale, "provenance.site.overview.status.security")}
          </ExternalLink>
        </p>
      </Section>
    </main>
  );
}
