import type { Catalogue } from "@/lib/museum/catalogue/types";
import { acquiredCount, collectionArtistCount } from "../_home/homeModel";

type FigureSource = Pick<Catalogue, "counts" | "artists" | "acquisitions">;

/** The figures "The Collection today" gives in one sentence. */
export interface CollectionToday {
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
    artists: collectionArtistCount(catalogue.artists),
    acquisitions: acquiredCount(catalogue.acquisitions),
    decisions: catalogue.counts.decisions,
  };
}
