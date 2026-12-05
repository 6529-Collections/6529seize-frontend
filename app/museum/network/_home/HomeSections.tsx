import Link from "next/link";
import type { ReactNode } from "react";
import { ArtworkViewer } from "@/components/museum/catalogue/ArtworkViewer";
import { StatusLabel } from "@/components/museum/catalogue/StatusLabel";
import { compareLocalized, formatInteger, formatList } from "@/i18n/format";
import { t, tRich, type MessageKey } from "@/i18n/messages";
import { museumRoutes } from "@/lib/museum/catalogue/routes";
import type {
  AcquisitionPath,
  Catalogue,
  CatalogueAcquisition,
  CatalogueArtist,
  CatalogueDecision,
  CatalogueLink,
  CataloguePublicHolding,
  CatalogueWork,
  Funding,
} from "@/lib/museum/catalogue/types";
import { HomeMechanism, type MechanismPath } from "./HomeMechanism";
import {
  artistNames,
  captionText,
  countText,
  formatEther,
  formatRecordDate,
  INDEX_LINK,
  LinkList,
  locale,
  NAME_LINK,
  RecordLink,
  SECTION_HEADING,
  SMALL_CAPS,
  TEXT_LINK,
} from "./homeFormat";
import {
  aggregateInstitutions,
  collectionArtists,
  decisionsByHref,
  groupByPath,
  homeCounts,
  isSelectionOnly,
  latestDecisions,
  moreWorksHref,
  orderArtists,
  pathThumbnails,
  votedAcquisitionCount,
  workStage,
  type HomeCountKey,
} from "./homeModel";
import { decisionName } from "@/components/museum/catalogue/decisionName";
import { captionDate } from "@/components/museum/catalogue/captionDate";

/** Names on the home page before "All artists". */
const ARTIST_LIST_CAP = 36;
/** Thumbnails at the end of each route. */
const THUMBNAIL_CAP = 8;
const DECISION_LIMIT = 5;

const compare = (left: string, right: string) =>
  compareLocalized(locale, left, right);

function SectionHeader({
  id,
  title,
  index,
  children,
}: {
  readonly id: string;
  readonly title: string;
  readonly index?: { readonly href: string; readonly label: string };
  readonly children?: ReactNode;
}) {
  return (
    <div className="tw-mb-8 tw-flex tw-flex-wrap tw-items-end tw-justify-between tw-gap-x-8 tw-gap-y-2 tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-iron-800 tw-pt-8">
      <div className="tw-max-w-3xl">
        <h2 id={id} className={SECTION_HEADING}>
          {title}
        </h2>
        {children}
      </div>
      {index === undefined ? null : (
        <Link href={index.href} className={INDEX_LINK}>
          {index.label}
          <span aria-hidden="true">→</span>
        </Link>
      )}
    </div>
  );
}

export function HomeHero({ work }: { readonly work: CatalogueWork | null }) {
  const image = work?.image ?? null;
  const date = work === null ? null : captionDate(work);
  return (
    <section aria-labelledby="museum-home-title">
      <h1
        id="museum-home-title"
        className="tw-m-0 tw-text-4xl tw-font-semibold tw-leading-[1.02] tw-tracking-[-0.02em] tw-text-iron-50 sm:tw-text-5xl xl:tw-text-6xl"
      >
        {t(locale, "museum.catalogue.home.title")}
      </h1>
      <p className="tw-m-0 tw-mt-4 tw-max-w-2xl tw-text-lg tw-leading-8 tw-text-iron-300">
        {t(locale, "museum.catalogue.home.intro")}
      </p>
      {work === null || image === null ? null : (
        <figure className="tw-m-0 tw-mt-10 sm:tw-mt-12">
          <ArtworkViewer
            image={image}
            caption={captionText(work)}
            copyright={work.copyright}
            size="hero"
            priority
          />
          <figcaption className="tw-mt-4 tw-flex tw-flex-wrap tw-items-baseline tw-justify-between tw-gap-x-8 tw-gap-y-2">
            <span className="tw-min-w-0">
              <span className="tw-block tw-text-base tw-leading-7 tw-text-iron-100">
                {work.artists.length === 0 ? null : (
                  <>
                    <LinkList links={work.artists} className={NAME_LINK} />
                    {", "}
                  </>
                )}
                <Link href={work.href} className={NAME_LINK}>
                  <i>{work.title}</i>
                </Link>
                {date === null ? null : <>, {date}</>}
              </span>
              {work.creditLine === null ? null : (
                <span className="tw-mt-1 tw-block tw-text-xs tw-leading-5 tw-text-iron-500">
                  {work.creditLine}
                </span>
              )}
              {work.copyright === null ? null : (
                <span className="tw-block tw-text-xs tw-leading-5 tw-text-iron-500">
                  {work.copyright}
                </span>
              )}
            </span>
            <Link href={museumRoutes.collection} className={INDEX_LINK}>
              {t(locale, "museum.catalogue.home.allWorks")}
              <span aria-hidden="true">→</span>
            </Link>
          </figcaption>
        </figure>
      )}
    </section>
  );
}

/** The works an institution holds, each linked to the source that cites it. */
function HoldingLinks({
  holdings,
}: {
  readonly holdings: readonly CataloguePublicHolding[];
}): ReactNode {
  const labels = holdings.map(
    (holding) =>
      holding.work ?? t(locale, "museum.catalogue.home.holdingSource")
  );
  const parts = new Intl.ListFormat(locale, {
    style: "long",
    type: "conjunction",
  }).formatToParts(labels);
  let index = 0;
  return parts.map((part, position) => {
    if (part.type === "literal") {
      return <span key={`literal-${position}`}>{part.value}</span>;
    }
    const holding = holdings[index];
    index += 1;
    if (holding === undefined) return null;
    return (
      <a
        key={`${holding.href}-${position}`}
        href={holding.href}
        target="_blank"
        rel="noopener noreferrer"
        className={TEXT_LINK}
      >
        {holding.work === null ? part.value : <i>{holding.work}</i>}
      </a>
    );
  });
}

function MuseumsLine({
  artists,
}: {
  readonly artists: readonly CatalogueArtist[];
}) {
  const institutions = aggregateInstitutions(artists, compare);
  if (institutions.length === 0) return null;
  const top = institutions.slice(0, 3).map((institution) => institution.name);
  const sentence =
    institutions.length > 3
      ? t(locale, "museum.catalogue.home.museumsMany", {
          count: formatInteger(locale, institutions.length),
          names: formatList(locale, top),
        })
      : t(locale, "museum.catalogue.home.museumsAll", {
          names: formatList(locale, top),
        });
  return (
    <details className="tw-group tw-mt-10">
      <summary className="tw-flex tw-min-h-11 tw-cursor-pointer tw-list-none tw-items-center tw-gap-3 tw-rounded-sm tw-text-base tw-leading-7 tw-text-iron-200 hover:tw-text-iron-50 focus-visible:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-300 [&::-webkit-details-marker]:tw-hidden">
        <span>{sentence}</span>
        <span
          aria-hidden="true"
          className="tw-text-primary-300 tw-transition-transform tw-duration-200 group-open:tw-rotate-180 motion-reduce:tw-transition-none"
        >
          ▾
        </span>
      </summary>
      <dl className="tw-m-0 tw-mt-4 tw-grid tw-gap-x-10 tw-gap-y-3 sm:tw-grid-cols-2 lg:tw-grid-cols-3">
        {institutions.map((institution) => (
          <div key={institution.name} className="tw-min-w-0">
            <dt className="tw-text-sm tw-font-semibold tw-text-iron-100">
              {institution.name}
            </dt>
            <dd className="tw-m-0 tw-text-sm tw-leading-6 tw-text-iron-300">
              <ul className="tw-m-0 tw-list-none tw-p-0">
                {institution.artists.map(({ artist, holdings }) => {
                  const name = (
                    <Link key="artist" href={artist.href} className={NAME_LINK}>
                      {artist.name}
                    </Link>
                  );
                  return (
                    <li key={artist.href}>
                      {tRich<ReactNode>(
                        locale,
                        "museum.catalogue.home.holdingLine",
                        {
                          artist: name,
                          works: (
                            <HoldingLinks key="works" holdings={holdings} />
                          ),
                        }
                      )}
                    </li>
                  );
                })}
              </ul>
            </dd>
          </div>
        ))}
      </dl>
    </details>
  );
}

export function HomeArtists({
  artists: allArtists,
}: {
  readonly artists: readonly CatalogueArtist[];
}) {
  const artists = collectionArtists(allArtists);
  if (artists.length === 0) return null;
  const { leading, rest } = orderArtists(artists, compare);
  const shownRest = rest.slice(
    0,
    Math.max(ARTIST_LIST_CAP - leading.length, 0)
  );
  return (
    <section aria-labelledby="museum-home-artists">
      <SectionHeader
        id="museum-home-artists"
        title={t(locale, "museum.catalogue.home.artistsHeading")}
        index={{
          href: museumRoutes.artists,
          label: t(locale, "museum.catalogue.home.allArtists"),
        }}
      />
      {leading.length === 0 ? null : (
        <ul className="tw-m-0 tw-flex tw-list-none tw-flex-wrap tw-gap-x-8 tw-gap-y-3 tw-p-0">
          {leading.map((artist) => (
            <li
              key={artist.href}
              className="tw-text-2xl tw-font-semibold tw-leading-tight tw-tracking-[-0.01em] tw-text-iron-50 sm:tw-text-3xl"
            >
              <Link href={artist.href} className={NAME_LINK}>
                {artist.name}
              </Link>
            </li>
          ))}
        </ul>
      )}
      {shownRest.length === 0 ? null : (
        <ul
          className={`tw-m-0 tw-flex tw-list-none tw-flex-wrap tw-gap-x-6 tw-gap-y-2 tw-p-0 tw-text-lg tw-leading-8 tw-text-iron-300 ${
            leading.length === 0 ? "" : "tw-mt-6"
          }`}
        >
          {shownRest.map((artist) => (
            <li key={artist.href}>
              <Link href={artist.href} className={NAME_LINK}>
                {artist.name}
              </Link>
            </li>
          ))}
        </ul>
      )}
      <MuseumsLine artists={artists} />
    </section>
  );
}

function DecisionFacts({ decision }: { readonly decision: CatalogueDecision }) {
  const date = formatRecordDate(decision.date);
  return (
    <>
      <Link href={decision.href} className={TEXT_LINK}>
        {decisionName(decision)}
      </Link>
      <span className="tw-mt-1 tw-flex tw-flex-wrap tw-items-center tw-gap-x-3 tw-gap-y-1 tw-text-iron-400">
        {decision.outcome === null ? null : (
          <StatusLabel status={decision.outcome} />
        )}
        {date === null ? null : <span>{date}</span>}
        {decision.voters === null ? null : (
          <span className="tw-tabular-nums">
            {countText(
              decision.voters,
              "museum.catalogue.home.votersOne",
              "museum.catalogue.home.voters"
            )}
          </span>
        )}
      </span>
    </>
  );
}

function Fact({
  label,
  children,
}: {
  readonly label: MessageKey;
  readonly children: ReactNode;
}) {
  return (
    <div className="tw-grid tw-grid-cols-[7.5rem_minmax(0,1fr)] tw-gap-x-4 tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-iron-900 tw-py-2.5">
      <dt className={SMALL_CAPS}>{t(locale, label)}</dt>
      <dd className="tw-m-0 tw-min-w-0 tw-text-sm tw-leading-6 tw-text-iron-200">
        {children}
      </dd>
    </div>
  );
}

/** An acquisition's funding as the home page states it. */
interface FundingValues {
  readonly contributors: number | null;
  readonly raised: string | null;
  readonly price: string | null;
  readonly funders: readonly CatalogueLink[];
  readonly memeCard: CatalogueLink | null;
}

function fundingValues(funding: Funding | null): FundingValues {
  return {
    contributors: funding?.contributors ?? null,
    raised: formatEther(funding?.totalWei ?? null),
    price: formatEther(funding?.priceWei ?? null),
    funders: funding?.funders ?? [],
    memeCard: funding?.memeCard ?? null,
  };
}

function hasFundingFacts(values: FundingValues): boolean {
  return (
    values.contributors !== null ||
    values.raised !== null ||
    values.price !== null ||
    values.funders.length > 0 ||
    values.memeCard !== null
  );
}

/** The funding facts the records state, in reading order. */
function FundingFacts({ values }: { readonly values: FundingValues }) {
  const { contributors, raised, price, funders, memeCard } = values;
  return (
    <>
      {contributors === null ? null : (
        <Fact label="museum.catalogue.home.fact.contributors">
          <span className="tw-tabular-nums">
            {formatInteger(locale, contributors)}
          </span>
        </Fact>
      )}
      {raised === null ? null : (
        <Fact label="museum.catalogue.home.fact.raised">
          <span className="tw-tabular-nums">{raised}</span>
        </Fact>
      )}
      {price === null ? null : (
        <Fact label="museum.catalogue.home.fact.price">
          <span className="tw-tabular-nums">{price}</span>
        </Fact>
      )}
      {funders.length === 0 ? null : (
        <Fact label="museum.catalogue.home.fact.funders">
          <LinkList links={funders} className={TEXT_LINK} />
        </Fact>
      )}
      {memeCard === null ? null : (
        <Fact label="museum.catalogue.home.fact.memeCard">
          <RecordLink link={memeCard} />
        </Fact>
      )}
    </>
  );
}

/**
 * The works an acquisition brought, linked to them in the Collection, or to
 * the acquisition's page while they are not all there.
 */
function WorksFact({
  acquisition,
}: {
  readonly acquisition: CatalogueAcquisition;
}) {
  const workTotal = acquisition.works.length;
  if (workTotal === 0) return null;
  return (
    <Fact label="museum.catalogue.home.fact.works">
      <Link
        href={moreWorksHref([acquisition], acquisition.works)}
        className={`${TEXT_LINK} tw-tabular-nums`}
      >
        {acquisition.status === null
          ? countText(
              workTotal,
              "museum.catalogue.home.worksSelectedOne",
              "museum.catalogue.home.worksSelected"
            )
          : countText(
              workTotal,
              "museum.catalogue.home.workCountOne",
              "museum.catalogue.home.workCount"
            )}
      </Link>
    </Fact>
  );
}

/** What the records establish about one acquisition's route. */
function AcquisitionFacts({
  acquisition,
  decisions,
}: {
  readonly acquisition: CatalogueAcquisition;
  readonly decisions: ReadonlyMap<string, CatalogueDecision>;
}) {
  const funding = fundingValues(acquisition.funding);
  const hasFacts =
    acquisition.works.length > 0 ||
    acquisition.source !== null ||
    acquisition.decisions.length > 0 ||
    hasFundingFacts(funding);
  return (
    <article className="tw-min-w-0">
      <h4 className="tw-m-0 tw-flex tw-flex-wrap tw-items-baseline tw-gap-x-3 tw-gap-y-1 tw-text-lg tw-font-semibold tw-leading-snug tw-text-iron-50">
        <Link href={acquisition.href} className={NAME_LINK}>
          {acquisition.title}
        </Link>
        {acquisition.status === null ? null : (
          <span className="tw-text-sm tw-font-normal">
            <StatusLabel status={acquisition.status} />
          </span>
        )}
      </h4>
      {hasFacts ? (
        <dl className="tw-m-0 tw-mt-3">
          <WorksFact acquisition={acquisition} />
          {acquisition.source === null ? null : (
            <Fact label="museum.catalogue.home.fact.source">
              <RecordLink link={acquisition.source} />
            </Fact>
          )}
          {acquisition.decisions.map((link) => {
            const decision = decisions.get(link.href);
            return (
              <Fact key={link.href} label="museum.catalogue.home.fact.decision">
                {decision === undefined ? (
                  <RecordLink link={link} />
                ) : (
                  <DecisionFacts decision={decision} />
                )}
              </Fact>
            );
          })}
          <FundingFacts values={funding} />
        </dl>
      ) : null}
    </article>
  );
}

/** The mechanism's data: four routes, their works and their facts. */
function mechanismData(catalogue: Catalogue): {
  readonly paths: MechanismPath[];
  readonly acquisitionFacts: Record<string, ReactNode>;
  readonly initialPath: AcquisitionPath;
} {
  const decisions = decisionsByHref(catalogue.decisions);
  const groups = groupByPath(catalogue.acquisitions);
  const acquisitionFacts: Record<string, ReactNode> = {};
  const paths = groups.map((group): MechanismPath => {
    const acquisitionOf = new Map<string, string>();
    for (const acquisition of group.acquisitions) {
      acquisitionFacts[acquisition.slug] = (
        <AcquisitionFacts acquisition={acquisition} decisions={decisions} />
      );
      for (const work of acquisition.works) {
        if (!acquisitionOf.has(work.id)) {
          acquisitionOf.set(work.id, acquisition.slug);
        }
      }
    }
    const { shown, more } = pathThumbnails(group.works, THUMBNAIL_CAP);
    const anyInCollection = group.works.some(
      (work) => workStage(work) === "collection"
    );
    return {
      path: group.path,
      acquisitionSlugs: group.acquisitions.map(
        (acquisition) => acquisition.slug
      ),
      workTotal: group.works.length,
      more,
      moreHref: moreWorksHref(
        group.acquisitions,
        group.works.filter((work) => !shown.includes(work))
      ),
      selectionOnly: isSelectionOnly(group.acquisitions),
      reachesCollection: group.acquisitions.length === 0 || anyInCollection,
      votedAcquisitions: votedAcquisitionCount(group.acquisitions, decisions),
      works: shown.flatMap((work) =>
        work.image === null
          ? []
          : [
              {
                id: work.id,
                href: work.href,
                caption: captionText(work),
                artists: artistNames(work),
                title: work.title,
                date: captionDate(work),
                image: work.image,
                acquisitionSlug: acquisitionOf.get(work.id) ?? "",
                stage: workStage(work),
                status: work.status,
                selectedUnminted: work.selectedUnminted,
              },
            ]
      ),
    };
  });
  const initialPath =
    groups.find((group) => group.acquisitions.length > 0)?.path ?? "gift";
  return { paths, acquisitionFacts, initialPath };
}

export function HomePaths({ catalogue }: { readonly catalogue: Catalogue }) {
  const { paths, acquisitionFacts, initialPath } = mechanismData(catalogue);
  return (
    <section aria-labelledby="museum-home-paths">
      <SectionHeader
        id="museum-home-paths"
        title={t(locale, "museum.catalogue.home.pathsHeading")}
        {...(catalogue.acquisitions.length === 0
          ? {}
          : {
              index: {
                href: museumRoutes.acquisitions,
                label: t(locale, "museum.catalogue.home.allAcquisitions"),
              },
            })}
      >
        <p className="tw-m-0 tw-mt-3 tw-text-base tw-leading-7 tw-text-iron-300">
          {t(locale, "museum.catalogue.home.pathsIntro")}
        </p>
      </SectionHeader>
      <HomeMechanism
        paths={paths}
        acquisitionFacts={acquisitionFacts}
        initialPath={initialPath}
      />
    </section>
  );
}

export function HomeDecisions({
  decisions,
}: {
  readonly decisions: readonly CatalogueDecision[];
}) {
  const latest = latestDecisions(decisions, DECISION_LIMIT);
  if (latest.length === 0) return null;
  return (
    <section aria-labelledby="museum-home-decisions">
      <SectionHeader
        id="museum-home-decisions"
        title={t(locale, "museum.catalogue.home.decisionsHeading")}
        index={{
          href: museumRoutes.decisions,
          label: t(locale, "museum.catalogue.home.allDecisions"),
        }}
      />
      <ol className="tw-m-0 tw-list-none tw-p-0">
        {latest.map((decision) => {
          const date = formatRecordDate(decision.date);
          return (
            <li
              key={decision.href}
              className="tw-grid tw-gap-x-6 tw-gap-y-1 tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-iron-900 tw-py-4 first:tw-border-t-0 first:tw-pt-0 md:tw-grid-cols-[11rem_minmax(0,1fr)_auto_7rem] md:tw-items-baseline"
            >
              <span className="tw-text-sm tw-tabular-nums tw-text-iron-400">
                {date}
              </span>
              <Link
                href={decision.href}
                className={`${NAME_LINK} tw-text-lg tw-font-medium tw-leading-snug tw-text-iron-50`}
              >
                {decisionName(decision)}
              </Link>
              <span className="tw-text-sm">
                {decision.outcome === null ? null : (
                  <StatusLabel status={decision.outcome} />
                )}
              </span>
              <span className="tw-text-sm tw-tabular-nums tw-text-iron-400 md:tw-text-right">
                {decision.voters === null
                  ? null
                  : countText(
                      decision.voters,
                      "museum.catalogue.home.votersOne",
                      "museum.catalogue.home.voters"
                    )}
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

const COUNT_KEYS: Readonly<Record<HomeCountKey, MessageKey>> = {
  worksInCollection: "museum.catalogue.home.count.worksInCollection",
  worksComing: "museum.catalogue.home.count.worksComing",
  artists: "museum.catalogue.home.count.artists",
  acquisitions: "museum.catalogue.home.count.acquisitions",
  decisions: "museum.catalogue.home.count.decisions",
  essays: "museum.catalogue.home.count.essays",
};

export function HomeFigures({
  catalogue,
}: {
  readonly catalogue: Pick<
    Catalogue,
    "counts" | "artists" | "acquisitions" | "essays"
  >;
}) {
  const figures = homeCounts(catalogue);
  if (figures.length === 0) return null;
  return (
    <section aria-labelledby="museum-home-figures">
      <SectionHeader
        id="museum-home-figures"
        title={t(locale, "museum.catalogue.home.figuresHeading")}
      />
      <dl className="tw-m-0 tw-grid tw-grid-cols-2 tw-gap-x-6 tw-gap-y-8 sm:tw-grid-cols-3 lg:tw-grid-cols-6">
        {figures.map((figure) => (
          <div key={figure.key} className="tw-flex tw-flex-col-reverse">
            <dt className="tw-mt-1 tw-text-sm tw-leading-5 tw-text-iron-400">
              {t(locale, COUNT_KEYS[figure.key])}
            </dt>
            <dd className="tw-m-0 tw-text-3xl tw-font-semibold tw-tabular-nums tw-tracking-[-0.02em] tw-text-iron-50 sm:tw-text-4xl">
              {formatInteger(locale, figure.value)}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
