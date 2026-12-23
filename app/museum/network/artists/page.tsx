import {
  museumInteger,
  museumText,
} from "@/components/museum/catalogue/museumText";
import { Fragment } from "react";
import { MuseumLabel } from "@/components/museum/catalogue/MuseumLanguage";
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
  "tw-inline-flex tw-min-h-11 tw-min-w-11 tw-items-center tw-justify-center tw-rounded-md tw-border tw-border-solid tw-border-iron-800 tw-px-2 tw-text-sm tw-font-semibold tw-text-iron-100 tw-no-underline hover:tw-border-primary-400 hover:tw-text-primary-200 focus-visible:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400";

/** A letter: a small label inside the list's flow, not a page section. */
const LETTER_HEADING =
  "tw-m-0 tw-mb-1 tw-scroll-mt-24 tw-text-sm tw-font-semibold tw-uppercase tw-tracking-[0.16em] tw-text-primary-300";

const GROUP_HEADING =
  "tw-m-0 tw-mb-4 tw-scroll-mt-24 tw-text-2xl tw-font-semibold tw-tracking-tight tw-text-iron-50";

/** Names flow down columns; a letter's names stay in one column. */
const COLUMNS = "tw-columns-1 tw-gap-x-10 sm:tw-columns-2 lg:tw-columns-3";

function letterId(letter: string): string {
  return letter === "#" ? "letter-other" : `letter-${letter.toLowerCase()}`;
}

/** Name, then one line: nationality and dates, and the works held. */
function Entry({ artist }: Readonly<{ artist: CatalogueArtist }>) {
  const { held, coming } = holdingsOf(artist);
  const details = [
    artist.nationalityAndDates,
    held === 0
      ? null
      : museumText(
          held === 1
            ? "museum.catalogue.artists.worksCountOne"
            : "museum.catalogue.artists.worksCount",
          { count: museumInteger(held) }
        ),
    coming === 0
      ? null
      : museumText("museum.catalogue.artists.comingCount", {
          count: museumInteger(coming),
        }),
  ].filter((part) => part !== null && part !== "");
  return (
    <li className="tw-min-w-0 tw-break-inside-avoid tw-py-1.5">
      <Link
        href={artist.href}
        className={`tw-inline-flex tw-min-h-6 tw-items-center tw-text-base tw-font-medium ${LIST_LINK}`}
      >
        {artist.name}
      </Link>
      {details.length === 0 ? null : (
        <p className="tw-m-0 tw-break-words tw-text-sm tw-leading-5 tw-text-iron-400">
          {details.map((detail, index) => (
            <Fragment key={index}>
              {index > 0 ? " · " : null}
              {detail}
            </Fragment>
          ))}
        </p>
      )}
    </li>
  );
}

function EntryList({
  artists,
}: Readonly<{ artists: readonly CatalogueArtist[] }>) {
  return (
    <ul className="tw-m-0 tw-list-none tw-p-0">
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
  const organizationsHeading = museumText(
    "museum.catalogue.artists.organizations"
  );

  return (
    <div className="tw-min-w-0">
      <Breadcrumbs
        items={[
          {
            labelKey: "museum.catalogue.shell.name",
            href: museumRoutes.home,
          },
          {
            labelKey: "museum.catalogue.artists.title",
            href: museumRoutes.artists,
          },
        ]}
      />
      <PageHeader title={museumText("museum.catalogue.artists.title")}>
        {groups.length + organizations.length === 0 ? null : (
          <MuseumLabel
            as="nav"
            labelKey="museum.catalogue.artists.letters"
            className="tw-mt-6"
          >
            <ul className="tw-m-0 tw-flex tw-list-none tw-flex-wrap tw-gap-1 tw-p-0">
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
          </MuseumLabel>
        )}
      </PageHeader>

      <div className="tw-space-y-12">
        {groups.length === 0 ? null : (
          <div className={COLUMNS}>
            {groups.map((group) => (
              <section
                key={group.letter}
                aria-labelledby={letterId(group.letter)}
                className="tw-mb-6 tw-min-w-0 tw-break-inside-avoid-column"
              >
                <h2 id={letterId(group.letter)} className={LETTER_HEADING}>
                  {group.letter}
                </h2>
                <EntryList artists={group.artists} />
              </section>
            ))}
          </div>
        )}

        {organizations.length === 0 ? null : (
          <section aria-labelledby="organizations" className="tw-min-w-0">
            <h2 id="organizations" className={GROUP_HEADING}>
              {organizationsHeading}
            </h2>
            <div className={COLUMNS}>
              <EntryList artists={organizations} />
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
