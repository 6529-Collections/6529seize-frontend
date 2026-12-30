import {
  museumText,
  museumInteger,
} from "@/components/museum/catalogue/museumText";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Breadcrumbs } from "@/components/museum/catalogue/Breadcrumbs";
import { museumMetadata } from "@/components/museum/catalogue/metadata";
import {
  FOCUS_RING,
  QUIET_BUTTON,
  TEXT_LINK,
} from "@/components/museum/catalogue/styles";
import { WorkCard } from "@/components/museum/catalogue/WorkCard";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t, type MessageKey } from "@/i18n/messages";
import { museumRoutes } from "@/lib/museum/catalogue/routes";
import { getCatalogue } from "@/lib/museum/catalogue/runtime.server";
import { CatalogueUnavailable, WorkGrid } from "../works/_components/WorkParts";
import {
  CollectionFilterForm,
  CollectionCount,
} from "./_components/CollectionFilterForm";
import {
  activeFilterCount,
  COLLECTION_FILTER_KEYS,
  collectionFilters,
  collectionWorks,
  filterWorks,
  hasActiveFilters,
  hasUnavailableFilter,
  parseCollectionQuery,
  queryKey,
  type CollectionFilter,
  type CollectionFilterKey,
  type CollectionQuery,
  type CollectionSearchParams,
} from "./_lib/collectionFilters";

const locale = DEFAULT_LOCALE;

export const metadata: Metadata = museumMetadata({
  title: t(locale, "museum.catalogue.collection.title"),
  description: t(locale, "museum.catalogue.collection.description"),
  path: museumRoutes.collection,
});

const FILTER_COPY: Readonly<
  Record<
    CollectionFilterKey,
    { readonly label: MessageKey; readonly all: MessageKey }
  >
> = {
  artist: {
    label: "museum.catalogue.collection.filter.artist",
    all: "museum.catalogue.collection.filter.artistAll",
  },
  series: {
    label: "museum.catalogue.collection.filter.series",
    all: "museum.catalogue.collection.filter.seriesAll",
  },
  acquisition: {
    label: "museum.catalogue.collection.filter.acquisition",
    all: "museum.catalogue.collection.filter.acquisitionAll",
  },
  medium: {
    label: "museum.catalogue.collection.filter.medium",
    all: "museum.catalogue.collection.filter.mediumAll",
  },
  date: {
    label: "museum.catalogue.collection.filter.date",
    all: "museum.catalogue.collection.filter.dateAll",
  },
};

const FIELD_FOCUS =
  "focus:tw-border-primary-400 focus:tw-outline-none focus:tw-ring-2 focus:tw-ring-primary-400";

function FilterSelect({
  filter,
  value,
}: Readonly<{ filter: CollectionFilter; value: string | null }>) {
  const id = `collection-filter-${filter.key}`;
  const copy = FILTER_COPY[filter.key];
  return (
    <div className="tw-flex tw-min-w-0 tw-flex-col tw-gap-1.5">
      <label
        htmlFor={id}
        className="tw-text-sm tw-font-medium tw-text-iron-300"
      >
        {museumText(copy.label)}
      </label>
      <select
        // Screenshot tools restyle form controls before hydration (a
        // hidden caret); their attributes are not the page's to match.
        suppressHydrationWarning
        id={id}
        name={filter.key}
        defaultValue={value ?? ""}
        className={`tw-block tw-min-h-11 tw-w-full tw-min-w-0 tw-rounded-md tw-border tw-border-solid tw-border-iron-700 tw-bg-iron-950 tw-py-2 tw-pl-3 tw-pr-10 tw-text-sm tw-text-iron-100 [color-scheme:dark] ${FIELD_FOCUS}`}
      >
        <option value="">{museumText(copy.all)}</option>
        {filter.options.map((option) => (
          <option key={option.value} value={option.value}>
            {filter.key === "date" && /^\d{4}s$/u.test(option.value)
              ? museumText("museum.catalogue.collection.filter.decade", {
                  decade: option.value.slice(0, -1),
                })
              : option.label}
          </option>
        ))}
      </select>
    </div>
  );
}

function Filters({
  filters,
  coming,
  query,
}: Readonly<{
  filters: readonly CollectionFilter[];
  coming: boolean;
  query: CollectionQuery;
}>) {
  const active = activeFilterCount(query);
  // A value chosen by link for a filter the form doesn't show stays chosen.
  const kept = COLLECTION_FILTER_KEYS.filter(
    (key) =>
      query[key] !== null && !filters.some((filter) => filter.key === key)
  );
  return (
    <CollectionFilterForm
      key={queryKey(query)}
      action={museumRoutes.collection}
      summary={
        active === 0
          ? museumText("museum.catalogue.collection.filters.toggle")
          : museumText("museum.catalogue.collection.filters.toggleActive", {
              count: museumInteger(active),
            })
      }
      className="tw-mb-8 tw-border-x-0 tw-border-b tw-border-t-0 tw-border-solid tw-border-iron-800 tw-pb-6 sm:tw-pb-8"
    >
      {kept.map((key) => (
        <input key={key} type="hidden" name={key} value={query[key] ?? ""} />
      ))}
      {filters.length === 0 ? null : (
        <div className="tw-grid tw-grid-cols-[repeat(auto-fill,minmax(min(100%,14rem),1fr))] tw-gap-4">
          {filters.map((filter) => (
            <FilterSelect
              key={filter.key}
              filter={filter}
              value={query[filter.key]}
            />
          ))}
        </div>
      )}
      <div className="tw-mt-5 tw-flex tw-flex-wrap tw-items-center tw-gap-x-6 tw-gap-y-3">
        {coming ? (
          <label className="tw-inline-flex tw-min-h-11 tw-cursor-pointer tw-items-center tw-gap-3 tw-text-sm tw-text-iron-200">
            <input
              // Screenshot tools restyle form controls before hydration (a
              // hidden caret); their attributes are not the page's to match.
              suppressHydrationWarning
              type="checkbox"
              name="coming"
              value="1"
              defaultChecked={query.coming}
              className="tw-h-5 tw-w-5 tw-shrink-0 tw-rounded tw-border-solid tw-border-iron-500 tw-bg-iron-950 tw-text-primary-500 focus:tw-ring-2 focus:tw-ring-primary-400 focus:tw-ring-offset-black"
            />
            {museumText("museum.catalogue.collection.filter.coming")}
          </label>
        ) : null}
        <button type="submit" className={QUIET_BUTTON}>
          {museumText("museum.catalogue.collection.filters.submit")}
        </button>
        {hasActiveFilters(query) ? (
          <Link
            href={museumRoutes.collection}
            scroll={false}
            className={`hover:tw-text-primary-200 tw-inline-flex tw-min-h-11 tw-items-center tw-text-sm tw-text-primary-300 tw-no-underline hover:tw-underline ${FOCUS_RING}`}
          >
            {museumText("museum.catalogue.collection.allWorks")}
          </Link>
        ) : null}
      </div>
    </CollectionFilterForm>
  );
}

export default async function MuseumCollectionPage({
  searchParams,
}: Readonly<{ searchParams: Promise<CollectionSearchParams> }>) {
  await connection();
  const state = await getCatalogue();
  if (state.status !== "ready") {
    return <CatalogueUnavailable retryHref={museumRoutes.collection} />;
  }
  const works = collectionWorks(state.catalogue.works);
  const available = collectionFilters(works);
  const params = await searchParams;
  const query = parseCollectionQuery(params, available);
  // A filter value the Collection does not offer matches no work.
  const unavailable = hasUnavailableFilter(params, query);
  const filtered = unavailable || hasActiveFilters(query);
  const shown = unavailable ? [] : filterWorks(works, query);
  const title = museumText("museum.catalogue.collection.title");

  return (
    <div className="tw-min-w-0">
      <Breadcrumbs
        items={[
          {
            labelKey: "museum.catalogue.shell.name",
            href: museumRoutes.home,
          },
          {
            labelKey: "museum.catalogue.collection.title",
            href: museumRoutes.collection,
          },
        ]}
      />
      <h1 className="tw-m-0 tw-mb-8 tw-break-words tw-text-3xl tw-font-semibold tw-leading-tight tw-tracking-tight tw-text-iron-50 sm:tw-text-5xl">
        {title}
      </h1>
      {available.filters.length === 0 && !available.coming ? null : (
        <Filters
          filters={available.filters}
          coming={available.coming}
          query={query}
        />
      )}
      <p
        role="status"
        className="tw-m-0 tw-mb-6 tw-text-sm tw-leading-6 tw-text-iron-400"
      >
        <CollectionCount
          shown={shown.length}
          total={works.length}
          filtered={filtered}
        />
      </p>
      {shown.length === 0 && filtered ? (
        <p className="tw-m-0 tw-text-base tw-leading-7 tw-text-iron-200">
          {museumText(
            unavailable
              ? "museum.catalogue.collection.emptyUnavailable"
              : "museum.catalogue.collection.empty"
          )}{" "}
          <Link href={museumRoutes.collection} className={TEXT_LINK}>
            {museumText("museum.catalogue.collection.allWorks")}
          </Link>
        </p>
      ) : null}
      {shown.length === 0 ? null : (
        <WorkGrid>
          {shown.map((work, index) => (
            <li key={work.id} className="tw-min-w-0">
              <WorkCard
                work={work}
                showPath
                headingLevel={2}
                priority={index < 4}
              />
            </li>
          ))}
        </WorkGrid>
      )}
    </div>
  );
}
