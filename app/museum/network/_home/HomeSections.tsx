import { MuseumInlineList } from "@/components/museum/catalogue/MuseumLanguage";
import {
  museumNames,
  museumDecision,
  museumDay,
  museumText,
  museumInteger,
} from "@/components/museum/catalogue/museumText";
import Link from "next/link";
import type { ReactNode } from "react";
import { StatusLabel } from "@/components/museum/catalogue/StatusLabel";
import { compareLocalized } from "@/i18n/format";
import { t, type MessageKey } from "@/i18n/messages";
import { museumRoutes } from "@/lib/museum/catalogue/routes";
import type {
  Catalogue,
  CatalogueArtist,
  CatalogueDecision,
  CataloguePublicHolding,
  CatalogueWork,
} from "@/lib/museum/catalogue/types";
import { HeroSlideshow } from "./HeroSlideshow";
import {
  heroSlide,
  INDEX_LINK,
  locale,
  NAME_LINK,
  SECTION_HEADING,
  TEXT_LINK,
} from "./homeFormat";
import {
  aggregateInstitutions,
  collectionArtists,
  homeCounts,
  latestDecisions,
  orderArtists,
  type HomeCountKey,
} from "./homeModel";

/** Names on the home page before "All artists". */
const ARTIST_LIST_CAP = 36;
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
  readonly title: ReactNode;
  readonly index?: { readonly href: string; readonly label: ReactNode };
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

/**
 * The Museum's name, its one-line description and the slideshow of works
 * in the Collection, in the order drawn for this visit (`visitOrder`).
 */
export function HomeHero({
  works,
}: {
  readonly works: readonly CatalogueWork[];
}) {
  const slides = works.flatMap((work) => {
    const slide = heroSlide(work);
    return slide === null ? [] : [slide];
  });
  return (
    <section aria-labelledby="museum-home-title">
      <h1
        id="museum-home-title"
        className="tw-m-0 tw-text-4xl tw-font-semibold tw-leading-[1.02] tw-tracking-[-0.02em] tw-text-iron-50 sm:tw-text-5xl xl:tw-text-6xl"
      >
        {museumText("museum.catalogue.home.title")}
      </h1>
      {/* Base size on phones, so the slideshow's controls stay in the
          first screen under the Museum's two-row navigation. */}
      <p className="tw-m-0 tw-mt-3 tw-max-w-2xl tw-text-base tw-leading-7 tw-text-iron-300 sm:tw-mt-4 sm:tw-text-lg sm:tw-leading-8">
        {museumText("museum.catalogue.home.intro")}
      </p>
      {slides.length === 0 ? null : (
        // A new order (a later visit, a refresh) starts a new show.
        <HeroSlideshow
          key={`${slides[0]?.id ?? ""}-${slides.length}`}
          slides={slides}
        />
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
  return (
    <MuseumInlineList
      items={holdings.map((holding) => ({
        name: holding.work ?? t(locale, "museum.catalogue.home.holdingSource"),
        content: (
          <a
            href={holding.href}
            target="_blank"
            rel="noopener noreferrer"
            className={TEXT_LINK}
          >
            {holding.work === null ? (
              museumText("museum.catalogue.home.holdingSource")
            ) : (
              <i>{holding.work}</i>
            )}
          </a>
        ),
      }))}
    />
  );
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
      ? museumText("museum.catalogue.home.museumsMany", {
          count: museumInteger(institutions.length),
          names: museumNames(top),
        })
      : museumText("museum.catalogue.home.museumsAll", {
          names: museumNames(top),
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
                      {museumText("museum.catalogue.home.holdingLine", {
                        artist: name,
                        works: <HoldingLinks key="works" holdings={holdings} />,
                      })}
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
        title={museumText("museum.catalogue.home.artistsHeading")}
        index={{
          href: museumRoutes.artists,
          label: museumText("museum.catalogue.home.allArtists"),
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
        title={museumText("museum.catalogue.home.decisionsHeading")}
        index={{
          href: museumRoutes.decisions,
          label: museumText("museum.catalogue.home.allDecisions"),
        }}
      />
      <ol className="tw-m-0 tw-list-none tw-p-0 tw-@container/decisions">
        {latest.map((decision) => {
          const date = museumDay(decision.date) ?? decision.date;
          return (
            <li
              key={decision.href}
              className="tw-grid tw-gap-x-6 tw-gap-y-1 tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-iron-900 tw-py-4 first:tw-border-t-0 first:tw-pt-0 @[42rem]/decisions:tw-grid-cols-[11rem_minmax(0,1fr)_auto_7rem] @[42rem]/decisions:tw-items-baseline"
            >
              <span className="tw-text-sm tw-tabular-nums tw-text-iron-400">
                {date}
              </span>
              <Link
                href={decision.href}
                className={`${NAME_LINK} tw-min-w-0 tw-text-lg tw-font-medium tw-leading-snug tw-text-iron-50 [overflow-wrap:anywhere]`}
              >
                {museumDecision(decision)}
              </Link>
              <span className="tw-text-sm">
                {decision.outcome === null ? null : (
                  <StatusLabel status={decision.outcome} />
                )}
              </span>
              <span className="tw-text-sm tw-tabular-nums tw-text-iron-400 @[42rem]/decisions:tw-text-right">
                {decision.voters === null
                  ? null
                  : museumText(
                      decision.voters === 1
                        ? "museum.catalogue.home.votersOne"
                        : "museum.catalogue.home.voters",
                      { count: museumInteger(decision.voters) }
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
    <section
      aria-labelledby="museum-home-figures"
      className="tw-@container/figures"
    >
      <SectionHeader
        id="museum-home-figures"
        title={museumText("museum.catalogue.home.figuresHeading")}
      />
      <dl className="tw-m-0 tw-grid tw-grid-cols-1 tw-gap-x-6 tw-gap-y-8 @[20rem]/figures:tw-grid-cols-2 @[32rem]/figures:tw-grid-cols-3 @[60rem]/figures:tw-grid-cols-6">
        {figures.map((figure) => (
          <div
            key={figure.key}
            className="tw-flex tw-min-w-0 tw-flex-col-reverse [overflow-wrap:anywhere]"
          >
            <dt className="tw-mt-1 tw-text-sm tw-leading-5 tw-text-iron-400">
              {museumText(COUNT_KEYS[figure.key])}
            </dt>
            <dd className="tw-m-0 tw-text-3xl tw-font-semibold tw-tabular-nums tw-tracking-[-0.02em] tw-text-iron-50 sm:tw-text-4xl">
              {museumInteger(figure.value)}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
