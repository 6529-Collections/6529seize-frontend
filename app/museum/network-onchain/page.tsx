import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import { cidToText } from "@/lib/museum/onchain/cid";
import { recordCounts } from "@/lib/museum/onchain/collection";
import {
  familyOf,
  ONCHAIN_MUSEUM_TEXTS_HREF,
} from "@/lib/museum/onchain/fields";
import type { OnchainMuseumView } from "@/lib/museum/onchain/presentation";
import { recordsInRelease } from "@/lib/museum/onchain/releases";
import { getOnchainMuseum } from "@/lib/museum/onchain/runtime.server";
import { collectionOf } from "@/lib/museum/onchain/works";
import { FilterableGroups } from "./_components/FilterableGroups";
import { indexGroups } from "./_components/indexGroups";
import { onchainMuseumMetadata } from "./_components/metadata";
import {
  CopyValue,
  FactList,
  filterCopy,
  formatCount,
  formatUtcDateTime,
  PageHeading,
  SectionHeading,
  TEXT_LINK,
} from "./_components/OnchainParts";
import { OnchainUnavailable } from "./_components/OnchainUnavailable";
import { SectionChips, SectionsControl } from "./_components/SectionChips";
import { Verification } from "./_components/Verification";
import { onchainMuseumView } from "./_components/view";

const locale = DEFAULT_LOCALE;
const MUSEUM_REPOSITORY =
  "https://github.com/6529-Collections/6529networkmuseum";
const NO_COMMIT = /^0x0*$/u;

export const metadata: Metadata = onchainMuseumMetadata(
  t(locale, "museum.onchain.title"),
  t(locale, "museum.onchain.description")
);

function releaseContents(
  records: number,
  texts: number,
  indexFiles: number | null
): string {
  if (records === 0 && texts === 0 && indexFiles !== null) {
    return t(locale, "museum.onchain.releases.contentsIndex", {
      files: formatCount(indexFiles),
    });
  }
  if (texts === 0) {
    return t(locale, "museum.onchain.releases.contentsRecords", {
      records: formatCount(records),
    });
  }
  if (records === 0) {
    return t(locale, "museum.onchain.releases.contentsTexts", {
      texts: formatCount(texts),
    });
  }
  // The same words as the summary and the checks: texts are records too.
  return t(locale, "museum.onchain.index.recordsWithTexts", {
    total: formatCount(records + texts),
    texts: formatCount(texts),
  });
}

function Releases({ view }: Readonly<{ view: OnchainMuseumView }>) {
  const { releases } = view.snapshot.registry;
  return (
    <section aria-labelledby="releases" className="tw-mb-12">
      <SectionHeading id="releases">
        {t(locale, "museum.onchain.releases.heading")}
      </SectionHeading>
      <p className="tw-m-0 tw-mt-3 tw-max-w-3xl tw-text-base tw-leading-7 tw-text-iron-300">
        {t(locale, "museum.onchain.releases.intro")}
      </p>
      <ol className="tw-m-0 tw-mt-5 tw-grid tw-list-none tw-gap-4 tw-p-0 lg:tw-grid-cols-2">
        {releases.map((release) => {
          const records = recordsInRelease(view.snapshot.records, release);
          const texts = records.filter(
            (record) => familyOf(record) === "PRV_DOCUMENT"
          ).length;
          const earlier = releases.find(
            (other) =>
              release.manifestCid !== "0x" &&
              other.releaseId < release.releaseId &&
              other.manifestCid.toLowerCase() ===
                release.manifestCid.toLowerCase()
          );
          const commit = release.sourceCommit.slice(2);
          return (
            <li
              key={release.releaseId}
              className="tw-min-w-0 tw-rounded-2xl tw-border tw-border-solid tw-border-white/10 tw-p-5"
            >
              <h3 className="tw-m-0 tw-text-lg tw-font-semibold tw-text-iron-50">
                {t(locale, "museum.onchain.releases.item", {
                  id: release.releaseId,
                })}
              </h3>
              <p className="tw-m-0 tw-mt-1 tw-text-base tw-text-iron-200">
                {releaseContents(
                  records.length - texts,
                  texts,
                  view.snapshot.media.index.releaseId === release.releaseId
                    ? view.snapshot.media.index.fileCount
                    : null
                )}
                {view.snapshot.source === "fixture" ? null : (
                  <>
                    {" · "}
                    {release.isSealed
                      ? t(locale, "museum.onchain.releases.sealed", {
                          date: formatUtcDateTime(release.sealedAt),
                        })
                      : t(locale, "museum.onchain.releases.open")}
                  </>
                )}
              </p>
              {earlier === undefined ? null : (
                <p className="tw-m-0 tw-mt-2 tw-text-sm tw-leading-6 tw-text-iron-300">
                  {t(locale, "museum.onchain.releases.sameManifest", {
                    id: earlier.releaseId,
                  })}
                </p>
              )}
              <div className="tw-mt-4">
                <FactList
                  facts={[
                    ...(release.manifestCid === "0x"
                      ? []
                      : [
                          {
                            label: t(
                              locale,
                              "museum.onchain.releases.manifest"
                            ),
                            value: (
                              <>
                                <CopyValue
                                  value={cidToText(release.manifestCid)}
                                  field={t(
                                    locale,
                                    "museum.onchain.releases.manifest"
                                  )}
                                  href={`https://media.6529.io/ipfs/${cidToText(release.manifestCid)}`}
                                />
                                <span className="tw-mt-1 tw-block tw-text-iron-400">
                                  {t(
                                    locale,
                                    "museum.onchain.releases.manifestHelp"
                                  )}
                                </span>
                              </>
                            ),
                          },
                        ]),
                    ...(release.rootCid === "0x"
                      ? []
                      : [
                          {
                            label: t(locale, "museum.onchain.releases.rootCid"),
                            value: (
                              <>
                                <CopyValue
                                  value={cidToText(release.rootCid)}
                                  field={t(
                                    locale,
                                    "museum.onchain.releases.rootCid"
                                  )}
                                  href={`https://media.6529.io/ipfs/${cidToText(release.rootCid)}`}
                                />
                                <span className="tw-mt-1 tw-block tw-text-iron-400">
                                  {t(
                                    locale,
                                    "museum.onchain.releases.rootCidHelp"
                                  )}
                                </span>
                              </>
                            ),
                          },
                        ]),
                    ...(NO_COMMIT.test(release.sourceCommit)
                      ? []
                      : [
                          {
                            label: t(
                              locale,
                              "museum.onchain.releases.sourceCommit"
                            ),
                            value: (
                              <>
                                <a
                                  href={`${MUSEUM_REPOSITORY}/commit/${commit}`}
                                  rel="noreferrer"
                                  className={TEXT_LINK}
                                >
                                  <code className="tw-font-mono tw-text-[0.8125rem]">
                                    {commit.slice(0, 12)}
                                  </code>
                                </a>
                                <span className="tw-mt-1 tw-block tw-text-iron-400">
                                  {t(
                                    locale,
                                    "museum.onchain.releases.sourceCommitHelp"
                                  )}
                                </span>
                              </>
                            ),
                          },
                        ]),
                  ]}
                />
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** Groups the section chips name: the works, the artists, then the rest. */
const CHIP_GROUPS = /^(?:work-collection|work-selected|entities:artist$)/u;

export default async function OnchainMuseumPage() {
  await connection();
  const state = await getOnchainMuseum();
  if (state.status !== "ready") return <OnchainUnavailable />;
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
        />
      </div>
    </>
  );
}
