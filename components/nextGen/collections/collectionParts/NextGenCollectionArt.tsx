"use client";

import "@/i18n/namespaces/nextgen-gallery";
import "@/i18n/namespaces/art-browse";
import { t } from "@/i18n/messages";
import {
  DROPDOWN_CHECKMARK_CLASSES,
  DROPDOWN_PANEL_SURFACE_CLASSES,
  getDropdownOptionStateClasses,
  getDropdownTriggerClasses,
} from "@/components/utils/select/dropdown/dropdownTriggerStyles";

import {
  faArrowCircleRight,
  faCheck,
  faChevronDown,
  faChevronRight,
  faChevronUp,
  faFilter,
  faFilterCircleXmark,
} from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Fragment, useEffect, useRef, useState } from "react";
import { Tooltip } from "react-tooltip";
import type {
  NextGenCollection,
  TraitValuePair,
  TraitValues,
} from "@/entities/INextgen";
import { SortDirection } from "@/entities/ISort";
import { areEqualAddresses } from "@/helpers/Helpers";
import { commonApiFetch } from "@/services/api/common-api";
import DotLoader from "@/components/dotLoader/DotLoader";
import NextGenLoadError from "@/components/nextGen/NextGenLoadError";
import CollectEntryLink from "@/components/collect/CollectEntryLink";
import IconButton from "@/components/utils/button/IconButton";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useNftPurchasingVisibility } from "@/hooks/useNftPurchasingVisibility";
import {
  CONNECTED_TAB_INTERACTION_CLASSES,
  CONNECTED_TAB_SURFACE_CLASSES,
  getConnectedTabStateClasses,
} from "@/components/utils/select/tabs/connectedTabStyles";
import { formatInteger } from "@/i18n/format";
import {
  NextGenListFilters,
  NextGenTokenListedType,
  formatNameForUrl,
} from "@/components/nextGen/nextgen_helpers";
import { NextgenRarityToggle } from "../nextgenToken/NextGenTokenProperties";
import NextGenTokenList from "../NextGenTokenList";

interface Props {
  collection: NextGenCollection;
  show_view_all?: boolean | undefined;
}

function parseSelectedTraits(
  query: string,
  traits: TraitValues[]
): TraitValuePair[] {
  const selectedTraits: TraitValuePair[] = [];
  for (const pair of query.split(",")) {
    const [trait, value] = pair.split(":");
    if (
      trait !== undefined &&
      value !== undefined &&
      traits.some(
        (entry) =>
          areEqualAddresses(entry.trait, trait) &&
          entry.values.some((candidate) => areEqualAddresses(candidate, value))
      )
    ) {
      selectedTraits.push({ trait, value });
    }
  }
  return selectedTraits;
}

export default function NextGenCollectionArt(props: Readonly<Props>) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const sortMenuRef = useRef<HTMLDivElement>(null);
  const sortButtonRef = useRef<HTMLButtonElement>(null);
  const initializedTraitFilterOpen = useRef(false);

  const locale = useBrowserLocale();
  const { hideNftPurchasing, reservesNftPurchasingSpace } =
    useNftPurchasingVisibility();

  useEffect(() => {
    if (globalThis.innerWidth <= 750) {
      setShowFilters(false);
    }
  }, []);

  const [traits, setTraits] = useState<TraitValues[]>([]);
  const [traitsLoaded, setTraitsLoaded] = useState(false);
  const [traitsFailed, setTraitsFailed] = useState(false);
  const [traitsAttempt, setTraitsAttempt] = useState(0);
  const [tokenListFailed, setTokenListFailed] = useState(false);
  const [routerLoaded, setRouterLoaded] = useState(false);
  const [selectedTraitValues, setSelectedTraitValues] = useState<
    TraitValuePair[]
  >([]);
  const [totalResults, setTotalResults] = useState(0);
  const [totalResultsSet, setTotalResultsSet] = useState(false);
  const [sortDir, setSortDir] = useState(
    props.show_view_all ? SortDirection.ASC : SortDirection.DESC
  );
  const [sort, setSort] = useState(NextGenListFilters.ID);

  const [showNormalised, setShowNormalised] = useState(true);
  const [showTraitCount, setShowTraitCount] = useState(true);

  const [showFilters, setShowFilters] = useState(true);

  const [listedType, setListedType] = useState(NextGenTokenListedType.ALL);
  const [isSortMenuOpen, setIsSortMenuOpen] = useState(false);
  const [openTraitFilters, setOpenTraitFilters] = useState<string[]>([]);

  function isRaritySort(s: NextGenListFilters) {
    return [
      NextGenListFilters.RARITY_SCORE,
      NextGenListFilters.STATISTICAL_SCORE,
      NextGenListFilters.SINGLE_TRAIT_RARITY,
    ].includes(s);
  }

  // Adopt the starting URL once the traits and native purchase policy are known.
  if (traitsLoaded && !routerLoaded && !reservesNftPurchasingSpace) {
    setSelectedTraitValues(
      parseSelectedTraits(searchParams.get("traits") ?? "", traits)
    );
    const sortParam = searchParams.get("sort")?.toUpperCase();
    if (sortParam) {
      const requestedSort =
        Object.entries(NextGenListFilters).find(
          ([key]) => key === sortParam
        )?.[1] ?? NextGenListFilters.ID;
      const newSort =
        hideNftPurchasing && requestedSort === NextGenListFilters.LISTED_PRICE
          ? NextGenListFilters.ID
          : requestedSort;
      setSort(newSort);
      if (isRaritySort(newSort)) {
        const showNorm = searchParams.get("show_normalised");
        if (showNorm) {
          setShowNormalised(showNorm === "true");
        }
        const showCount = searchParams.get("show_trait_count");
        if (showCount) {
          setShowTraitCount(showCount === "true");
        }
      }
    }
    const sortDirParam = searchParams.get("sort_direction")?.toUpperCase();
    if (sortDirParam) {
      setSortDir(
        Object.entries(SortDirection).find(
          ([key]) => key === sortDirParam
        )?.[1] ?? SortDirection.DESC
      );
    }
    const listedParam = searchParams.get("listed");
    if (!hideNftPurchasing && listedParam) {
      setListedType(
        listedParam === "true"
          ? NextGenTokenListedType.LISTED
          : NextGenTokenListedType.NOT_LISTED
      );
    }
    setRouterLoaded(true);
  }

  useEffect(() => {
    const controller = new AbortController();
    const loadTraits = async () => {
      setTraitsFailed(false);
      let response: TraitValues[];
      try {
        response = await commonApiFetch<TraitValues[]>({
          endpoint: `nextgen/collections/${props.collection.id}/traits`,
          signal: controller.signal,
        });
      } catch {
        if (!controller.signal.aborted) {
          setTraitsFailed(true);
        }
        return;
      }
      if (controller.signal.aborted) {
        return;
      }
      setTraits(response.filter((t) => t.trait !== "Collection Name"));
      setTraitsLoaded(true);
    };
    void loadTraits();
    return () => controller.abort();
  }, [props.collection.id, traitsAttempt]);

  useEffect(() => {
    if (!props.show_view_all && routerLoaded) {
      let query = "";
      if (selectedTraitValues.length > 0) {
        const traitsQ = selectedTraitValues
          .map((t) => `${t.trait}:${t.value}`)
          .join(",");
        query += `traits=${encodeURIComponent(traitsQ)}`;
      }
      if (sort) {
        query += `&sort=${sort.replaceAll(" ", "_").toLowerCase()}`;
      }
      if (sortDir) {
        query += `&sort_direction=${sortDir.toLowerCase()}`;
      }
      if (isRaritySort(sort)) {
        if (!showNormalised) {
          query += `&show_normalised=false`;
        }
        if (!showTraitCount) {
          query += `&show_trait_count=false`;
        }
      }
      if (listedType !== NextGenTokenListedType.ALL) {
        query += `&listed=${listedType === NextGenTokenListedType.LISTED}`;
      }
      router.push(
        `/nextgen/collection/${formatNameForUrl(props.collection.name)}/art${
          query ? `?${query}` : ""
        }`
      );
    }
  }, [
    routerLoaded,
    selectedTraitValues,
    sort,
    sortDir,
    showNormalised,
    showTraitCount,
    listedType,
  ]);

  useEffect(() => {
    if (totalResultsSet) {
      setTotalResultsSet(false);
    }
  }, [selectedTraitValues]);

  useEffect(() => {
    if (!routerLoaded || initializedTraitFilterOpen.current) {
      return;
    }

    const selectedTraits = traits
      .filter((trait) =>
        selectedTraitValues.some((selected) => selected.trait === trait.trait)
      )
      .map((trait) => trait.trait);

    if (selectedTraits.length > 0) {
      setOpenTraitFilters(selectedTraits);
    }

    initializedTraitFilterOpen.current = true;
  }, [routerLoaded, selectedTraitValues, traits]);

  useEffect(() => {
    const closeOutsideSort = (event: Event) => {
      if (
        sortMenuRef.current &&
        event.target instanceof Node &&
        !sortMenuRef.current.contains(event.target)
      ) {
        setIsSortMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (
          event.target instanceof Node &&
          sortMenuRef.current?.contains(event.target)
        )
          sortButtonRef.current?.focus();
        setIsSortMenuOpen(false);
      }
    };

    globalThis.addEventListener("mousedown", closeOutsideSort);
    globalThis.addEventListener("focusin", closeOutsideSort);
    globalThis.addEventListener("keydown", handleKeyDown);

    return () => {
      globalThis.removeEventListener("mousedown", closeOutsideSort);
      globalThis.removeEventListener("focusin", closeOutsideSort);
      globalThis.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  function toggleTraitValue(trait: string, value: string) {
    if (
      selectedTraitValues.some(
        (t) =>
          areEqualAddresses(t.trait, trait) && areEqualAddresses(t.value, value)
      )
    ) {
      setSelectedTraitValues(
        selectedTraitValues.filter(
          (t) =>
            !(
              areEqualAddresses(t.trait, trait) &&
              areEqualAddresses(t.value, value)
            )
        )
      );
    } else {
      setSelectedTraitValues([
        ...selectedTraitValues,
        {
          trait,
          value,
        },
      ]);
    }
  }

  function setTraitFilterOpen(trait: string, isOpen: boolean) {
    setOpenTraitFilters((current) =>
      isOpen
        ? Array.from(new Set([...current, trait]))
        : current.filter((currentTrait) => currentTrait !== trait)
    );
  }

  const sortLabels = {
    [NextGenListFilters.ID]: t(locale, "artBrowse.sorting.tokenId"),
    [NextGenListFilters.LISTED_PRICE]: t(
      locale,
      "nextgenGallery.collection.listedPrice"
    ),
    [NextGenListFilters.LAST_SALE]: t(
      locale,
      "nextgenGallery.collection.lastSale"
    ),
    [NextGenListFilters.HIGHEST_SALE]: t(
      locale,
      "nextgenGallery.collection.highestSale"
    ),
    [NextGenListFilters.RARITY_SCORE]: t(
      locale,
      "nextgenGallery.collection.rarityScore"
    ),
    [NextGenListFilters.STATISTICAL_SCORE]: t(
      locale,
      "nextgenGallery.collection.statisticalScore"
    ),
    [NextGenListFilters.SINGLE_TRAIT_RARITY]: t(
      locale,
      "nextgenGallery.rarityDetails.singleTraitTitle"
    ),
  } satisfies Record<NextGenListFilters, string>;
  const listingLabels = {
    [NextGenTokenListedType.ALL]: t(locale, "nextgenGallery.collection.allArt"),
    [NextGenTokenListedType.LISTED]: t(
      locale,
      "nextgenGallery.collection.listed"
    ),
    [NextGenTokenListedType.NOT_LISTED]: t(
      locale,
      "nextgenGallery.collection.notListed"
    ),
  } satisfies Record<NextGenTokenListedType, string>;
  const filterAction = showFilters
    ? t(locale, "nextgenGallery.collection.hideFilters")
    : t(locale, "nextgenGallery.collection.showFilters");
  const sortButtonClassName = `${getDropdownTriggerClasses({ variant: "form", metrics: { minHeight: 40, x: 12, y: 8, text: "sm" } })} tw-inline-flex tw-items-center tw-gap-2 `;
  const sortMenuItemClassName =
    "tw-flex tw-w-full tw-items-center tw-justify-between tw-gap-2 tw-rounded-lg tw-border-0 tw-px-3 tw-py-2 tw-text-left tw-text-sm tw-transition-colors tw-duration-150 focus:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400 motion-reduce:tw-transition-none";
  const sortMenuId = `nextgen-collection-art-sort-${props.collection.id}`;

  return (
    <div className="tw-w-full">
      <div className="tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-4">
        <div className="tw-flex tw-min-w-0 tw-flex-wrap tw-items-center tw-gap-3">
          <h2 className="tw-m-0 tw-text-2xl tw-font-semibold tw-tracking-tight tw-text-iron-100 sm:tw-text-3xl">
            {t(locale, "nextgenGallery.traits.theArtHeading")}
          </h2>
          {totalResultsSet && (
            <span className="tw-inline-flex tw-rounded-full tw-bg-white/5 tw-px-2.5 tw-py-1 tw-text-xs tw-font-semibold tw-text-iron-300 tw-ring-1 tw-ring-inset tw-ring-white/10">
              x{formatInteger(locale, totalResults)}
            </span>
          )}
          {!totalResultsSet && !traitsFailed && !tokenListFailed && (
            <DotLoader />
          )}
        </div>
        <div
          className={`tw-relative tw-flex tw-items-center tw-gap-2 ${
            props.show_view_all
              ? "tw-ml-auto"
              : "tw-w-full tw-flex-wrap tw-justify-start md:tw-w-auto md:tw-justify-end"
          }`}
        >
          {props.collection.id === 1 && (
            <CollectEntryLink
              collection="pebbles"
              intent="pebbles_set"
              locale={locale}
              complete
              size="md"
            />
          )}
          {props.show_view_all ? (
            <Link
              href={`/nextgen/collection/${formatNameForUrl(
                props.collection.name
              )}/art`}
              className="tw-inline-flex tw-min-h-10 tw-items-center tw-gap-2 tw-rounded-lg tw-px-3 tw-py-2 tw-text-sm tw-font-semibold tw-text-iron-200 tw-no-underline tw-transition hover:tw-bg-white/5 hover:tw-text-white focus:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400"
            >
              {t(locale, "nextgenGallery.traits.viewAllAction")}
              <FontAwesomeIcon
                icon={faArrowCircleRight}
                className="tw-h-5 tw-w-5"
                aria-hidden="true"
              />
            </Link>
          ) : (
            <>
              <IconButton
                type="button"
                variant="surface"
                size={40}
                onClick={() => setShowFilters(!showFilters)}
                aria-label={filterAction}
                aria-expanded={showFilters}
                data-tooltip-id={`nextgen-collection-art-filters-${props.collection.id}`}
              >
                <FontAwesomeIcon
                  icon={showFilters ? faFilterCircleXmark : faFilter}
                  className={`tw-size-4 ${
                    selectedTraitValues.length > 0
                      ? "tw-text-success"
                      : "tw-text-white"
                  }`}
                />
              </IconButton>
              <Tooltip
                id={`nextgen-collection-art-filters-${props.collection.id}`}
                className="!tw-bg-iron-800 !tw-px-2 !tw-py-1 !tw-text-white"
                place="bottom"
                delayShow={250}
              >
                {selectedTraitValues.length > 0
                  ? t(locale, "nextgenGallery.collection.selectedFilterCount", {
                      action: filterAction,
                      count: formatInteger(locale, selectedTraitValues.length),
                    })
                  : filterAction}
              </Tooltip>
              {!hideNftPurchasing && (
                <label
                  className={`${getDropdownTriggerClasses({ variant: "form", metrics: { minHeight: 40, x: 12, y: 8, text: "sm" } })} tw-relative tw-flex tw-min-w-0 tw-max-w-full tw-items-center tw-gap-2 focus-within:tw-ring-2 focus-within:tw-ring-primary-400 desktop-hover:hover:tw-bg-iron-800`}
                >
                  <span className="tw-min-w-0 tw-truncate">
                    {t(locale, "nextgenGallery.traits.listingStatusLabel")}
                  </span>
                  <span
                    aria-hidden="true"
                    className="tw-relative tw-grid tw-shrink-0 tw-items-center tw-pr-6"
                  >
                    {Object.values(NextGenTokenListedType).map((lt) => (
                      <span
                        key={`listed-value-${lt}`}
                        className={`tw-col-start-1 tw-row-start-1 ${listedType === lt ? "" : "tw-invisible"}`}
                      >
                        {listingLabels[lt]}
                      </span>
                    ))}
                    <FontAwesomeIcon
                      icon={faChevronDown}
                      className="tw-pointer-events-none tw-absolute tw-right-0 tw-h-3 tw-w-3 tw-text-iron-400"
                      aria-hidden="true"
                    />
                  </span>
                  <select
                    value={listedType}
                    onChange={(event) =>
                      setListedType(
                        event.target.value as NextGenTokenListedType
                      )
                    }
                    className="tw-[color-scheme:dark] tw-absolute tw-inset-0 tw-h-full tw-w-full tw-cursor-pointer tw-opacity-0"
                  >
                    {Object.values(NextGenTokenListedType).map((lt) => (
                      <option
                        key={`listed-type-${lt}`}
                        value={lt}
                        className="tw-bg-black tw-text-white"
                      >
                        {listingLabels[lt]}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <div className="tw-flex tw-items-center tw-gap-2">
                <div className="md:tw-relative" ref={sortMenuRef}>
                  <button
                    type="button"
                    className={sortButtonClassName}
                    ref={sortButtonRef}
                    aria-controls={isSortMenuOpen ? sortMenuId : undefined}
                    aria-expanded={isSortMenuOpen}
                    onClick={() => setIsSortMenuOpen((isOpen) => !isOpen)}
                  >
                    <span>
                      {t(locale, "nextgenGallery.collection.sortOrder", {
                        sort: sortLabels[sort],
                      })}
                    </span>
                    <FontAwesomeIcon
                      icon={faChevronDown}
                      className={`tw-h-3 tw-w-3 tw-transition-transform ${
                        isSortMenuOpen ? "tw-rotate-180" : ""
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                  {isSortMenuOpen && (
                    <div
                      id={sortMenuId}
                      className={`tw-[margin-top:0.5rem] tw-absolute tw-left-0 tw-top-full tw-z-50 tw-w-60 tw-max-w-full tw-p-1 md:tw-left-auto md:tw-right-0 md:tw-max-w-none ${DROPDOWN_PANEL_SURFACE_CLASSES}`}
                    >
                      <div className="tw-flex tw-flex-col tw-gap-0.5">
                        {Object.values(NextGenListFilters)
                          .filter(
                            (filter) =>
                              !hideNftPurchasing ||
                              filter !== NextGenListFilters.LISTED_PRICE
                          )
                          .map((lf) => (
                            <Fragment key={`sort-filter-${lf}`}>
                              <button
                                type="button"
                                onClick={() => {
                                  setSort(lf);
                                  setIsSortMenuOpen(false);
                                  sortButtonRef.current?.focus();
                                }}
                                aria-pressed={sort === lf}
                                className={`${sortMenuItemClassName} ${getDropdownOptionStateClasses(sort === lf)}`}
                              >
                                <span>{sortLabels[lf]}</span>
                                {sort === lf && (
                                  <FontAwesomeIcon
                                    icon={faCheck}
                                    className={`tw-h-3.5 tw-w-3.5 tw-shrink-0 ${DROPDOWN_CHECKMARK_CLASSES}`}
                                    aria-hidden="true"
                                  />
                                )}
                              </button>
                              {(lf === NextGenListFilters.ID ||
                                lf === NextGenListFilters.HIGHEST_SALE) && (
                                <div className="tw-my-1 tw-h-px tw-bg-white/10" />
                              )}
                            </Fragment>
                          ))}
                      </div>
                      <div className="tw-[margin-top:0.25rem] tw-space-y-2 tw-border-0 tw-border-t tw-border-solid tw-border-white/10 tw-px-2 tw-py-2">
                        <span className="tw-flex tw-items-center tw-gap-2">
                          <NextgenRarityToggle
                            disabled={!isRaritySort(sort)}
                            title={t(
                              locale,
                              "nextgenGallery.collection.normalization"
                            )}
                            show={showNormalised}
                            setShow={setShowNormalised}
                          />
                        </span>
                        <span className="tw-flex tw-items-center tw-gap-2">
                          <NextgenRarityToggle
                            title={t(
                              locale,
                              "nextgenGallery.collection.traitCount"
                            )}
                            show={showTraitCount}
                            disabled={!isRaritySort(sort)}
                            setShow={setShowTraitCount}
                          />
                        </span>
                      </div>
                    </div>
                  )}
                </div>
                <span
                  className={`${CONNECTED_TAB_SURFACE_CLASSES} tw-inline-flex tw-shrink-0 tw-items-center tw-gap-1 tw-border-0 tw-p-0.5 tw-ring-1 tw-ring-inset`}
                >
                  <button
                    type="button"
                    onClick={() => setSortDir(SortDirection.ASC)}
                    aria-label={t(locale, "theMemes.sorting.ascendingLabel")}
                    aria-pressed={sortDir === SortDirection.ASC}
                    className={`tw-inline-flex tw-h-9 tw-w-9 tw-items-center tw-justify-center tw-rounded-md tw-border-0 ${CONNECTED_TAB_INTERACTION_CLASSES} ${getConnectedTabStateClasses({ isActive: sortDir === SortDirection.ASC })}`}
                  >
                    <FontAwesomeIcon
                      icon={faChevronUp}
                      className="tw-h-4 tw-w-4"
                      aria-hidden="true"
                    />
                  </button>
                  <button
                    type="button"
                    onClick={() => setSortDir(SortDirection.DESC)}
                    aria-label={t(locale, "theMemes.sorting.descendingLabel")}
                    aria-pressed={sortDir === SortDirection.DESC}
                    className={`tw-inline-flex tw-h-9 tw-w-9 tw-items-center tw-justify-center tw-rounded-md tw-border-0 ${CONNECTED_TAB_INTERACTION_CLASSES} ${getConnectedTabStateClasses({ isActive: sortDir === SortDirection.DESC })}`}
                  >
                    <FontAwesomeIcon
                      icon={faChevronDown}
                      className="tw-h-4 tw-w-4"
                      aria-hidden="true"
                    />
                  </button>
                </span>
              </div>
            </>
          )}
        </div>
      </div>
      <div
        className={`tw-mt-6 tw-grid tw-gap-6 ${
          !props.show_view_all && showFilters
            ? "md:tw-grid-cols-[minmax(220px,280px)_minmax(0,1fr)]"
            : ""
        }`}
      >
        {!props.show_view_all && showFilters && (
          <aside className="tw-h-fit tw-rounded-xl tw-border tw-border-solid tw-border-white/10 tw-bg-iron-900 tw-p-4 md:tw-sticky md:tw-top-4 md:tw-max-h-[calc(100vh-2rem)] md:tw-overflow-y-auto">
            <div className="tw-flex tw-items-center tw-justify-between tw-gap-3">
              <span className="tw-flex tw-min-w-0 tw-flex-col sm:tw-flex-row sm:tw-items-baseline sm:tw-gap-2">
                <span className="tw-text-sm tw-font-normal tw-text-iron-200">
                  {t(locale, "nextgenGallery.traits.traitsLabel")}
                </span>
                {selectedTraitValues.length > 0 && (
                  <span className="tw-text-xs tw-text-iron-400">
                    {t(locale, "nextgenGallery.collection.selectedTraits", {
                      count: formatInteger(locale, selectedTraitValues.length),
                    })}
                  </span>
                )}
              </span>
              {selectedTraitValues.length > 0 && (
                <button
                  className="tw-rounded-md tw-border-0 tw-bg-transparent tw-px-2 tw-py-1 tw-text-sm tw-text-iron-300 tw-underline hover:tw-text-white focus:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400"
                  onClick={() => setSelectedTraitValues([])}
                >
                  {t(locale, "common.clear")}
                </button>
              )}
            </div>
            <div className="tw-mt-3 tw-flex tw-flex-col tw-gap-2">
              {routerLoaded &&
                traits.map((tr) => (
                  <details
                    key={`trait-filter-${tr.trait}`}
                    className="tw-rounded-lg tw-border tw-border-solid tw-border-white/10 tw-bg-iron-950/70 tw-px-3"
                    open={openTraitFilters.includes(tr.trait)}
                    onToggle={(event) =>
                      setTraitFilterOpen(tr.trait, event.currentTarget.open)
                    }
                  >
                    <summary className="tw-flex tw-cursor-pointer tw-list-none tw-items-center tw-gap-2.5 tw-rounded-md tw-py-2 tw-font-normal tw-text-iron-100 focus:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400 [&::-webkit-details-marker]:tw-hidden">
                      <FontAwesomeIcon
                        icon={
                          openTraitFilters.includes(tr.trait)
                            ? faChevronDown
                            : faChevronRight
                        }
                        className="tw-h-3 tw-w-3 tw-flex-none tw-text-iron-400"
                        aria-hidden="true"
                      />
                      <span className="tw-flex tw-min-w-0 tw-items-baseline tw-gap-1.5">
                        <span>{tr.trait}</span>
                        <span className="tw-text-iron-400">
                          x{formatInteger(locale, tr.values.length)}
                        </span>
                      </span>
                    </summary>
                    {tr.value_counts.map((v) => {
                      const checked = selectedTraitValues.some(
                        (t) =>
                          areEqualAddresses(t.trait, tr.trait) &&
                          areEqualAddresses(t.value, v.key)
                      );
                      const inputId = `trait-${tr.trait.replaceAll(
                        " ",
                        "-"
                      )}-${v.key.replaceAll(" ", "-")}`;

                      return (
                        <div
                          key={`trait-filter-${tr.trait}-${v.key}`}
                          className="tw-py-1"
                        >
                          <label
                            htmlFor={inputId}
                            className="tw-flex tw-cursor-pointer tw-items-center tw-gap-2 tw-py-1"
                          >
                            <input
                              id={inputId}
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleTraitValue(tr.trait, v.key)}
                              className="tw-h-4 tw-w-4 tw-cursor-pointer tw-rounded tw-border tw-border-solid tw-border-iron-500 tw-bg-transparent tw-accent-primary-400 focus:tw-outline-none focus:tw-ring-1 focus:tw-ring-primary-400"
                            />
                            <span>
                              {v.key}{" "}
                              <span className="tw-text-iron-400">
                                x{formatInteger(locale, v.count)}
                              </span>
                            </span>
                          </label>
                        </div>
                      );
                    })}
                  </details>
                ))}
            </div>
          </aside>
        )}
        {traitsFailed && !routerLoaded && (
          <NextGenLoadError
            className="tw-min-w-0"
            message="nextgen.loadError.traits"
            onRetry={() => setTraitsAttempt((current) => current + 1)}
          />
        )}
        {(routerLoaded || totalResultsSet) && (
          <div className="tw-min-w-0">
            <NextGenTokenList
              limit={props.show_view_all ? 6 : undefined}
              collection={props.collection}
              sort={props.show_view_all ? undefined : sort}
              sort_direction={props.show_view_all ? undefined : sortDir}
              selected_traits={selectedTraitValues}
              show_normalised={showNormalised}
              show_trait_count={showTraitCount}
              listed_type={listedType}
              hideMarketListings={hideNftPurchasing}
              setTotalResults={(totalResults: number) => {
                setTotalResults(totalResults);
                setTotalResultsSet(true);
              }}
              setLoadFailed={setTokenListFailed}
              show_pagination={!props.show_view_all}
            />
          </div>
        )}
      </div>
    </div>
  );
}
