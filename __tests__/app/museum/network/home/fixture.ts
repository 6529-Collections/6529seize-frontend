import type {
  AcquisitionPath,
  Catalogue,
  CatalogueAcquisition,
  CatalogueArtist,
  CatalogueDecision,
  CatalogueImage,
  CataloguePlayable,
  CataloguePublicHolding,
  CatalogueStatus,
  CatalogueWork,
  DecisionOutcome,
  Funding,
} from "@/lib/museum/catalogue/types";

/** Small hand-built Catalogue-shaped records for the home page's tests. */

/** A landscape image the hero can show: 3:2, 2,400 pixels wide at most. */
export function heroImage(key: string, aspectRatio = 1.5): CatalogueImage {
  return {
    key,
    altText: `Photograph ${key}`,
    derivatives: [640, 1280, 2400].map((width) => ({
      width,
      height: Math.round(width / aspectRatio),
      cid: `bafkrei${key}${width}`,
      sha256: "00".repeat(32),
      byteSize: width * 100,
    })),
    aspectRatio,
  };
}

export const IMAGE: CatalogueImage = {
  key: "image",
  altText: "Black-and-white photograph of a street at dusk",
  derivatives: [
    {
      width: 640,
      height: 480,
      cid: "bafkreiexample",
      sha256: "00".repeat(32),
      byteSize: 1024,
    },
  ],
  aspectRatio: 4 / 3,
};

export function work(
  id: string,
  options: {
    readonly title?: string;
    readonly artists?: readonly string[];
    readonly date?: string | null;
    readonly status?: CatalogueStatus | null;
    readonly image?: CatalogueImage | null;
    readonly copyright?: string | null;
    readonly creditLine?: string | null;
    readonly playable?: CataloguePlayable | null;
    readonly liveView?: string | null;
    readonly acquisition?: string | null;
  } = {}
): CatalogueWork {
  return {
    id,
    href: `/museum/network/works/${id}`,
    title: options.title ?? `Work ${id}`,
    artists: (options.artists ?? []).map((name) => ({
      label: name,
      href: `/museum/network/artists/${name.toLowerCase().replaceAll(" ", "-")}`,
    })),
    date: options.date ?? null,
    status: options.status === undefined ? "inCollection" : options.status,
    image: options.image === undefined ? IMAGE : options.image,
    creditLine: options.creditLine ?? null,
    copyright: options.copyright ?? null,
    playable: options.playable ?? null,
    liveView: options.liveView ?? null,
    acquisition:
      options.acquisition === undefined || options.acquisition === null
        ? null
        : {
            label: options.acquisition,
            href: `/museum/network/acquisitions/${options.acquisition}`,
          },
  } as unknown as CatalogueWork;
}

/** A holding: "Institution" or "Institution: Work", cited at an https source. */
export function holding(label: string): CataloguePublicHolding {
  const split = label.indexOf(": ");
  const institution = split === -1 ? label : label.slice(0, split);
  const work = split === -1 ? null : label.slice(split + 2);
  const slug = encodeURIComponent(label.toLowerCase().replaceAll(" ", "-"));
  return { institution, work, href: `https://example.org/${slug}` };
}

/** An artist; by default with one work in the Collection. */
export function artist(
  name: string,
  publicCollections: readonly string[] = [],
  options: {
    readonly isOrganization?: boolean;
    readonly works?: readonly CatalogueWork[];
  } = {}
): CatalogueArtist {
  const slug = name.toLowerCase().replaceAll(" ", "-");
  const isOrganization = options.isOrganization ?? false;
  return {
    slug,
    href: isOrganization
      ? `/museum/network/organizations/${slug}`
      : `/museum/network/artists/${slug}`,
    name,
    isOrganization,
    publicCollections: publicCollections.map(holding),
    works: options.works ?? [work(`${slug}-work`)],
  } as unknown as CatalogueArtist;
}

export function acquisition(
  slug: string,
  path: AcquisitionPath | null,
  works: readonly CatalogueWork[],
  options: {
    readonly decisions?: readonly CatalogueDecision[];
    /** How the 6529 Network decided on it, as the catalogue reads its works' path lines. */
    readonly networkApproval?: CatalogueAcquisition["networkApproval"];
    readonly funding?: Partial<Funding> | null;
    readonly status?: CatalogueStatus | null;
  } = {}
): CatalogueAcquisition {
  return {
    slug,
    href: `/museum/network/acquisitions/${slug}`,
    title: `Acquisition ${slug}`,
    status: options.status === undefined ? "inCollection" : options.status,
    path,
    source: null,
    decisions: (options.decisions ?? []).map((decision) => ({
      label: decision.title,
      href: decision.href,
    })),
    networkApproval: options.networkApproval ?? null,
    funding:
      options.funding === undefined || options.funding === null
        ? null
        : {
            contributors: null,
            totalWei: null,
            priceWei: null,
            funders: [],
            fundedWei: null,
            memeCard: null,
            ...options.funding,
          },
    works,
  } as unknown as CatalogueAcquisition;
}

export function decision(
  id: string,
  options: {
    readonly title?: string;
    readonly date?: string | null;
    readonly outcome?: DecisionOutcome | null;
    readonly voters?: number | null;
    readonly decidedBy?: CatalogueDecision["decidedBy"];
  } = {}
): CatalogueDecision {
  return {
    id,
    href: `/museum/network/decisions/${id}`,
    title: options.title ?? `Decision ${id}`,
    type: "giftAcceptance",
    decidedBy: options.decidedBy,
    outcome: options.outcome ?? "adopted",
    date: options.date ?? null,
    voters: options.voters ?? null,
  } as unknown as CatalogueDecision;
}

export function catalogue(parts: Partial<Catalogue>): Catalogue {
  return {
    works: [],
    artists: [],
    acquisitions: [],
    decisions: [],
    ...parts,
  } as unknown as Catalogue;
}
