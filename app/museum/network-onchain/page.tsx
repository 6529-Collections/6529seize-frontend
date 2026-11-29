import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import type { OnchainMuseumRecord } from "@/lib/museum/onchain/museum";
import {
  bodyText,
  identifiersOf,
  ONCHAIN_MUSEUM_TEXTS_HREF,
} from "@/lib/museum/onchain/fields";
import type { OnchainMuseumView } from "@/lib/museum/onchain/presentation";
import { getOnchainMuseum } from "@/lib/museum/onchain/runtime.server";
import {
  collectionOf,
  isGenerative,
  memberships,
  workImage,
} from "@/lib/museum/onchain/works";
import {
  FilterableGroups,
  type FilterableGroup,
} from "./_components/FilterableGroups";
import { onchainMuseumMetadata } from "./_components/metadata";
import {
  filterableItem,
  filterCopy,
  formatCount,
  JumpNav,
  PageHeading,
  SectionHeading,
  TEXT_LINK,
} from "./_components/OnchainParts";
import { Releases } from "./_components/OnchainReleases";
import { OnchainUnavailable } from "./_components/OnchainUnavailable";
import { Verification } from "./_components/Verification";
import { onchainMuseumView } from "./_components/view";
import { workArtists } from "./_components/WorkFigure";

const locale = DEFAULT_LOCALE;

export const metadata: Metadata = onchainMuseumMetadata(
  t(locale, "museum.onchain.title"),
  t(locale, "museum.onchain.description")
);

/** Entity groups whose lists stay closed until asked for or filtered. */
const COLLAPSED_GROUPS = new Set(["agent", "digital_object"]);

/** Works: in the collection, then selected; images first in each. */
function workGroups(
  view: OnchainMuseumView,
  records: readonly OnchainMuseumRecord[]
): FilterableGroup[] {
  const held = records.filter((record) => collectionOf(view, record) !== null);
  const selected = records.filter(
    (record) => collectionOf(view, record) === null
  );
  // Works in the collection, by the accession that brought them in.
  const byAccession = new Map<string, OnchainMuseumRecord[]>();
  for (const record of held) {
    const accession = memberships(view, record, "accession")[0];
    const key = accession === undefined ? "" : view.labelOf(accession);
    byAccession.set(key, [...(byAccession.get(key) ?? []), record]);
  }
  const toGroup = (
    key: string,
    heading: string,
    members: readonly OnchainMuseumRecord[],
    kicker?: string
  ): FilterableGroup => {
    const generative = members.some(
      (record) => workImage(view, record) === null && isGenerative(record)
    );
    return {
      key,
      anchor: `entities-${key}`,
      heading,
      kicker,
      layout: "cards",
      noImageNote: t(
        locale,
        generative
          ? "museum.onchain.image.generativeList"
          : "museum.onchain.image.noneList"
      ),
      items: members.map((record) =>
        filterableItem(view, record, workCaption(view, record))
      ),
    };
  };
  const collectionKicker = t(locale, "museum.onchain.works.collection");
  return [
    ...[...byAccession.entries()].map(([accession, members], index) =>
      toGroup(
        index === 0 ? "work-collection" : `work-collection-${index + 1}`,
        accession === "" ? collectionKicker : accession,
        members,
        collectionKicker
      )
    ),
    ...(selected.length === 0
      ? []
      : [
          toGroup(
            "work-selected",
            t(locale, "museum.onchain.works.selected"),
            selected
          ),
        ]),
  ];
}

/** A card's second line: the artists and, when recorded, the year. */
function workCaption(
  view: OnchainMuseumView,
  record: OnchainMuseumRecord
): string | undefined {
  const parts = [workArtists(view, record), bodyText(record, "date")].filter(
    (part): part is string => part !== undefined && part !== null
  );
  return parts.length === 0 ? undefined : parts.join(", ");
}

function indexGroups(view: OnchainMuseumView): FilterableGroup[] {
  const recordsKicker = t(locale, "museum.onchain.records.heading");
  return [
    ...view.entityGroups.flatMap((group) =>
      group.key === "work"
        ? workGroups(view, group.records)
        : [
            {
              key: `entities:${group.key}`,
              anchor: group.anchor,
              heading: group.heading,
              collapsed: COLLAPSED_GROUPS.has(group.key),
              items: group.records.map((record) =>
                filterableItem(
                  view,
                  record,
                  group.key === "object"
                    ? identifiersOf(record, "accession_number")[0]
                    : undefined
                )
              ),
            },
          ]
    ),
    ...view.recordGroups.map((group) => ({
      key: `records:${group.key}`,
      anchor: group.anchor,
      heading: group.heading,
      kicker: recordsKicker,
      items: group.records.map((record) => filterableItem(view, record)),
    })),
  ];
}

export default async function OnchainMuseumPage() {
  await connection();
  const state = await getOnchainMuseum();
  if (state.status !== "ready") return <OnchainUnavailable />;
  const { snapshot } = state;
  const view = onchainMuseumView(snapshot);
  const groups = indexGroups(view);
  const leadGroups = [
    ...groups.filter((group) => group.key === "work-collection"),
    ...groups.filter(
      (group) => group.kicker === undefined && group.key !== "work-collection"
    ),
  ].slice(0, 4);
  const firstRecordGroup = groups.find((group) => group.kicker !== undefined);
  const works = view.entityGroups.find((group) => group.key === "work");
  const held = (works?.records ?? []).filter(
    (record) => collectionOf(view, record) !== null
  ).length;
  const fixture = snapshot.source === "fixture";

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
                texts: formatCount(view.texts.length),
              })}
            </p>
            <p className="tw-m-0 tw-mt-2">
              {t(
                locale,
                fixture ? "museum.onchain.introFixture" : "museum.onchain.intro"
              )}
            </p>
            <p className="tw-m-0 tw-mt-2 tw-text-iron-200">
              {t(locale, "museum.onchain.summaryLine", {
                verified: formatCount(snapshot.counts.verified),
                total: formatCount(snapshot.records.length),
              })}{" "}
              <a href="#verification" className={TEXT_LINK}>
                {t(locale, "museum.onchain.summaryLink")}
              </a>
            </p>
          </>
        }
      />
      <JumpNav
        id="sections"
        links={[
          ...leadGroups.map((group) => ({
            href: `#${group.anchor}`,
            label: group.heading,
          })),
          {
            href: `#${firstRecordGroup?.anchor ?? "verification"}`,
            label: t(locale, "museum.onchain.jump.records"),
          },
          { href: "#texts", label: t(locale, "museum.onchain.jump.texts") },
          {
            href: "#verification",
            label: t(locale, "museum.onchain.jump.verification"),
          },
        ]}
      />

      <section aria-labelledby="collection" className="tw-mb-8">
        <h2 id="collection" className="tw-sr-only">
          {t(locale, "museum.onchain.collection.heading")}
        </h2>
        <FilterableGroups
          groups={groups}
          copy={filterCopy()}
          backLink={{
            href: "#sections",
            label: t(locale, "museum.onchain.jump.back"),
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
        <p className="tw-m-0 tw-mt-3 tw-text-base tw-leading-7 tw-text-iron-300">
          {t(locale, "museum.onchain.texts.summary", {
            count: formatCount(view.texts.length),
          })}{" "}
          <Link href={ONCHAIN_MUSEUM_TEXTS_HREF} className={TEXT_LINK}>
            {t(locale, "museum.onchain.texts.open")}
          </Link>
        </p>
      </section>

      <Verification view={view} />
      <Releases view={view} />
    </>
  );
}
