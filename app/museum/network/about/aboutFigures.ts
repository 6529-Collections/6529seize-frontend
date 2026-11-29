import type { MessageKey } from "@/i18n/messages";
import type { CatalogueCounts } from "@/lib/museum/catalogue/types";

interface AboutFigure {
  readonly label: MessageKey;
  readonly value: number;
}

const FIGURES: readonly {
  readonly label: MessageKey;
  readonly count: keyof CatalogueCounts;
}[] = [
  {
    label: "museum.catalogue.about.count.inCollection",
    count: "worksInCollection",
  },
  { label: "museum.catalogue.about.count.coming", count: "worksComing" },
  { label: "museum.catalogue.about.count.artists", count: "artists" },
  { label: "museum.catalogue.about.count.acquisitions", count: "acquisitions" },
  { label: "museum.catalogue.about.count.decisions", count: "decisions" },
];

/** The Museum's counts worth showing: each only when the records hold some. */
export function aboutFigures(counts: CatalogueCounts): AboutFigure[] {
  return FIGURES.flatMap(({ label, count }) => {
    const value = counts[count];
    return Number.isFinite(value) && value > 0 ? [{ label, value }] : [];
  });
}
