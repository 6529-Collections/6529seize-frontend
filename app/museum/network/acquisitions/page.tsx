import { SelectedWorks, ArtistNames } from "./_components/AcquisitionWords";
import {
  museumDay,
  museumText,
} from "@/components/museum/catalogue/museumText";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Breadcrumbs } from "@/components/museum/catalogue/Breadcrumbs";
import { museumMetadata } from "@/components/museum/catalogue/metadata";
import { AcquisitionLabel } from "@/components/museum/catalogue/PathLine";
import { StatusLabel } from "@/components/museum/catalogue/StatusLabel";
import { LIST_LINK } from "@/components/museum/catalogue/styles";
import { WorkThumbnailLink } from "@/components/museum/catalogue/WorkCard";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import { museumRoutes } from "@/lib/museum/catalogue/routes";
import { getCatalogue } from "@/lib/museum/catalogue/runtime.server";
import type { CatalogueAcquisition } from "@/lib/museum/catalogue/types";
import {
  CatalogueUnavailable,
  PageHeader,
} from "../artists/_components/CatalogueParts";
import { RichMessage } from "../_reading/ReadingParts";
import {
  PATH_KEYS,
  selectedCount,
  shownDate,
  sortNewestFirst,
  thumbnailWorks,
} from "./_components/acquisitionData";

const locale = DEFAULT_LOCALE;

export const metadata: Metadata = museumMetadata({
  title: t(locale, "museum.catalogue.acquisitions.title"),
  description: t(locale, "museum.catalogue.acquisitions.description"),
  path: museumRoutes.acquisitions,
});

const CARD_DATE_KEYS = {
  entered: "museum.catalogue.acquisitions.receivedOn",
  decided: "museum.catalogue.acquisitions.decidedOn",
} as const;

/**
 * The card's one date, named: "Received 19 October 2026" for the day the
 * Museum received the works, "Decided 9 July 2026" for a lot not yet held.
 * Without an entry, the acquisition's own date, bare.
 */
function CardDate({
  acquisition,
}: Readonly<{ acquisition: CatalogueAcquisition }>) {
  const date = shownDate(acquisition);
  if (date === null) return null;
  const time = <time dateTime={date}>{museumDay(date) ?? date}</time>;
  const kind = acquisition.entry?.kind;
  return (
    <span className="tw-text-iron-400">
      {kind === undefined ? (
        time
      ) : (
        <RichMessage
          messageKey={CARD_DATE_KEYS[kind]}
          params={{ date: time }}
        />
      )}
    </span>
  );
}

function AcquisitionCard({
  acquisition,
}: Readonly<{ acquisition: CatalogueAcquisition }>) {
  const selected = selectedCount(acquisition);
  const selectedNote =
    selected === 0 ? null : <SelectedWorks count={selected} />;
  const thumbnails = thumbnailWorks(acquisition.works);
  const artists = acquisition.artists.map((artist) => artist.label);
  return (
    <article className="tw-flex tw-min-w-0 tw-flex-col tw-gap-4 tw-rounded-xl tw-border tw-border-solid tw-border-iron-800 tw-bg-iron-950 tw-px-[min(1.25rem,5vw)] tw-py-5 tw-@container/acquisition sm:tw-p-6">
      <div className="tw-min-w-0">
        <h2 className="tw-m-0 tw-break-words tw-text-xl tw-font-semibold tw-leading-snug tw-tracking-tight sm:tw-text-2xl">
          <Link href={acquisition.href} className={LIST_LINK}>
            {acquisition.title}
          </Link>
        </h2>
        {acquisition.accessionNumber === null ? null : (
          <p className="tw-m-0 tw-mt-2 tw-break-words tw-text-sm tw-tabular-nums tw-text-iron-300">
            {acquisition.accessionNumber}
          </p>
        )}
      </div>
      <p className="tw-m-0 tw-flex tw-flex-wrap tw-items-center tw-gap-x-3 tw-gap-y-2 tw-text-sm tw-text-iron-200">
        {acquisition.status === null ? null : (
          <StatusLabel status={acquisition.status} />
        )}
        {acquisition.path === null ? null : (
          <span>
            <AcquisitionLabel labelKey={PATH_KEYS[acquisition.path]} />
          </span>
        )}
        {selectedNote === null ? null : (
          <span className="tw-text-iron-300">{selectedNote}</span>
        )}
        <CardDate acquisition={acquisition} />
      </p>
      {artists.length === 0 ? null : (
        <p className="tw-m-0 tw-break-words tw-text-base tw-leading-7 tw-text-iron-100">
          <ArtistNames names={artists} />
        </p>
      )}
      {/* Leave a separate tap target around the centered Play button when motion is reduced. */}
      {thumbnails.length === 0 ? null : (
        <ul className="tw-m-0 tw-grid tw-list-none tw-grid-cols-1 tw-gap-2 tw-p-0 @[15rem]/acquisition:tw-grid-cols-2 @[30rem]/acquisition:tw-grid-cols-4">
          {thumbnails.map((work) => (
            <li
              key={work.id}
              className="tw-min-w-0 tw-overflow-hidden tw-rounded-sm tw-bg-iron-950"
            >
              <WorkThumbnailLink work={work} />
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}

export default async function MuseumAcquisitionsPage() {
  await connection();
  const state = await getCatalogue();
  if (state.status !== "ready") {
    return <CatalogueUnavailable retryHref={museumRoutes.acquisitions} />;
  }
  const acquisitions = sortNewestFirst(locale, state.catalogue.acquisitions);

  return (
    <div className="tw-min-w-0">
      <Breadcrumbs
        items={[
          {
            labelKey: "museum.catalogue.shell.name",
            href: museumRoutes.home,
          },
          {
            labelKey: "museum.catalogue.acquisitions.title",
            href: museumRoutes.acquisitions,
          },
        ]}
      />
      <PageHeader title={museumText("museum.catalogue.acquisitions.title")} />
      {acquisitions.length === 0 ? null : (
        // Each card is as tall as what it holds: a one-work acquisition is
        // not stretched to the height of its neighbour.
        <ul className="tw-m-0 tw-grid tw-list-none tw-grid-cols-1 tw-items-start tw-gap-6 tw-p-0 lg:tw-grid-cols-2">
          {acquisitions.map((acquisition) => (
            <li key={acquisition.slug} className="tw-min-w-0">
              <AcquisitionCard acquisition={acquisition} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
