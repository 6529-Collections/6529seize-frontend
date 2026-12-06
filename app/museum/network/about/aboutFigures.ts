import type { Catalogue } from "@/lib/museum/catalogue/types";
import { acquiredCount, collectionArtists } from "../_home/homeModel";

type FigureSource = Pick<Catalogue, "counts" | "artists" | "acquisitions">;

/** The figures "The Collection today" gives in one sentence. */
interface CollectionToday {
  readonly works: number;
  readonly coming: number;
  readonly artists: number;
  readonly acquisitions: number;
  readonly decisions: number;
}

/** Live counts from the registry, each counted as the home page counts it. */
export function collectionToday(catalogue: FigureSource): CollectionToday {
  return {
    works: catalogue.counts.worksInCollection,
    coming: catalogue.counts.worksComing,
    // People with a work in the Collection or coming, as the Artists page lists them.
    artists: collectionArtists(catalogue.artists).filter(
      (artist) => !artist.isOrganization
    ).length,
    acquisitions: acquiredCount(catalogue.acquisitions),
    decisions: catalogue.counts.decisions,
  };
}
