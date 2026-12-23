import "@/i18n/namespaces/museum-catalogue";
import { compareLocalized, formatInteger, formatList } from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import type { MessageKey } from "@/i18n/messages/en-US.complete";
import type {
  Catalogue,
  CatalogueArtist,
  CatalogueLink,
  CataloguePublicHolding,
  CatalogueWork,
} from "@/lib/museum/catalogue/types";
import { canonicalUrl } from "@/lib/structured-data/utils";

/** Meta descriptions run to 160 characters and should reach 110. */
export const DESCRIPTION_MAX = 160;
const DESCRIPTION_MIN = 110;

/** The section an index entry files under: a capital A to Z, or "#". */
export function letterOf(name: string): string {
  const first = name
    .trim()
    .normalize("NFD")
    .replaceAll(/\p{M}/gu, "")
    .charAt(0)
    .toUpperCase();
  return /^[A-Z]$/u.test(first) ? first : "#";
}

function sortByName<Item extends { readonly name: string }>(
  locale: SupportedLocale,
  items: readonly Item[]
): Item[] {
  return [...items].sort(
    (left, right) =>
      compareLocalized(locale, left.name, right.name) ||
      left.name.localeCompare(right.name)
  );
}

interface LetterGroup {
  readonly letter: string;
  readonly artists: readonly CatalogueArtist[];
}

/** Artists (not organizations) from A to Z, filed by letter; "#" comes last. */
export function groupArtistsByLetter(
  locale: SupportedLocale,
  artists: readonly CatalogueArtist[]
): LetterGroup[] {
  const groups = new Map<string, CatalogueArtist[]>();
  for (const artist of sortByName(
    locale,
    artists.filter((item) => !item.isOrganization)
  )) {
    const letter = letterOf(artist.name);
    const group = groups.get(letter);
    if (group === undefined) groups.set(letter, [artist]);
    else group.push(artist);
  }
  return [...groups.entries()]
    .sort(([left], [right]) => {
      if (left === right) return 0;
      if (left === "#") return 1;
      if (right === "#") return -1;
      return left < right ? -1 : 1;
    })
    .map(([letter, items]) => ({ letter, artists: items }));
}

export function organizationsOf(
  locale: SupportedLocale,
  artists: readonly CatalogueArtist[]
): CatalogueArtist[] {
  return sortByName(
    locale,
    artists.filter((item) => item.isOrganization)
  );
}

interface WorkGroups {
  /** In the Collection, or with no status recorded. */
  readonly main: readonly CatalogueWork[];
  readonly coming: readonly CatalogueWork[];
  readonly proposed: readonly CatalogueWork[];
  /** Works no accession or authorizing decision names (an open call's selections). */
  readonly other: readonly CatalogueWork[];
}

/** Works split by status, each group in the order the catalogue gives. */
export function groupWorksByStatus(
  works: readonly CatalogueWork[]
): WorkGroups {
  return {
    main: works.filter((work) => work.status === "inCollection"),
    coming: works.filter((work) => work.status === "coming"),
    proposed: works.filter((work) => work.status === "proposed"),
    other: works.filter((work) => work.status === null),
  };
}

interface Holdings {
  /** Works in the Collection. */
  readonly held: number;
  readonly coming: number;
}

export function holdingsOf(artist: CatalogueArtist): Holdings {
  return {
    held: artist.works.filter((work) => work.status === "inCollection").length,
    coming: artist.works.filter((work) => work.status === "coming").length,
  };
}

/** "3 works · 1 coming" for an index entry; empty when nothing is recorded. */
export function holdingsLine(
  locale: SupportedLocale,
  holdings: Holdings
): string {
  const parts: string[] = [];
  if (holdings.held === 1) {
    parts.push(t(locale, "museum.catalogue.artists.worksCountOne"));
  } else if (holdings.held > 1) {
    parts.push(
      t(locale, "museum.catalogue.artists.worksCount", {
        count: formatInteger(locale, holdings.held),
      })
    );
  }
  if (holdings.coming > 0) {
    parts.push(
      t(locale, "museum.catalogue.artists.comingCount", {
        count: formatInteger(locale, holdings.coming),
      })
    );
  }
  return parts.join(" · ");
}

/**
 * Picks the fullest text that fits 160 characters: each candidate adds
 * detail, and a closing sentence is added when the result is short.
 */
export function fitDescription(
  candidates: readonly string[],
  tail = ""
): string {
  const fitting = candidates.filter(
    (candidate) => candidate.length <= DESCRIPTION_MAX
  );
  const best =
    fitting.at(-1) ??
    candidates.reduce((shortest, candidate) =>
      candidate.length < shortest.length ? candidate : shortest
    );
  if (best.length < DESCRIPTION_MIN && tail !== "") {
    const longer = `${best} ${tail}`;
    if (longer.length <= DESCRIPTION_MAX) return longer;
  }
  return best;
}

interface DescriptionKeys {
  readonly works: MessageKey;
  readonly worksOne: MessageKey;
  readonly coming: MessageKey;
  readonly comingOne: MessageKey;
  readonly none: MessageKey;
}

const ARTIST_DESCRIPTION: DescriptionKeys = {
  works: "museum.catalogue.artists.desc.works",
  worksOne: "museum.catalogue.artists.desc.worksOne",
  coming: "museum.catalogue.artists.desc.coming",
  comingOne: "museum.catalogue.artists.desc.comingOne",
  none: "museum.catalogue.artists.desc.none",
};

const ORGANIZATION_DESCRIPTION: DescriptionKeys = {
  works: "museum.catalogue.organization.desc.works",
  worksOne: "museum.catalogue.organization.desc.worksOne",
  coming: "museum.catalogue.organization.desc.coming",
  comingOne: "museum.catalogue.organization.desc.comingOne",
  none: "museum.catalogue.organization.desc.none",
};

/** "N works by X in the 6529 Network Museum, including Y." */
export function artistDescription(
  locale: SupportedLocale,
  artist: CatalogueArtist
): string {
  const keys = artist.isOrganization
    ? ORGANIZATION_DESCRIPTION
    : ARTIST_DESCRIPTION;
  const { main, coming } = groupWorksByStatus(artist.works);
  const lead =
    artist.nationalityAndDates === null
      ? ""
      : `${t(locale, "museum.catalogue.artists.desc.lead", {
          name: artist.name,
          dates: artist.nationalityAndDates,
        })} `;
  const isMain = main.length > 0;
  const works = isMain ? main : coming;

  if (works.length === 0) {
    return fitDescription([t(locale, keys.none, { name: artist.name })]);
  }
  const [first] = works;
  if (works.length === 1 && first !== undefined) {
    const sentence = t(locale, isMain ? keys.worksOne : keys.comingOne, {
      name: artist.name,
      title: first.title,
    });
    return fitDescription([sentence, `${lead}${sentence}`]);
  }
  const titles = works.slice(0, 3).map((work) => work.title);
  const sentences = titles.map((_, index) =>
    t(locale, isMain ? keys.works : keys.coming, {
      count: formatInteger(locale, works.length),
      name: artist.name,
      titles: formatList(locale, titles.slice(0, index + 1)),
    })
  );
  // The dates matter more than a third title: candidates with the lead last.
  return fitDescription([
    ...sentences,
    ...sentences.map((sentence) => `${lead}${sentence}`),
  ]);
}

/** schema.org Person or Organization for an artist page. */
export function artistJsonLd(artist: CatalogueArtist): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": artist.isOrganization ? "Organization" : "Person",
    name: artist.name,
    url: canonicalUrl(artist.href),
  };
}

/** Public holdings A to Z by institution, then by work. */
export function sortHoldings(
  locale: SupportedLocale,
  holdings: readonly CataloguePublicHolding[]
): CataloguePublicHolding[] {
  return [...holdings].sort(
    (left, right) =>
      compareLocalized(locale, left.institution, right.institution) ||
      compareLocalized(locale, left.work ?? "", right.work ?? "")
  );
}

function uniqueLinks(links: readonly CatalogueLink[]): CatalogueLink[] {
  const seen = new Set<string>();
  return links.filter((link) => {
    if (seen.has(link.href)) return false;
    seen.add(link.href);
    return true;
  });
}

interface OrganizationHoldings {
  readonly works: readonly CatalogueWork[];
  /** `linked`: the organization's records link the works; `credited`: their credit lines name it. */
  readonly basis: "linked" | "credited";
  /** The artists who made those works, A to Z. */
  readonly artists: readonly CatalogueLink[];
  readonly acquisitions: readonly CatalogueLink[];
}

/** Whether a copyright or credit line names the organization as a whole word or phrase. */
function credits(text: string | null, name: string): boolean {
  const wanted = name.trim().toLocaleLowerCase("en-US");
  if (text === null || wanted === "") return false;
  const line = text.toLocaleLowerCase("en-US");
  let at = line.indexOf(wanted);
  while (at !== -1) {
    const before = at === 0 ? "" : line.charAt(at - 1);
    const after = line.charAt(at + wanted.length);
    if (!/[\p{L}\p{N}]/u.test(before) && !/[\p{L}\p{N}]/u.test(after))
      return true;
    at = line.indexOf(wanted, at + 1);
  }
  return false;
}

/**
 * What an organization's page shows of the Collection: the works its records
 * link, or, when they link none, the works whose copyright or credit line
 * names it; with the artists who made them and the acquisitions that brought
 * them. `basis` says which, so the page can title the list.
 */
export function organizationHoldings(
  locale: SupportedLocale,
  catalogue: Pick<Catalogue, "works">,
  organization: CatalogueArtist
): OrganizationHoldings {
  // Linked works first. A photo agency's photographs are often linked to their
  // photographers only, so without links the page lists the works whose
  // copyright or credit line names the organization, under a heading that
  // says so: a credit line links nothing, and two organizations can share a
  // name.
  const basis: OrganizationHoldings["basis"] =
    organization.works.length > 0 ? "linked" : "credited";
  const works =
    basis === "linked"
      ? organization.works
      : catalogue.works.filter(
          (work) =>
            credits(work.copyright, organization.name) ||
            credits(work.creditLine, organization.name)
        );
  const artists = uniqueLinks(works.flatMap((work) => work.artists)).filter(
    (link) => link.href !== organization.href
  );
  const acquisitions = uniqueLinks(
    works.flatMap((work) =>
      work.acquisition === null ? [] : [work.acquisition]
    )
  );
  return {
    works,
    basis,
    artists: [...artists].sort((left, right) =>
      compareLocalized(locale, left.label, right.label)
    ),
    acquisitions,
  };
}
