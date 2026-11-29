import type { MessageKey } from "@/i18n/messages";
import type { Catalogue } from "@/lib/museum/catalogue/types";
import {
  acquiredCount,
  collectionArtistCount,
} from "../_home/homeModel";

interface AboutFigure {
  readonly label: MessageKey;
  readonly value: number;
}

type FigureSource = Pick<Catalogue, "counts" | "artists" | "acquisitions">;

/**
 * Each figure counts what the home page's figure of the same name counts:
 * artists with a work in the Collection, and acquisitions with a status
 * (an open call's selection is not yet an acquisition).
 */
const FIGURES: readonly {
  readonly label: MessageKey;
  readonly value: (catalogue: FigureSource) => number;
}[] = [
  {
    label: "museum.catalogue.about.count.inCollection",
    value: (catalogue) => catalogue.counts.worksInCollection,
  },
  {
    label: "museum.catalogue.about.count.coming",
    value: (catalogue) => catalogue.counts.worksComing,
  },
  {
    label: "museum.catalogue.about.count.artists",
    value: (catalogue) => collectionArtistCount(catalogue.artists),
  },
  {
    label: "museum.catalogue.about.count.acquisitions",
    value: (catalogue) => acquiredCount(catalogue.acquisitions),
  },
  {
    label: "museum.catalogue.about.count.decisions",
    value: (catalogue) => catalogue.counts.decisions,
  },
];

/** The Museum's counts worth showing: each only when the records hold some. */
export function aboutFigures(catalogue: FigureSource): AboutFigure[] {
  return FIGURES.flatMap(({ label, value: count }) => {
    const value = count(catalogue);
    return Number.isFinite(value) && value > 0 ? [{ label, value }] : [];
  });
}
