import type { CatalogueContext } from "./context";
import { seriesLinkOf, seriesSlugOf } from "./groups";
import { nameKey, proofOf, uniqueBy } from "./recordFields";
import type { CatalogueSeries, CatalogueWork } from "./types";

/* Series. */

/** One page per series set; maps each series record's address as it goes. */
export function buildSeries(
  context: CatalogueContext,
  works: readonly CatalogueWork[]
): CatalogueSeries[] {
  const { view, textsFor } = context;
  return context.seriesRecords.map((record) => {
    const link = seriesLinkOf(view, record);
    context.mapRoute(record, link.href);
    const seriesWorks = works.filter((work) =>
      work.series.some((item) => item.href === link.href)
    );
    const essay =
      textsFor(
        (home) =>
          home.kind === "series" &&
          nameKey(home.title).startsWith(nameKey(link.label))
      )[0] ??
      textsFor(
        (home) =>
          home.kind === "series" &&
          nameKey(home.title).includes(nameKey(link.label))
      )[0] ??
      null;
    return {
      slug: seriesSlugOf(view, record),
      href: link.href,
      title: link.label,
      artists: uniqueBy(
        seriesWorks.flatMap((work) => work.artists),
        (item) => item.href
      ),
      essay,
      works: seriesWorks,
      proof: proofOf(record),
    };
  });
}
