"use client";

import { SortDirection } from "@/entities/ISort";
import type { IconDefinition } from "@fortawesome/fontawesome-svg-core";
import {
  faChevronCircleDown,
  faChevronCircleUp,
} from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";

export default function CollectionSortDirection({
  sortDirection,
  setSortDirection,
  sortByLabel,
  directionLegend,
  ascendingLabel,
  descendingLabel,
}: Readonly<{
  sortDirection: SortDirection | undefined;
  setSortDirection: (direction: SortDirection) => void;
  sortByLabel: string;
  directionLegend: string;
  ascendingLabel: string;
  descendingLabel: string;
}>) {
  function printSortDirectionButton(
    direction: SortDirection,
    icon: IconDefinition,
    label: string
  ) {
    const isActive = sortDirection === direction;

    return (
      <button
        type="button"
        aria-label={label}
        aria-pressed={isActive}
        onClick={() => setSortDirection(direction)}
        className={`tw-m-0 tw-inline-flex tw-h-7 tw-w-6 tw-cursor-pointer tw-items-center tw-justify-center tw-rounded-full tw-border-0 tw-bg-transparent tw-p-0 tw-transition tw-duration-200 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-400 motion-reduce:tw-transition-none ${
          isActive
            ? "tw-bg-white/[0.06] tw-text-white"
            : "tw-text-iron-400 hover:tw-bg-white/[0.04] hover:tw-text-iron-200"
        }`}
      >
        <FontAwesomeIcon aria-hidden="true" icon={icon} className="tw-size-4" />
      </button>
    );
  }

  return (
    <div className="tw-flex tw-max-w-full tw-shrink-0 tw-flex-wrap tw-items-center tw-gap-1">
      <span className="tw-min-w-0 tw-break-words tw-text-xs tw-font-semibold tw-uppercase tw-leading-4 tw-tracking-[0.12em] tw-text-iron-400">
        {sortByLabel}
      </span>
      <fieldset className="tw-m-0 tw-flex tw-shrink-0 tw-items-center tw-border-0 tw-p-0">
        <legend className="tw-sr-only">{directionLegend}</legend>
        {printSortDirectionButton(
          SortDirection.ASC,
          faChevronCircleUp,
          ascendingLabel
        )}
        {printSortDirectionButton(
          SortDirection.DESC,
          faChevronCircleDown,
          descendingLabel
        )}
      </fieldset>
    </div>
  );
}
