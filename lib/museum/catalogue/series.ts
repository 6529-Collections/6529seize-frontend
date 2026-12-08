import type { CatalogueContext } from "./context";
import { seriesLinkOf, seriesSlugOf } from "./groups";
import { platformProjectOf } from "./platformProject";
import { museumProfile, nameKey, proofOf, uniqueBy } from "./recordFields";
import type { CatalogueSeries, CatalogueWork } from "./types";

/* Series. */

/** One page per series set; maps each series record's address as it goes. */
export function buildSeries(
  context: CatalogueContext,
  works: readonly CatalogueWork[]
): CatalogueSeries[] {
  const { textsFor } = context;
  return context.seriesRecords.map((record) => {
    const link = seriesLinkOf(context, record);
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
      slug: seriesSlugOf(context, record),
      href: link.href,
      title: link.label,
      artists: uniqueBy(
        seriesWorks.flatMap((work) => work.artists),
        (item) => item.href
      ),
      essay,
      works: seriesWorks,
      // From the series' own record, never from its works'.
      platformProject: platformProjectOf(
        museumProfile(record)["platform_project"]
      ),
      proof: proofOf(record),
    };
  });
}
