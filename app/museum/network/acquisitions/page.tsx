import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { ArtworkViewer } from "@/components/museum/catalogue/ArtworkViewer";
import { Breadcrumbs } from "@/components/museum/catalogue/Breadcrumbs";
import { museumMetadata } from "@/components/museum/catalogue/metadata";
import { StatusLabel } from "@/components/museum/catalogue/StatusLabel";
import { LIST_LINK } from "@/components/museum/catalogue/styles";
import { workCaptionText } from "@/components/museum/catalogue/WorkCard";
import { formatList } from "@/i18n/format";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import { museumRoutes } from "@/lib/museum/catalogue/routes";
import { getCatalogue } from "@/lib/museum/catalogue/runtime.server";
import type { CatalogueAcquisition } from "@/lib/museum/catalogue/types";
import {
  CatalogueUnavailable,
  formatRecordDate,
  PageHeader,
} from "../artists/_components/CatalogueParts";
import {
  PATH_KEYS,
  sortNewestFirst,
  thumbnailWorks,
} from "./_components/acquisitionData";

const locale = DEFAULT_LOCALE;

export const metadata: Metadata = museumMetadata({
  title: t(locale, "museum.catalogue.acquisitions.title"),
  description: t(locale, "museum.catalogue.acquisitions.description"),
  path: museumRoutes.acquisitions,
});

function AcquisitionCard({
  acquisition,
}: Readonly<{ acquisition: CatalogueAcquisition }>) {
  const thumbnails = thumbnailWorks(acquisition.works);
  const artists = acquisition.artists.map((artist) => artist.label);
  return (
    <article className="tw-flex tw-h-full tw-min-w-0 tw-flex-col tw-gap-4 tw-rounded-2xl tw-border tw-border-solid tw-border-iron-800 tw-bg-iron-950 tw-p-5 sm:tw-p-6">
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
      {acquisition.status === null &&
      acquisition.path === null &&
      acquisition.date === null ? null : (
        <p className="tw-m-0 tw-flex tw-flex-wrap tw-items-center tw-gap-x-3 tw-gap-y-2 tw-text-sm tw-text-iron-200">
          {acquisition.status === null ? null : (
            <StatusLabel status={acquisition.status} />
          )}
          {acquisition.path === null ? null : (
            <span>{t(locale, PATH_KEYS[acquisition.path])}</span>
          )}
          {acquisition.date === null ? null : (
            <time dateTime={acquisition.date} className="tw-text-iron-400">
              {formatRecordDate(acquisition.date)}
            </time>
          )}
        </p>
      )}
      {artists.length === 0 ? null : (
        <p className="tw-m-0 tw-break-words tw-text-base tw-leading-7 tw-text-iron-100">
          {formatList(locale, artists)}
        </p>
      )}
      {thumbnails.length === 0 ? null : (
        <ul className="tw-m-0 tw-mt-auto tw-grid tw-list-none tw-grid-cols-4 tw-gap-2 tw-p-0">
          {thumbnails.map((work) =>
            work.image === null ? null : (
              <li key={work.id} className="tw-min-w-0">
                <ArtworkViewer
                  image={work.image}
                  caption={workCaptionText(work)}
                  size="card"
                />
              </li>
            )
          )}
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
            label: t(locale, "museum.catalogue.shell.name"),
            href: museumRoutes.home,
          },
          {
            label: t(locale, "museum.catalogue.acquisitions.title"),
            href: museumRoutes.acquisitions,
          },
        ]}
      />
      <PageHeader title={t(locale, "museum.catalogue.acquisitions.title")} />
      {acquisitions.length === 0 ? null : (
        <ul className="tw-m-0 tw-grid tw-list-none tw-grid-cols-1 tw-gap-6 tw-p-0 lg:tw-grid-cols-2">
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
