import Link from "next/link";
import { Fragment } from "react";
import { registryAddressUrl } from "@/components/museum/catalogue/explorer";
import { TEXT_LINK } from "@/components/museum/catalogue/styles";
import { getWavePathRoute } from "@/helpers/navigation.helpers";
import { formatInteger } from "@/i18n/format";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t, type MessageKey } from "@/i18n/messages";
import { museumRoutes } from "@/lib/museum/catalogue/routes";
import type { Catalogue, CatalogueLink } from "@/lib/museum/catalogue/types";
import { ONCHAIN_MUSEUM_NETWORK } from "@/lib/museum/onchain/constants";
import { RichMessage } from "../_reading/ReadingParts";
import { collectionToday } from "./aboutFigures";
import { linkPage } from "./aboutStatement";

/*
 * The live parts of About's practical layer: the counts, each linked to its
 * page, and the lines of links that say where to take part, where to check
 * the records, and which texts "How the Museum works" names.
 */

const locale = DEFAULT_LOCALE;

/** The 6529 Network Museum wave on 6529.io, where gifts are proposed and errors raised. */
const MUSEUM_WAVE_ID = "5f207393-5418-4a75-8738-e40edb44a94d";
export const MUSEUM_WAVE_URL = getWavePathRoute(MUSEUM_WAVE_ID);
/** The home page's 6529 Provenance section, which holds the Verify button. */
export const HOME_VERIFY = `${museumRoutes.home}#museum-home-provenance`;
/** The Policies section of the Decisions page, which lists every policy. */
const DECISIONS_POLICIES = `${museumRoutes.decisions}#policies`;
/** The Collection with its "Only works coming to the Collection" filter on. */
const COLLECTION_COMING = `${museumRoutes.collection}?coming=1`;
/** The Guides heading of the Essays page, where the rights guides are listed. */
export const RIGHTS_GUIDES = `${museumRoutes.essays}#essays-guides`;

/** The practical layer's text. */
export const SMALL_PROSE = "tw-m-0 tw-text-base tw-leading-7 tw-text-iron-300";
/** A list of titles inside a list item, one title per line. */
const NESTED_LIST = "tw-m-0 tw-mt-2 tw-list-[circle] tw-space-y-2 tw-pl-5";
/** A line of links after the words they serve. */
const LINK_LINE = `${SMALL_PROSE} tw-mt-3`;

type Figures = ReturnType<typeof collectionToday>;

/** Each count in "The Collection today", its words and the page it opens. */
const COUNTS: readonly {
  readonly figure: keyof Figures;
  readonly words: MessageKey;
  readonly href: string;
}[] = [
  {
    figure: "works",
    words: "museum.catalogue.about.page.today.works",
    href: museumRoutes.collection,
  },
  {
    figure: "coming",
    words: "museum.catalogue.about.page.today.coming",
    href: COLLECTION_COMING,
  },
  {
    figure: "artists",
    words: "museum.catalogue.about.page.today.artists",
    href: museumRoutes.artists,
  },
  {
    figure: "acquisitions",
    words: "museum.catalogue.about.page.today.acquisitions",
    href: museumRoutes.acquisitions,
  },
  {
    figure: "decisions",
    words: "museum.catalogue.about.page.today.decisions",
    href: museumRoutes.decisions,
  },
];

/** The counts, each a link to its page, and what "coming" means. */
export function CollectionToday({
  catalogue,
}: Readonly<{ catalogue: Catalogue }>) {
  const today = collectionToday(catalogue);
  const params = Object.fromEntries(
    COUNTS.map((count) => [
      count.figure,
      <Link
        key={count.figure}
        href={count.href}
        prefetch={false}
        className={TEXT_LINK}
      >
        {t(locale, count.words, {
          count: formatInteger(locale, today[count.figure]),
        })}
      </Link>,
    ])
  );
  return (
    <p className={SMALL_PROSE}>
      <RichMessage
        messageKey="museum.catalogue.about.page.today.counts"
        params={params}
      />
      {today.coming === 0
        ? null
        : ` ${t(locale, "museum.catalogue.about.page.today.comingMeans")}`}
    </p>
  );
}

/** Links in one line: "A · B · C". */
function LinkLine({ links }: Readonly<{ links: readonly CatalogueLink[] }>) {
  return (
    <>
      {links.map((link, index) => (
        <Fragment key={link.href}>
          {index === 0 ? null : " · "}
          {link.href.startsWith("https://") ? (
            <a href={link.href} rel="noreferrer" className={TEXT_LINK}>
              {link.label}
            </a>
          ) : (
            <Link href={link.href} prefetch={false} className={TEXT_LINK}>
              {link.label}
            </Link>
          )}
        </Fragment>
      ))}
    </>
  );
}

/** No page a section's own words link: every link in its line shows. */
const NONE_GIVEN: ReadonlySet<string> = new Set();

/**
 * A line of links after a section, without the pages its own words
 * already link (`given`, by `linkPage`); nothing when none is left.
 */
function SectionLinks({
  links,
  given,
}: Readonly<{ links: readonly CatalogueLink[]; given: ReadonlySet<string> }>) {
  const shown = links.filter((link) => !given.has(linkPage(link.href)));
  if (shown.length === 0) return null;
  return (
    <p className={LINK_LINE}>
      <LinkLine links={shown} />
    </p>
  );
}

interface LineProps {
  readonly catalogue: Catalogue | null;
  /** The pages the section's own words link, left out of the line. */
  readonly given?: ReadonlySet<string> | undefined;
}

/** Where the actions in "Take part" happen. */
export function TakePartLinks({ catalogue, given = NONE_GIVEN }: LineProps) {
  const policies: CatalogueLink[] =
    (catalogue?.policies.length ?? 0) === 0
      ? []
      : [
          {
            label: t(
              locale,
              "museum.catalogue.about.page.takePart.links.policies"
            ),
            href: DECISIONS_POLICIES,
          },
        ];
  const links: CatalogueLink[] = [
    {
      label: t(locale, "museum.catalogue.about.page.takePart.links.wave"),
      href: MUSEUM_WAVE_URL,
    },
    ...policies,
    {
      label: t(locale, "museum.catalogue.about.page.takePart.links.collection"),
      href: museumRoutes.collection,
    },
  ];
  return <SectionLinks links={links} given={given} />;
}

/** The rights guides, which "Using the images" names. */
export function ImagesLinks({
  given = NONE_GIVEN,
}: Readonly<Pick<LineProps, "given">>) {
  const links: CatalogueLink[] = [
    {
      label: t(locale, "museum.catalogue.about.page.images.links.rights"),
      href: RIGHTS_GUIDES,
    },
  ];
  return <SectionLinks links={links} given={given} />;
}

/**
 * Where to run the checks "Check it yourself" names: Verify on the home
 * page, and the registry contract on the registry network's explorer when
 * the records give its address. The toolkit's script has no address the
 * site may link.
 */
export function CheckLinks({ catalogue, given = NONE_GIVEN }: LineProps) {
  const registry = catalogue?.source.registryAddress ?? null;
  const links: CatalogueLink[] = [
    {
      label: t(locale, "museum.catalogue.about.page.check.links.verify"),
      href: HOME_VERIFY,
    },
    ...(registry === null
      ? []
      : [
          {
            label: t(
              locale,
              "museum.catalogue.about.page.check.links.registry",
              {
                explorer: ONCHAIN_MUSEUM_NETWORK.explorerName,
              }
            ),
            href: registryAddressUrl(registry),
          },
        ]),
  ];
  return <SectionLinks links={links} given={given} />;
}

/** A kind of text's links: one in the line, two or more one per line. */
export function WorksLinks({
  links,
}: Readonly<{ links: readonly CatalogueLink[] }>) {
  if (links.length < 2) return <LinkLine links={links} />;
  return (
    <ul className={NESTED_LIST}>
      {links.map((link) => (
        <li key={link.href} className="tw-pl-1">
          <Link
            href={link.href}
            prefetch={false}
            className={`tw-break-words ${TEXT_LINK}`}
          >
            {link.label}
          </Link>
        </li>
      ))}
    </ul>
  );
}
