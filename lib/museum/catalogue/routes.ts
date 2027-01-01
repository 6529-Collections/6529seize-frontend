/** Addresses of the 6529 Network Museum, as the catalogue model fixes them. */

const MUSEUM_BASE_PATH = "/museum/network";

/**
 * The id of the section of an acquisition page that tells how its works
 * came to the Museum: the gift, purchase or acquisition story its records
 * keep.
 */
export const ACQUISITION_STORY_ID = "how-it-came";

/** That section on the acquisition page at `acquisitionHref`. */
export function acquisitionStoryHref(acquisitionHref: string): string {
  return `${acquisitionHref}#${ACQUISITION_STORY_ID}`;
}

export const museumRoutes = {
  home: MUSEUM_BASE_PATH,
  alexandria: `${MUSEUM_BASE_PATH}/alexandria`,
  collection: `${MUSEUM_BASE_PATH}/collection`,
  artists: `${MUSEUM_BASE_PATH}/artists`,
  acquisitions: `${MUSEUM_BASE_PATH}/acquisitions`,
  decisions: `${MUSEUM_BASE_PATH}/decisions`,
  essays: `${MUSEUM_BASE_PATH}/essays`,
  about: `${MUSEUM_BASE_PATH}/about`,
  /** The Museum's standards, listed on a page of their own. */
  aboutStandards: `${MUSEUM_BASE_PATH}/about/standards`,
  /** Questions about the Museum and 6529 Provenance, answered on one page. */
  faq: `${MUSEUM_BASE_PATH}/faq`,
  /** The Safe's signers as JSON, read on the server and cached. */
  aboutSigners: `${MUSEUM_BASE_PATH}/about/signers.json`,
  search: `${MUSEUM_BASE_PATH}/search`,
  work: (id: string) => `${MUSEUM_BASE_PATH}/works/${encodeURIComponent(id)}`,
  artist: (slug: string) =>
    `${MUSEUM_BASE_PATH}/artists/${encodeURIComponent(slug)}`,
  organization: (slug: string) =>
    `${MUSEUM_BASE_PATH}/organizations/${encodeURIComponent(slug)}`,
  acquisition: (slug: string) =>
    `${MUSEUM_BASE_PATH}/acquisitions/${encodeURIComponent(slug)}`,
  series: (slug: string) =>
    `${MUSEUM_BASE_PATH}/series/${encodeURIComponent(slug)}`,
  decision: (id: string) =>
    `${MUSEUM_BASE_PATH}/decisions/${encodeURIComponent(id)}`,
  policy: (slug: string) =>
    `${MUSEUM_BASE_PATH}/policies/${encodeURIComponent(slug)}`,
  essay: (slug: string) =>
    `${MUSEUM_BASE_PATH}/essays/${encodeURIComponent(slug)}`,
  aboutText: (slug: string) =>
    `${MUSEUM_BASE_PATH}/about/${encodeURIComponent(slug)}`,
  exhibition: (slug: string) =>
    `${MUSEUM_BASE_PATH}/exhibitions/${encodeURIComponent(slug)}`,
  tool: (slug: string) =>
    `${MUSEUM_BASE_PATH}/tools/${encodeURIComponent(slug)}`,
} as const;
