import { museumRoutes } from "@/lib/museum/catalogue/routes";
import type { Catalogue } from "@/lib/museum/catalogue/types";

/** Resolves a link target in a text to a Museum page, or null. */
export type TextLinkResolver = (target: string) => string | null;

type LinkCatalogue = Pick<
  Catalogue,
  | "hrefForPath"
  | "hrefForSourceFile"
  | "workById"
  | "artistBySlug"
  | "organizationBySlug"
  | "acquisitionBySlug"
  | "seriesBySlug"
  | "decisionById"
  | "policyBySlug"
  | "essayBySlug"
  | "aboutTextBySlug"
>;

const INDEX_ROUTES: ReadonlySet<string> = new Set([
  museumRoutes.home,
  museumRoutes.collection,
  museumRoutes.artists,
  museumRoutes.acquisitions,
  museumRoutes.decisions,
  museumRoutes.essays,
  museumRoutes.about,
  museumRoutes.search,
]);

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/** The page a current kind address shows, when the catalogue has it. */
function currentPage(catalogue: LinkCatalogue, path: string): string | null {
  if (INDEX_ROUTES.has(path)) return path;
  const match = /^\/museum\/network\/([a-z]+)\/([^/]+)$/u.exec(path);
  if (match === null) return null;
  const [, kind = "", rawSegment = ""] = match;
  const segment = safeDecode(rawSegment);
  const lookups: Readonly<Record<string, (value: string) => unknown>> = {
    works: (value) => catalogue.workById(value),
    artists: (value) => catalogue.artistBySlug(value),
    organizations: (value) => catalogue.organizationBySlug(value),
    acquisitions: (value) => catalogue.acquisitionBySlug(value),
    series: (value) => catalogue.seriesBySlug(value),
    decisions: (value) => catalogue.decisionById(value),
    policies: (value) => catalogue.policyBySlug(value),
    essays: (value) => catalogue.essayBySlug(value),
    about: (value) => catalogue.aboutTextBySlug(value),
  };
  const lookup = lookups[kind];
  return lookup !== undefined && lookup(segment) !== null ? path : null;
}

/** The page part of an address, without query, fragment or trailing slash. */
function pagePath(href: string): string {
  return href.split(/[?#]/u)[0]?.replace(/\/+$/u, "") ?? "";
}

/**
 * Where a link in a verified text goes: a path in the Museum's repository
 * (`records/…/essay.md`), its GitHub address, or an old `/museum/network/…`
 * address becomes the page that shows it now; a current Museum address the
 * catalogue has stays. Any other repository file goes to its IPFS copy
 * when the release's file index lists it. A link that would land on the
 * page it sits on (`selfHref`) goes to the file's IPFS copy instead, since
 * the cited text is not shown there. Null when nothing answers: the link
 * renders as words.
 */
export function textLinkResolver(
  catalogue: LinkCatalogue,
  selfHref?: string
): TextLinkResolver {
  const self = selfHref === undefined ? null : pagePath(selfHref);
  return (target: string) => {
    const path = pagePath(target);
    if (path === "") return null;
    const page = catalogue.hrefForPath(path) ??
      (path.startsWith("/") ? currentPage(catalogue, path) : null);
    if (page !== null && pagePath(page) !== self) return page;
    if (path.startsWith("/")) return null;
    return catalogue.hrefForSourceFile(target);
  };
}
