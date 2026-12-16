import type { Metadata } from "next";
import Link from "next/link";
import { getAppMetadata } from "@/components/providers/metadata";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t, type MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/provenance-site";
import { ONCHAIN_MUSEUM_SOURCE } from "@/lib/museum/onchain/constants";
import { RELEASE_LINKS, TOOLKIT_URL } from "@/lib/provenance-deploy/build";
import { explorerQuery } from "@/lib/provenance-site/explorerParams";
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

const locale = DEFAULT_LOCALE;
const tr = (key: MessageKey, params?: Record<string, string | number>) =>
  t(locale, key, params);

export const metadata: Metadata = getAppMetadata({
  title: tr("provenance.site.overview.title"),
  description: tr("provenance.site.overview.description"),
});

const USES = ["museum", "collection", "artist", "archive"] as const;
/** The explorer, opened on the registry the Museum's pages read. */
const MUSEUM_REGISTRY_HREF = `/provenance/explore${explorerQuery(
  ONCHAIN_MUSEUM_SOURCE
)}`;
const HOW = ["hash", "versions", "releases", "standards", "check"] as const;

export default function ProvenanceOverviewPage() {
  return (
    <main className={PAGE}>
      <ProvenanceNav current="overview" />
      <header className="tw-flex tw-flex-col tw-gap-4">
        <h1 className={H1}>{tr("provenance.site.overview.heading")}</h1>
        <p className={LEAD}>{tr("provenance.site.overview.lead")}</p>
        <p className={PROSE}>{tr("provenance.site.overview.audience")}</p>
        <p className="tw-m-0 tw-flex tw-flex-wrap tw-gap-3">
          <Link href={MUSEUM_REGISTRY_HREF} className={PRIMARY}>
            {tr("provenance.site.overview.read")}
          </Link>
          <Link href="/provenance/deploy" className={BUTTON}>
            {tr("provenance.site.overview.deploy")}
          </Link>
        </p>
      </header>

      <Section id="uses" heading={tr("provenance.site.overview.uses.heading")}>
        <dl className="tw-m-0 tw-grid tw-gap-4 sm:tw-grid-cols-2">
          {USES.map((use) => (
            <div key={use} className="tw-flex tw-flex-col tw-gap-1">
              <dt className={H3}>
                {tr(`provenance.site.overview.uses.${use}.term`)}
              </dt>
              <dd className={`${SMALL} tw-m-0`}>
                {tr(`provenance.site.overview.uses.${use}.body`)}
              </dd>
            </div>
          ))}
        </dl>
      </Section>

      <Section id="how" heading={tr("provenance.site.overview.how.heading")}>
        <dl className="tw-m-0 tw-flex tw-flex-col tw-gap-4">
          {HOW.map((item) => (
            <div key={item} className="tw-flex tw-flex-col tw-gap-1">
              <dt className={H3}>
                {tr(`provenance.site.overview.how.${item}.term`)}
              </dt>
              <dd className={`${PROSE} tw-m-0`}>
                {tr(`provenance.site.overview.how.${item}.body`)}
              </dd>
            </div>
          ))}
        </dl>
      </Section>

      <Section
        id="parts"
        heading={tr("provenance.site.overview.parts.heading")}
      >
        <div className="tw-flex tw-flex-col tw-gap-2">
          <h3 className={H3}>
            {tr("provenance.site.overview.parts.registry.term")}
          </h3>
          <p className={PROSE}>
            {tr("provenance.site.overview.parts.registry.body")}
          </p>
          <p className={ROW}>
            <ExternalLink href={RELEASE_LINKS.repository}>
              {tr("provenance.site.overview.parts.registry.repo")}
            </ExternalLink>
            <ExternalLink href={RELEASE_LINKS.specification}>
              {tr("provenance.site.overview.parts.registry.spec")}
            </ExternalLink>
          </p>
        </div>
        <div className="tw-flex tw-flex-col tw-gap-2">
          <h3 className={H3}>
            {tr("provenance.site.overview.parts.toolkit.term")}
          </h3>
          <p className={PROSE}>
            {tr("provenance.site.overview.parts.toolkit.body")}
          </p>
          <p className={ROW}>
            <ExternalLink href={TOOLKIT_URL}>
              {tr("provenance.site.overview.parts.toolkit.repo")}
            </ExternalLink>
            <Link href="/provenance/terms" className={LINK}>
              {tr("provenance.site.overview.parts.terms")}
            </Link>
          </p>
        </div>
      </Section>

      <Section
        id="museum"
        heading={tr("provenance.site.overview.museum.heading")}
      >
        <p className={PROSE}>{tr("provenance.site.overview.museum.body")}</p>
        <p className={ROW}>
          <Link href="/museum/network" className={LINK}>
            {tr("provenance.site.overview.museum.visit")}
          </Link>
          <Link href={MUSEUM_REGISTRY_HREF} className={LINK}>
            {tr("provenance.site.overview.museum.registry")}
          </Link>
        </p>
      </Section>

      <Section
        id="status"
        heading={tr("provenance.site.overview.status.heading")}
      >
        <p className={PROSE}>
          {tr("provenance.site.overview.status.body")}
        </p>
        <p className={PROSE}>{tr("provenance.site.overview.status.mainnet")}</p>
        <p className={ROW}>
          <ExternalLink href={RELEASE_LINKS.deployments}>
            {tr("provenance.site.overview.status.deployments")}
          </ExternalLink>
          <ExternalLink href={RELEASE_LINKS.security}>
            {tr("provenance.site.overview.status.security")}
          </ExternalLink>
        </p>
      </Section>
    </main>
  );
}
