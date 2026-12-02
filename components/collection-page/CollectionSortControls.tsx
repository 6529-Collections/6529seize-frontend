"use client";

import { getCollectionSortButtonClasses } from "./collectionSortStyles";
import type { SortDirection } from "@/entities/ISort";
import CollectionSortDirection from "./CollectionSortDirection";
import type { ReactNode } from "react";

function CollectionSortButton<TSort extends string>({
  currentSort,
  sort,
  select,
  ariaLabel,
  children,
}: Readonly<{
  currentSort: TSort;
  sort: TSort;
  select: () => void;
  ariaLabel?: string | undefined;
  children?: ReactNode;
}>) {
  const isActive = currentSort === sort;

  return (
    <button
      type="button"
      onClick={select}
      aria-pressed={isActive}
      aria-label={ariaLabel}
      className={getCollectionSortButtonClasses(isActive)}
    >
      {children ?? sort}
    </button>
  );
}

export default function CollectionSortControls<TSort extends string>({
  ariaLabel,
  sortDirection,
  setSortDirection,
  currentSort,
  sortOptions,
  setSort,
  getSortLabel,
  sortByLabel = "Sort by",
  directionLegend = "Sort direction",
  ascendingLabel = "Sort ascending",
  descendingLabel = "Sort descending",
  getSortButtonAriaLabel,
  children,
}: Readonly<{
  ariaLabel: string;
  sortDirection: SortDirection | undefined;
  setSortDirection: (direction: SortDirection) => void;
  currentSort: TSort;
  sortOptions: readonly TSort[];
  setSort: (sort: TSort) => void;
  getSortLabel?: (sort: TSort) => ReactNode;
  sortByLabel?: string | undefined;
  directionLegend?: string | undefined;
  ascendingLabel?: string | undefined;
  descendingLabel?: string | undefined;
  getSortButtonAriaLabel?: (sort: TSort) => string;
  children?: ReactNode;
}>) {
  return (
    <section
      aria-label={ariaLabel}
      className="tw-mb-5 tw-border-x-0 tw-border-b tw-border-t-0 tw-border-solid tw-border-iron-800/80 tw-pb-4"
    >
      <div className="tw-flex tw-flex-col tw-gap-x-6 tw-gap-y-2 md:tw-flex-row md:tw-items-start">
        <CollectionSortDirection
          sortDirection={sortDirection}
          setSortDirection={setSortDirection}
          sortByLabel={sortByLabel}
          directionLegend={directionLegend}
          ascendingLabel={ascendingLabel}
          descendingLabel={descendingLabel}
        />
        <div className="tw-flex tw-min-w-0 tw-flex-nowrap tw-items-center tw-gap-x-3 tw-gap-y-1 tw-overflow-x-auto tw-overflow-y-hidden tw-pb-1 [-ms-overflow-style:none] [scrollbar-width:none] sm:tw-flex-wrap sm:tw-overflow-visible sm:tw-pb-0 [&::-webkit-scrollbar]:tw-hidden">
          {sortOptions.map((sortOption) => (
            <CollectionSortButton
              key={sortOption}
              currentSort={currentSort}
              sort={sortOption}
              select={() => setSort(sortOption)}
              ariaLabel={getSortButtonAriaLabel?.(sortOption)}
            >
              {getSortLabel?.(sortOption) ?? sortOption}
            </CollectionSortButton>
          ))}
          {children !== undefined && children !== null ? (
            <div className="tw-shrink-0">{children}</div>
          ) : null}
        </div>
      </div>
    </section>
  );
}
