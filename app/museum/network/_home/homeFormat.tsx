import { captionDate } from "@/components/museum/catalogue/captionDate";
import { museumDate } from "@/components/museum/catalogue/museumDate";
import "@/i18n/namespaces/museum-catalogue";
import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import { formatDecimalString, formatInteger } from "@/i18n/format";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t, type MessageKey } from "@/i18n/messages";
import type {
  CatalogueImage,
  CatalogueLink,
  CatalogueWork,
} from "@/lib/museum/catalogue/types";
import { ONCHAIN_MUSEUM_NETWORK } from "@/lib/museum/onchain/constants";
import { weiToEther } from "./homeModel";

export const locale = DEFAULT_LOCALE;

const FOCUS =
  "focus-visible:tw-rounded-sm focus-visible:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-300 focus-visible:tw-ring-offset-2 focus-visible:tw-ring-offset-black";
/** Links inside sentences and facts. */
export const TEXT_LINK = `tw-text-primary-300 tw-underline tw-decoration-primary-300/40 tw-underline-offset-4 hover:tw-text-primary-200 ${FOCUS}`;
/**
 * Links that name a thing in a list: the name keeps its color and carries a
 * thin accent underline at rest, so it reads as a link without hover.
 */
export const NAME_LINK = `tw-text-inherit tw-underline tw-decoration-primary-300/50 tw-decoration-1 tw-underline-offset-4 hover:tw-text-primary-200 hover:tw-decoration-primary-200 ${FOCUS}`;
/** "All works", "All artists": the link from a section to its index. */
export const INDEX_LINK = `tw-inline-flex tw-min-h-11 tw-items-center tw-gap-2 tw-text-sm tw-font-semibold tw-text-primary-300 tw-no-underline hover:tw-text-primary-200 hover:tw-underline hover:tw-underline-offset-4 ${FOCUS}`;
export const SECTION_HEADING =
  "tw-m-0 tw-text-2xl tw-font-semibold tw-leading-tight tw-tracking-tight tw-text-iron-50 sm:tw-text-3xl";
export const SMALL_CAPS =
  "tw-text-sm tw-font-medium tw-tracking-[0.06em] tw-text-iron-400 [font-variant-caps:all-small-caps]";

/**
 * The registry's network as the home page names it: "the Sepolia test
 * network" on a test network, its name alone otherwise.
 */
export function registryNetworkText(): string {
  const { name, testnet } = ONCHAIN_MUSEUM_NETWORK;
  return testnet
    ? t(locale, "museum.catalogue.home.testNetworkName", { network: name })
    : name;
}

/** "1 voter", "45 voters": a singular is its own key. */
export function countText(
  count: number,
  one: MessageKey,
  other: MessageKey
): string {
  return count === 1
    ? t(locale, one)
    : t(locale, other, { count: formatInteger(locale, count) });
}

/**
 * An amount in wei in full, as "1.25 ETH", the same figure the acquisition's
 * page gives; null when the records hold none.
 */
export function formatEther(wei: string | null): string | null {
  const ether = weiToEther(wei, 18);
  if (ether === null) return null;
  return t(locale, "museum.catalogue.home.ether", {
    amount: formatDecimalString(locale, ether),
  });
}

/** A recorded calendar date as "29 November 2026", day first. */
export function formatRecordDate(value: string | null): string | null {
  return museumDate(value);
}

/** "Casey Reas, CENTURY #31, 2021": the caption as plain text. */
export function captionText(work: CatalogueWork): string {
  const artists = artistNames(work);
  return [artists, work.title, captionDate(work)]
    .filter((part): part is string => part !== null && part !== "")
    .join(", ");
}

/**
 * What the hero's slideshow needs of a work, and no more: the whole work
 * record would cross to the browser for every slide.
 */
export interface HeroSlide {
  readonly id: string;
  readonly href: string;
  readonly title: string;
  readonly artists: readonly CatalogueLink[];
  /** "Sebastião Salgado", "A and B"; empty when no artist is recorded. */
  readonly artistNames: string;
  /** The date the caption adds after the title, when it adds one. */
  readonly date: string | null;
  readonly creditLine: string | null;
  readonly copyright: string | null;
  /** "Artist, Title, date" as plain text, for the full-screen view. */
  readonly caption: string;
  readonly image: CatalogueImage;
}

/**
 * The narrowest derivative a slide carries: the hero frame is at least
 * 358 px wide on a phone at twice or three times its pixel density, so it
 * never asks for a smaller one, and the page carries less for every slide.
 */
const SLIDE_MIN_DERIVATIVE_WIDTH = 1000;

/** The slide for a work with an image; null for a work without one. */
export function heroSlide(work: CatalogueWork): HeroSlide | null {
  if (work.image === null) return null;
  const wide = work.image.derivatives.filter(
    (derivative) => derivative.width >= SLIDE_MIN_DERIVATIVE_WIDTH
  );
  // An image with none that wide keeps its largest.
  const derivatives = wide.length > 0 ? wide : work.image.derivatives.slice(-1);
  return {
    id: work.id,
    href: work.href,
    title: work.title,
    artists: work.artists,
    artistNames: artistNames(work),
    date: captionDate(work),
    creditLine: work.creditLine,
    copyright: work.copyright,
    caption: captionText(work),
    image: { ...work.image, derivatives },
  };
}

export function artistNames(work: CatalogueWork): string {
  if (work.artists.length === 0) return "";
  return new Intl.ListFormat(locale, {
    style: "long",
    type: "conjunction",
  }).format(work.artists.map((artist) => artist.label));
}

/** A link to a Museum address, or out of the site in a new tab. */
export function RecordLink({
  link,
  className = TEXT_LINK,
}: {
  readonly link: CatalogueLink;
  readonly className?: string;
}) {
  if (link.href.startsWith("/")) {
    return (
      <Link href={link.href} className={className}>
        {link.label}
      </Link>
    );
  }
  return (
    <a
      href={link.href}
      target="_blank"
      rel="noopener noreferrer"
      className={className}
    >
      {link.label}
    </a>
  );
}

/** Links joined as a sentence list: "A, B and C". */
export function LinkList({
  links,
  className,
}: {
  readonly links: readonly CatalogueLink[];
  readonly className?: string;
}): ReactNode {
  const parts = new Intl.ListFormat(locale, {
    style: "long",
    type: "conjunction",
  }).formatToParts(links.map((link) => link.label));
  let index = 0;
  return parts.map((part, position) => {
    if (part.type === "literal") {
      return <Fragment key={`literal-${position}`}>{part.value}</Fragment>;
    }
    const link = links[index];
    index += 1;
    if (link === undefined) return null;
    return (
      <RecordLink
        key={`${link.href}-${position}`}
        link={link}
        {...(className === undefined ? {} : { className })}
      />
    );
  });
}
