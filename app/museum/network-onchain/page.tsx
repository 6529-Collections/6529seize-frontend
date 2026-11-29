import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import { recordCounts } from "@/lib/museum/onchain/collection";
import {
  ONCHAIN_MUSEUM_BASE_PATH,
  ONCHAIN_MUSEUM_TEXTS_HREF,
} from "@/lib/museum/onchain/fields";
import { getOnchainMuseum } from "@/lib/museum/onchain/runtime.server";
import { collectionOf } from "@/lib/museum/onchain/works";
import { FilterableGroups } from "./_components/FilterableGroups";
import { indexGroups } from "./_components/indexGroups";
import { onchainMuseumMetadata } from "./_components/metadata";
import {
  filterCopy,
  formatCount,
  PageHeading,
  SectionHeading,
  TEXT_LINK,
} from "./_components/OnchainParts";
import { Releases } from "./_components/OnchainReleases";
import { OnchainUnavailable } from "./_components/OnchainUnavailable";
import { SectionChips } from "./_components/SectionChips";
import { SectionsControl } from "./_components/SectionsControl";
import { Verification } from "./_components/Verification";
import { onchainMuseumView } from "./_components/view";

const locale = DEFAULT_LOCALE;

export const metadata: Metadata = onchainMuseumMetadata(
  t(locale, "museum.onchain.title"),
  t(locale, "museum.onchain.description")
);

/** Groups the section chips name: the works, the artists, then the rest. */
const CHIP_GROUPS = /^(?:work-collection|work-selected|entities:artist$)/u;

export default async function OnchainMuseumPage() {
  await connection();
  const state = await getOnchainMuseum();
  if (state.status !== "ready") {
    return <OnchainUnavailable retryHref={ONCHAIN_MUSEUM_BASE_PATH} />;
  }
  const { snapshot } = state;
  const view = onchainMuseumView(snapshot);
  const groups = indexGroups(view);
  const firstRecordGroup = groups.find((group) =>
    group.key.startsWith("records:")
  );
  const works = view.entityGroups.find((group) => group.key === "work");
  const held = (works?.records ?? []).filter(
    (record) => collectionOf(view, record) !== null
  ).length;
  const counts = recordCounts(view);
  const fixture = snapshot.source === "fixture";
  const allVerified = snapshot.counts.verified === counts.total;

  return (
    <>
      <PageHeading
        eyebrow={t(locale, "museum.onchain.eyebrow")}
        title={t(
          locale,
          fixture ? "museum.onchain.headingFixture" : "museum.onchain.heading"
        )}
        intro={
          <>
            <p className="tw-m-0">
              {t(locale, "museum.onchain.holdings", {
                held: formatCount(held),
                selected: formatCount((works?.records.length ?? 0) - held),
                texts: formatCount(counts.texts),
              })}
            </p>
            <p className="tw-m-0 tw-mt-2">
              {t(
                locale,
                fixture ? "museum.onchain.introFixture" : "museum.onchain.intro"
              )}
            </p>
            <p className="tw-m-0 tw-mt-2 tw-text-iron-200">
              {t(
                locale,
                allVerified
                  ? "museum.onchain.index.summaryAll"
                  : "museum.onchain.index.summarySome",
                {
                  total: formatCount(counts.total),
                  texts: formatCount(counts.texts),
                  verified: formatCount(snapshot.counts.verified),
                }
              )}{" "}
              <a href="#verification" className={TEXT_LINK}>
                {t(locale, "museum.onchain.summaryLink")}
              </a>
            </p>
          </>
        }
      />
      <SectionChips
        id="sections"
        links={[
          ...groups
            .filter((group) => CHIP_GROUPS.test(group.key))
            .map((group) => ({
              href: `#${group.anchor}`,
              label: group.heading,
            })),
          ...(firstRecordGroup === undefined
            ? []
            : [
                {
                  href: `#${firstRecordGroup.anchor}`,
                  label: t(locale, "museum.onchain.jump.records"),
                },
              ]),
          { href: "#texts", label: t(locale, "museum.onchain.jump.texts") },
          {
            href: "#verification",
            label: t(locale, "museum.onchain.jump.verification"),
          },
        ]}
      />

      <div>
        <section aria-labelledby="collection" className="tw-mb-8">
          <h2 id="collection" className="tw-sr-only">
            {t(locale, "museum.onchain.collection.heading")}
          </h2>
          <FilterableGroups
            groups={groups}
            copy={{
              ...filterCopy(),
              showFewer: t(locale, "museum.onchain.index.showFewer"),
            }}
          />
          <p className="tw-m-0 tw-max-w-3xl tw-text-sm tw-leading-6 tw-text-iron-400">
            {t(locale, "museum.onchain.relations.summary", {
              count: formatCount(view.relationCount),
            })}
          </p>
        </section>

        <section aria-labelledby="texts" className="tw-mb-12">
          <SectionHeading id="texts">
            {t(locale, "museum.onchain.texts.heading")}
          </SectionHeading>
          <p className="tw-m-0 tw-mt-3 tw-max-w-3xl tw-text-base tw-leading-7 tw-text-iron-300">
            {t(locale, "museum.onchain.texts.summary", {
              count: formatCount(counts.texts),
            })}{" "}
            {t(locale, "museum.onchain.index.textsAreRecords", {
              total: formatCount(counts.total),
              texts: formatCount(counts.texts),
              others: formatCount(counts.others),
            })}{" "}
            <Link href={ONCHAIN_MUSEUM_TEXTS_HREF} className={TEXT_LINK}>
              {t(locale, "museum.onchain.texts.open")}
            </Link>
          </p>
        </section>

        <Verification view={view} />
        <Releases view={view} />
        <SectionsControl
          href="#sections"
          label={t(locale, "museum.onchain.index.sectionsControl")}
          accessibleName={t(
            locale,
            "museum.onchain.index.sectionsControlLabel"
          )}
        />
      </div>
    </>
  );
}
