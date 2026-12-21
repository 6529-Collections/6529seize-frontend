"use client";

import { useState } from "react";

import EmmaListSearchItems from "./EmmaListSearchItems";
import type { AllowlistDescription } from "@/components/allowlist-tool/allowlist-tool.types";
import { useSearchDisclosure } from "../useSearchDisclosure";

export default function EmmaListSearch({
  selectedId,
  selectedName = null,
  onSelect,
  label,
  loadingLabel,
  noResultsLabel,
  resultsLayout = "popover",
}: {
  readonly selectedId: string | null;
  readonly selectedName?: string | null;
  readonly onSelect: (item: AllowlistDescription) => void;
  readonly label: string;
  readonly loadingLabel: string;
  readonly noResultsLabel: string;
  readonly resultsLayout?: "inline" | "popover";
}) {
  const {
    inputId,
    resultsId,
    inputRef,
    wrapperProps,
    isOpen,
    openResults,
    dismissResults,
  } = useSearchDisclosure();

  const [searchInput, setSearchInput] = useState(() => ({
    selectedId,
    value: selectedName ?? "",
  }));
  const searchCriteria =
    searchInput.selectedId === selectedId
      ? searchInput.value
      : (selectedName ?? "");

  const onSearchCriteriaChange = (newValue: string) => {
    setSearchInput({ selectedId, value: newValue });
    openResults();
  };

  const onItemSelect = (item: AllowlistDescription) => {
    dismissResults();
    setSearchInput({ selectedId, value: item.name });
    onSelect(item);
  };

  return (
    <div
      className="tw-group tw-relative tw-w-full"
      {...wrapperProps}
      data-keyboard-scroll-target={resultsLayout === "inline" ? "" : undefined}
    >
      <div className="tw-relative">
        <input
          type="text"
          value={searchCriteria}
          onChange={(e) => onSearchCriteriaChange(e.target.value)}
          ref={inputRef}
          onFocus={openResults}
          onClick={openResults}
          id={inputId}
          aria-controls={isOpen ? resultsId : undefined}
          className="tw-peer tw-form-input tw-block tw-w-full tw-appearance-none tw-rounded-lg tw-border-0 tw-border-iron-700 tw-bg-iron-900 tw-pb-3 tw-pl-10 tw-pr-4 tw-pt-3 tw-text-md tw-font-medium tw-text-white tw-caret-primary-300 tw-shadow-sm tw-ring-1 tw-ring-inset tw-ring-iron-500 tw-transition tw-duration-300 tw-ease-out placeholder:tw-text-iron-500 hover:tw-ring-iron-400 focus:tw-border-blue-500 focus:tw-bg-iron-900 focus:tw-ring-1 focus:tw-ring-inset focus:tw-ring-primary-400 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-300 motion-reduce:tw-transition-none"
          placeholder=" "
        />
        <svg
          className="tw-pointer-events-none tw-absolute tw-left-3 tw-top-3.5 tw-h-5 tw-w-5 tw-text-iron-300"
          viewBox="0 0 20 20"
          fill="currentColor"
          aria-hidden="true"
        >
          <path
            fillRule="evenodd"
            d="M9 3.5a5.5 5.5 0 100 11 5.5 5.5 0 000-11zM2 9a7 7 0 1112.452 4.391l3.328 3.329a.75.75 0 11-1.06 1.06l-3.329-3.328A7 7 0 012 9z"
            clipRule="evenodd"
          ></path>
        </svg>
        <label
          htmlFor={inputId}
          className="tw-absolute tw-start-1 tw-top-2 tw-z-10 tw-ml-7 tw-origin-[0] -tw-translate-y-4 tw-scale-75 tw-transform tw-cursor-text tw-rounded-lg tw-bg-iron-900 tw-px-2 tw-text-md tw-font-medium tw-text-iron-400 tw-duration-300 peer-placeholder-shown:tw-top-1/2 peer-placeholder-shown:-tw-translate-y-1/2 peer-placeholder-shown:tw-scale-100 peer-focus:tw-top-2 peer-focus:-tw-translate-y-4 peer-focus:tw-scale-75 peer-focus:tw-bg-iron-900 peer-focus:tw-px-2 peer-focus:tw-text-primary-400 motion-reduce:tw-transition-none rtl:peer-focus:tw-left-auto rtl:peer-focus:tw-translate-x-1/4"
        >
          {label}
        </label>
      </div>
      <EmmaListSearchItems
        resultsLayout={resultsLayout}
        resultsId={resultsId}
        open={isOpen}
        searchCriteria={searchCriteria}
        selectedId={selectedId}
        onSelect={onItemSelect}
        loadingLabel={loadingLabel}
        noResultsLabel={noResultsLabel}
      />
    </div>
  );
}
