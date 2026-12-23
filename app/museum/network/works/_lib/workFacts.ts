import "@/i18n/namespaces/museum-catalogue";
import { museumDate } from "@/components/museum/catalogue/museumDate";
import { ipfsGatewayUrl } from "@/components/museum/catalogue/explorer";
import { liveFrameUrl } from "@/components/museum/catalogue/liveFrame";
import { formatInteger, formatList } from "@/i18n/format";
import { DEFAULT_LOCALE, type MessageLocale } from "@/i18n/locales";
import { t, tRich, type MessageKey } from "@/i18n/messages";
import {
  acquisitionStoryHref,
  museumRoutes,
} from "@/lib/museum/catalogue/routes";
import type {
  Catalogue,
  CatalogueArtist,
  CatalogueImage,
  CatalogueLink,
  CataloguePlatformProject,
  CatalogueRecordLine,
  CatalogueWork,
} from "@/lib/museum/catalogue/types";
import { canonicalUrl } from "@/lib/structured-data/utils";

const sourceLocale = DEFAULT_LOCALE;

/** Meta descriptions stay within what search results show. */
export const DESCRIPTION_MAX = 160;

const ARTIST_PREFIX = museumRoutes.artist("");
const ORGANIZATION_PREFIX = museumRoutes.organization("");

/**
 * The largest derivative of a work's image on the IPFS gateway, for social
 * cards and structured data. The bytes are addressed by their CID.
 */
export function largestImageUrl(image: CatalogueImage | null): string | null {
  const largest = image?.derivatives.at(-1);
  return largest === undefined ? null : ipfsGatewayUrl(largest.cid);
}

export type ArtistLookup = Pick<
  Catalogue,
  "artists" | "artistBySlug" | "organizationBySlug"
>;

function slugAfter(href: string, prefix: string): string | null {
  const path = href.split(/[?#]/u)[0] ?? "";
  if (!path.startsWith(prefix)) return null;
  const segment = path.slice(prefix.length).replace(/\/+$/u, "");
  if (segment === "" || segment.includes("/")) return null;
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

/**
 * The artist or organization record a work's artist link points to: by the
 * slug in its address, else by an exact name.
 */
export function artistRecordFor(
  lookup: ArtistLookup,
  link: CatalogueLink
): CatalogueArtist | null {
  const artistSlug = slugAfter(link.href, ARTIST_PREFIX);
  if (artistSlug !== null) {
    const artist = lookup.artistBySlug(artistSlug);
    if (artist !== null) return artist;
  }
  const organizationSlug = slugAfter(link.href, ORGANIZATION_PREFIX);
  if (organizationSlug !== null) {
    const organization = lookup.organizationBySlug(organizationSlug);
    if (organization !== null) return organization;
  }
  return (
    lookup.artists.find(
      (artist) => artist.href === link.href || artist.name === link.label
    ) ?? null
  );
}

function artistNames(work: Pick<CatalogueWork, "artists">): string | null {
  return work.artists.length === 0
    ? null
    : formatList(
        sourceLocale,
        work.artists.map((artist) => artist.label)
      );
}

/** The page title without the site name: "CENTURY #31, Casey Reas". */
export function workMetaTitle(
  work: Pick<CatalogueWork, "artists" | "title">
): string {
  const artists = artistNames(work);
  return artists === null
    ? work.title
    : t(sourceLocale, "museum.catalogue.work.metaTitle", {
        title: work.title,
        artists,
      });
}

/**
 * The link to the section of the work's acquisition page that tells how its
 * works came to the Museum, when the acquisition's records keep that story;
 * null otherwise.
 */
export function acquisitionStoryLink(
  acquisitions: Catalogue["acquisitions"],
  work: Pick<CatalogueWork, "acquisition">
): CatalogueLink | null {
  const link = work.acquisition;
  if (link === null) return null;
  const acquisition = acquisitions.find((item) => item.href === link.href);
  if (acquisition === undefined || acquisition.stories.length === 0)
    return null;
  return {
    label: t(sourceLocale, "museum.catalogue.acquisitions.story"),
    href: acquisitionStoryHref(acquisition.href),
  };
}

/** "Edition of 500; this work is number 210", or what of it is recorded. */
export function editionText(
  edition: CatalogueWork["edition"],
  locale: MessageLocale = DEFAULT_LOCALE
): string | null {
  if (edition === null) return null;
  const { size, number } = edition;
  if (size === 1) return t(locale, "museum.catalogue.work.editionUnique");
  if (size !== null && number !== null) {
    return t(locale, "museum.catalogue.work.edition", {
      size: formatInteger(locale, size),
      number: formatInteger(locale, number),
    });
  }
  if (size !== null) {
    return t(locale, "museum.catalogue.work.editionSize", {
      size: formatInteger(locale, size),
    });
  }
  if (number !== null) {
    return t(locale, "museum.catalogue.work.editionNumber", {
      number: formatInteger(locale, number),
    });
  }
  return null;
}

const RIGHTS_STATUS_KEYS = {
  licensed: "museum.catalogue.work.rights.licensed",
  restricted: "museum.catalogue.work.rights.restricted",
} as const;

/**
 * The work's rights in plain words. A status the Museum has no words for is
 * left out rather than shown as a code.
 */
export function rightsText(
  rights: Pick<
    NonNullable<CatalogueWork["rights"]>,
    "status" | "licence"
  > | null,
  locale: MessageLocale = DEFAULT_LOCALE
): string | null {
  if (rights === null) return null;
  const trimmed = rights.licence?.trim() ?? "";
  const licence = trimmed === "" ? null : trimmed;
  const status =
    rights.status === "licensed" || rights.status === "restricted"
      ? rights.status
      : null;
  if (licence !== null && status === "licensed") {
    return t(locale, "museum.catalogue.work.rights.licensedUnder", { licence });
  }
  if (licence !== null && status === "restricted") {
    return t(locale, "museum.catalogue.work.rights.restrictedLicence", {
      licence,
    });
  }
  if (licence !== null) return licence;
  return status === null ? null : t(locale, RIGHTS_STATUS_KEYS[status]);
}

export const RECORD_KIND_KEYS = {
  rights: "museum.catalogue.work.record.kind.rights",
  payment: "museum.catalogue.work.record.kind.payment",
  transfer: "museum.catalogue.work.record.kind.transfer",
  mint: "museum.catalogue.work.record.kind.mint",
  event: "museum.catalogue.work.record.kind.event",
} as const;

/**
 * A Record line's name: what kind of registry record it is ("Payment
 * record", "Rights record"), or a report's own title.
 */
export function recordLineLabel(line: CatalogueRecordLine): string {
  return line.kind === "other" || line.text !== null
    ? line.label
    : t(sourceLocale, RECORD_KIND_KEYS[line.kind]);
}

/** A contract address as its first six and last four characters: "0xd0b6…4fb5". */
function shortAddress(address: string): string {
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
}

/** A token's CAIP-19 ID in words: "ERC-721 token 46, contract 0xd0b6…4fb5". */
export function tokenText(
  caip19: string,
  locale: MessageLocale = DEFAULT_LOCALE
): string | null {
  const match =
    /^eip155:\d+\/(erc721|erc1155):(0x[0-9a-fA-F]{40})\/(\d+)$/u.exec(caip19);
  if (match === null) return null;
  const [, standard = "", contract = "", tokenId = ""] = match;
  return t(locale, "museum.catalogue.work.record.tokenValue", {
    standard: standard.toUpperCase().replace("ERC", "ERC-"),
    tokenId,
    contract: shortAddress(contract),
  });
}

/** Where the project, bound to its contract, goes in the line's template. */
const PROJECT_SLOT = Symbol("project");

/** Where the details go in the line's template. */
const DETAILS_SLOT = Symbol("details");

/** A name or detail up to this length stays on one line on screen; a longer one may wrap. */
const WHOLE_UNIT_LIMIT = 32;

const NO_BREAK_SPACE = "\u00a0";

/** A short name or detail with no line break at its spaces; a long one as written. */
function keptWhole(text: string): string {
  return text.length <= WHOLE_UNIT_LIMIT
    ? text.replaceAll(" ", NO_BREAK_SPACE)
    : text;
}

/**
 * A piece of the line's template that may break only at its first space:
 * " · Art Blocks 500" keeps "· Art Blocks 500" together, so no line ends on
 * the separator.
 */
function breakAtFirstSpace(text: string): string {
  const first = text.indexOf(" ");
  return first === -1
    ? text
    : text.slice(0, first + 1) + keptWhole(text.slice(first + 1));
}

/** The line's template: the project, then its details and the mark when it has them. */
function projectLineKey(
  hasDetails: boolean,
  ab500: boolean
): MessageKey | null {
  if (hasDetails) {
    return ab500
      ? "museum.catalogue.project.lineAb500"
      : "museum.catalogue.project.line";
  }
  return ab500 ? "museum.catalogue.project.lineAb500Only" : null;
}

/**
 * A platform project in words, in parts: "Art Blocks project 0 on the
 * contract “Art Blocks” (0x059e…ac3a) · Curated Series 1 · Art Blocks 500".
 * The details are the Curated Series when the record gives one, otherwise
 * the category. The contract's address is the part `address` makes from its
 * short and full forms, so a page can keep the full address beside the
 * short one. With `wholeUnits`, for a line on screen, a wrapped line breaks
 * only between the project's words and before each "·": a short contract
 * name, each detail and the mark stay whole, each with its "·".
 */
export function platformProjectParts<Value>(
  project: CataloguePlatformProject,
  address: (short: string, full: string) => Value,
  {
    wholeUnits = false,
    locale = DEFAULT_LOCALE,
  }: Readonly<{ wholeUnits?: boolean; locale?: MessageLocale }> = {}
): Array<string | Value> {
  const whole = (text: string) => (wholeUnits ? keptWhole(text) : text);
  const projectParts = tRich<Value>(
    locale,
    project.contractName === null
      ? "museum.catalogue.project.nameUnnamed"
      : "museum.catalogue.project.name",
    {
      platform: project.platform,
      projectId: String(project.projectId),
      contract: whole(project.contractName ?? ""),
      address: address(shortAddress(project.address), project.address),
    }
  );
  const details = project.heritageSeries ?? project.category;
  const key = projectLineKey(details !== null, project.ab500);
  if (key === null) return projectParts;
  return tRich<typeof PROJECT_SLOT | typeof DETAILS_SLOT>(locale, key, {
    project: PROJECT_SLOT,
    details: DETAILS_SLOT,
  }).flatMap((part) => {
    if (part === PROJECT_SLOT) return projectParts;
    if (part === DETAILS_SLOT) return [whole(details ?? "")];
    return [wholeUnits ? breakAtFirstSpace(part) : part];
  });
}

/** A platform project in words, its contract's address in short. */
export function platformProjectText(project: CataloguePlatformProject): string {
  return platformProjectParts(project, (short) => short).join("");
}

/** The work's rights record names no holder: In Copyright with no terms and no copyright line. */
export function rightsHolderUnnamed(
  work: Pick<CatalogueWork, "rights" | "copyright">
): boolean {
  return (
    work.rights?.status === "in_copyright" &&
    (work.rights.terms ?? "").trim() === "" &&
    (work.copyright ?? "").trim() === ""
  );
}

/** A calendar day, alone or at the start of an ISO instant. */
const ISO_DATE = /^\d{4}-\d{2}-\d{2}(?:T|$)/u;

/** An ISO date as "2 August 2026"; any other recorded date as written. */
export function formatCatalogueDate(date: string): string {
  return ISO_DATE.test(date) ? (museumDate(date) ?? date) : date;
}

/** An https address, or null: a recorded link is never a script or a local path. */
export function safeHttpsUrl(url: string | null): string | null {
  if (url === null) return null;
  try {
    return new URL(url).protocol === "https:" ? url : null;
  } catch {
    return null;
  }
}

/**
 * What the work page plays without the browser's check, in the order the
 * page chooses its media: `video` for a video, `html` for an HTML work, a
 * generator or a live view. Null when the page shows only stills, which the
 * browser checks against their record before showing them.
 * @api
 */
export function uncheckedMediaOf(
  work: Pick<CatalogueWork, "playable" | "liveView">
): "video" | "html" | null {
  if (work.playable?.kind === "video") return "video";
  if (work.playable?.kind === "html") return "html";
  return liveFrameUrl(safeHttpsUrl(work.liveView)) === null ? null : "html";
}

/** The Record block's line on how the work's media is shown, when it is not a still alone. */
export function mediaCheckText(
  work: Pick<CatalogueWork, "playable" | "liveView">
): string | null {
  const kind = uncheckedMediaOf(work);
  if (kind === null) return null;
  return t(
    sourceLocale,
    kind === "video"
      ? "museum.catalogue.work.record.mediaVideo"
      : "museum.catalogue.work.record.mediaHtml"
  );
}

/** A phrase as a sentence's body: trimmed, without a final full stop. */
function bare(text: string): string {
  return text.trim().replace(/[.\s]+$/u, "");
}

/** The first clause of a medium, for a sentence that must stay short. */
function shortMedium(medium: string): string {
  return bare(medium.split(";")[0] ?? medium);
}

/** A phrase that opens a sentence, its first letter in upper case. */
function sentenceStart(text: string): string {
  return text.charAt(0).toLocaleUpperCase(sourceLocale) + text.slice(1);
}

function clampText(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  const space = cut.lastIndexOf(" ");
  return `${(space > max / 2 ? cut.slice(0, space) : cut).replace(/[\s,;:.]+$/u, "")}…`;
}

export interface DescriptionPart {
  readonly text: string;
  /** Where the part sits in the description; lower comes first. */
  readonly position: number;
}

/**
 * A description of at most `max` characters: the required sentence, then
 * the optional ones in priority order while they fit, printed in position
 * order.
 */
export function fitDescription(
  required: DescriptionPart,
  optional: readonly DescriptionPart[],
  max: number = DESCRIPTION_MAX
): string {
  const chosen: DescriptionPart[] = [
    { ...required, text: clampText(required.text, max) },
  ];
  const length = (parts: readonly DescriptionPart[]) =>
    parts.reduce((sum, part) => sum + part.text.length, 0) + parts.length - 1;
  for (const part of optional) {
    if (length([...chosen, part]) <= max) chosen.push(part);
  }
  return chosen
    .sort((left, right) => left.position - right.position)
    .map((part) => part.text)
    .join(" ");
}

function identitySentence(
  work: Pick<CatalogueWork, "artists" | "title" | "date">
): string {
  const artists = artistNames(work);
  const title = bare(work.title) || work.title;
  if (artists !== null && work.date !== null) {
    return t(sourceLocale, "museum.catalogue.work.description.identity", {
      title,
      artists,
      date: work.date,
    });
  }
  if (artists !== null) {
    return t(sourceLocale, "museum.catalogue.work.description.identityNoDate", {
      title,
      artists,
    });
  }
  return work.date === null
    ? t(sourceLocale, "museum.catalogue.work.description.identityTitleOnly", {
        title,
      })
    : t(sourceLocale, "museum.catalogue.work.description.identityNoArtist", {
        title,
        date: work.date,
      });
}

const HOLDING_KEYS = {
  inCollection: "museum.catalogue.work.description.inCollection",
  coming: "museum.catalogue.work.description.coming",
  proposed: "museum.catalogue.work.description.proposed",
} as const;

/**
 * The meta description of a work page: what it is, who made it, when, in
 * what medium, and how the Museum holds it, within 160 characters.
 */
export function workDescription(
  work: Pick<
    CatalogueWork,
    | "artists"
    | "title"
    | "date"
    | "medium"
    | "status"
    | "creditLine"
    | "acquisition"
  >
): string {
  const holding = t(
    sourceLocale,
    work.status === null
      ? "museum.catalogue.work.description.catalogued"
      : HOLDING_KEYS[work.status]
  );
  // Priority order: how the Museum holds it, the medium, the credit line,
  // then the acquisition it belongs to, each while it fits.
  const optional: DescriptionPart[] = [{ text: holding, position: 2 }];
  if (work.medium !== null && shortMedium(work.medium) !== "") {
    optional.push({
      text: t(sourceLocale, "museum.catalogue.work.description.medium", {
        medium: sentenceStart(shortMedium(work.medium)),
      }),
      position: 1,
    });
  }
  if (work.creditLine !== null && bare(work.creditLine) !== "") {
    optional.push({
      text: t(sourceLocale, "museum.catalogue.work.description.creditLine", {
        creditLine: bare(work.creditLine),
      }),
      position: 3,
    });
  }
  if (work.acquisition !== null) {
    optional.push({
      text: t(sourceLocale, "museum.catalogue.work.description.acquisition", {
        acquisition: bare(work.acquisition.label),
      }),
      position: 4,
    });
  }
  return fitDescription(
    { text: identitySentence(work), position: 0 },
    optional
  );
}

/** A creator as schema.org names one: a Person or an Organization. */
export function creatorNode(
  link: CatalogueLink,
  record: CatalogueArtist | null
): Record<string, unknown> {
  const organization =
    record?.isOrganization ??
    slugAfter(link.href, ORGANIZATION_PREFIX) !== null;
  return {
    "@type": organization ? "Organization" : "Person",
    name: record?.name ?? link.label,
    url: canonicalUrl(record?.href ?? link.href),
  };
}

function compact(input: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(input).filter(
      ([, value]) =>
        value !== null &&
        value !== undefined &&
        !(Array.isArray(value) && value.length === 0)
    )
  );
}

export { compact as compactJsonLd };

/** The work as a schema.org VisualArtwork. */
export function workJsonLd(
  work: CatalogueWork,
  lookup: ArtistLookup
): Record<string, unknown> {
  return compact({
    "@context": "https://schema.org",
    "@type": "VisualArtwork",
    name: work.title,
    url: canonicalUrl(museumRoutes.work(work.id)),
    creator: work.artists.map((link) =>
      creatorNode(link, artistRecordFor(lookup, link))
    ),
    image: largestImageUrl(work.image),
    dateCreated: work.date,
    artMedium: work.medium,
    identifier: work.objectNumber,
    creditText: work.creditLine,
    copyrightNotice: work.copyright,
    isPartOf: partOf(work),
  });
}

/**
 * What the work is part of: its acquisition, else the Museum's Collection
 * when its status says it is in the Collection. A work coming, proposed or
 * with no status recorded is not part of the Collection.
 */
function partOf(work: CatalogueWork): Record<string, unknown> | null {
  if (work.acquisition !== null) {
    return {
      "@type": "Collection",
      name: work.acquisition.label,
      url: canonicalUrl(work.acquisition.href),
    };
  }
  if (work.status !== "inCollection") return null;
  return {
    "@type": "Collection",
    name: t(sourceLocale, "museum.catalogue.collection.collectionName"),
    url: canonicalUrl(museumRoutes.collection),
  };
}
