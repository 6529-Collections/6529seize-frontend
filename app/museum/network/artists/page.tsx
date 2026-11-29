import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Breadcrumbs } from "@/components/museum/catalogue/Breadcrumbs";
import { museumMetadata } from "@/components/museum/catalogue/metadata";
import { LIST_LINK } from "@/components/museum/catalogue/styles";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import { museumRoutes } from "@/lib/museum/catalogue/routes";
import { getCatalogue } from "@/lib/museum/catalogue/runtime.server";
import type { CatalogueArtist } from "@/lib/museum/catalogue/types";
import {
  groupArtistsByLetter,
  holdingsLine,
  holdingsOf,
  organizationsOf,
} from "./_components/artistData";
import { CatalogueUnavailable, PageHeader } from "./_components/CatalogueParts";

const locale = DEFAULT_LOCALE;

export const metadata: Metadata = museumMetadata({
  title: t(locale, "museum.catalogue.artists.title"),
  description: t(locale, "museum.catalogue.artists.description"),
  path: museumRoutes.artists,
});

const JUMP_LINK =
  "tw-inline-flex tw-min-h-11 tw-min-w-11 tw-items-center tw-justify-center tw-rounded-md tw-border tw-border-solid tw-border-iron-800 tw-px-3 tw-text-sm tw-font-semibold tw-text-iron-100 tw-no-underline hover:tw-border-primary-400 hover:tw-text-primary-200 focus-visible:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400";

const GROUP_HEADING =
  "tw-m-0 tw-scroll-mt-24 tw-border-x-0 tw-border-b tw-border-t-0 tw-border-solid tw-border-iron-800 tw-pb-2 tw-text-2xl tw-font-semibold tw-tracking-tight tw-text-iron-50";

function letterId(letter: string): string {
  return letter === "#" ? "letter-other" : `letter-${letter.toLowerCase()}`;
}

function Entry({ artist }: Readonly<{ artist: CatalogueArtist }>) {
  const holdings = holdingsLine(locale, holdingsOf(artist));
  return (
    <li className="tw-min-w-0 tw-py-3">
      <Link
        href={artist.href}
        className={`tw-text-lg tw-font-medium ${LIST_LINK}`}
      >
        {artist.name}
      </Link>
      {artist.nationalityAndDates === null ? null : (
        <p className="tw-m-0 tw-mt-1 tw-break-words tw-text-sm tw-leading-6 tw-text-iron-300">
          {artist.nationalityAndDates}
        </p>
      )}
      {holdings === "" ? null : (
        <p className="tw-m-0 tw-mt-1 tw-text-sm tw-leading-6 tw-text-iron-400">
          {holdings}
        </p>
      )}
    </li>
  );
}

function EntryList({
  artists,
}: Readonly<{ artists: readonly CatalogueArtist[] }>) {
  return (
    <ul className="tw-m-0 tw-mt-2 tw-grid tw-list-none tw-grid-cols-1 tw-gap-x-8 tw-p-0 sm:tw-grid-cols-2 lg:tw-grid-cols-3">
      {artists.map((artist) => (
        <Entry key={artist.slug} artist={artist} />
      ))}
    </ul>
  );
}

export default async function MuseumArtistsPage() {
  await connection();
  const state = await getCatalogue();
  if (state.status !== "ready") {
    return <CatalogueUnavailable retryHref={museumRoutes.artists} />;
  }
  const groups = groupArtistsByLetter(locale, state.catalogue.artists);
  const organizations = organizationsOf(locale, state.catalogue.artists);
  const organizationsHeading = t(
    locale,
    "museum.catalogue.artists.organizations"
  );

  return (
    <div className="tw-min-w-0">
      <Breadcrumbs
        items={[
          {
            label: t(locale, "museum.catalogue.shell.name"),
            href: museumRoutes.home,
          },
          {
            label: t(locale, "museum.catalogue.artists.title"),
            href: museumRoutes.artists,
          },
        ]}
      />
      <PageHeader title={t(locale, "museum.catalogue.artists.title")}>
        {groups.length + organizations.length === 0 ? null : (
          <nav
            aria-label={t(locale, "museum.catalogue.artists.letters")}
            className="tw-mt-8"
          >
            <ul className="tw-m-0 tw-flex tw-list-none tw-flex-wrap tw-gap-2 tw-p-0">
              {groups.map((group) => (
                <li key={group.letter}>
                  <a href={`#${letterId(group.letter)}`} className={JUMP_LINK}>
                    {group.letter}
                  </a>
                </li>
              ))}
              {organizations.length === 0 ? null : (
                <li>
                  <a href="#organizations" className={JUMP_LINK}>
                    {organizationsHeading}
                  </a>
                </li>
              )}
            </ul>
          </nav>
        )}
      </PageHeader>

      <div className="tw-space-y-12">
        {groups.map((group) => (
          <section
            key={group.letter}
            aria-labelledby={letterId(group.letter)}
            className="tw-min-w-0"
          >
            <h2 id={letterId(group.letter)} className={GROUP_HEADING}>
              {group.letter}
            </h2>
            <EntryList artists={group.artists} />
          </section>
        ))}

        {organizations.length === 0 ? null : (
          <section aria-labelledby="organizations" className="tw-min-w-0">
            <h2 id="organizations" className={GROUP_HEADING}>
              {organizationsHeading}
            </h2>
            <EntryList artists={organizations} />
          </section>
        )}
      </div>
    </div>
  );
}
