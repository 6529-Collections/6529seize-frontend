"use client";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { DEFAULT_LOCALE, type MessageLocale } from "@/i18n/locales";
import {
  AdjustmentsHorizontalIcon,
  XMarkIcon,
} from "@heroicons/react/24/outline";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { QUIET_BUTTON, TEXT_LINK } from "@/components/museum/catalogue/styles";
import { formatInteger } from "@/i18n/format";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/museum-squiggle";
import { squiggleRoutes } from "@/lib/museum/squiggle/exhibition";
import {
  isSquiggleIndex,
  type SquiggleIndex,
} from "@/lib/museum/squiggle/tokenSet";
import {
  activeFilterCount,
  applyFilters,
  buildRows,
  filtersToQuery,
  NO_FILTERS,
  parseFilters,
  type Filters,
  type SquiggleRow,
} from "./explorerModel";
import { FilterPanel, SortSelect } from "./ExplorerFilters";
import { GRID_PAGE, SquiggleGrid, SquiggleGridSkeleton } from "./ExplorerGrid";

type Loaded =
  | { readonly state: "pending" }
  | { readonly state: "ready"; readonly index: SquiggleIndex }
  | { readonly state: "failed" };

function useSquiggleIndex(): [Loaded, () => void] {
  const [loaded, setLoaded] = useState<Loaded>({ state: "pending" });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    fetch(squiggleRoutes.index, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error(String(response.status));
        const body: unknown = await response.json();
        if (!isSquiggleIndex(body)) throw new Error("malformed");
        setLoaded({ state: "ready", index: body });
      })
      .catch(() => {
        if (!controller.signal.aborted) setLoaded({ state: "failed" });
      });
    return () => controller.abort();
  }, [attempt]);
  const retry = useCallback(() => {
    setLoaded({ state: "pending" });
    setAttempt((value) => value + 1);
  }, []);
  return [loaded, retry];
}

function dayOf(unix: number): string {
  return new Date(unix * 1000).toISOString().slice(0, 10);
}

/** The status line: blank while loading, then how many are shown. */
function countText(
  loading: boolean,
  active: number,
  shown: number,
  total: number,
  locale: MessageLocale = DEFAULT_LOCALE
): string {
  if (loading) return " ";
  if (active === 0) {
    return t(locale, "museum.squiggle.explorer.countAll", {
      total: formatInteger(locale, total),
    });
  }
  return t(locale, "museum.squiggle.explorer.count", {
    shown: formatInteger(locale, shown),
    total: formatInteger(locale, total),
  });
}

/** How many of the results are on the page, once there is more than a page. */
function showingText(
  loading: boolean,
  limit: number,
  results: number,
  locale: MessageLocale = DEFAULT_LOCALE
): string | null {
  if (loading || results <= GRID_PAGE) return null;
  if (limit >= results) {
    return t(locale, "museum.squiggle.explorer.showingAll", {
      count: formatInteger(locale, results),
    });
  }
  return t(locale, "museum.squiggle.explorer.showing", {
    shown: formatInteger(locale, limit),
    total: formatInteger(locale, results),
  });
}

/** Placeholder cards while loading, a note when nothing matches, the grid. */
function Results({
  loading,
  shown,
  limit,
  onMore,
}: Readonly<{
  loading: boolean;
  shown: readonly SquiggleRow[];
  limit: number;
  onMore: () => void;
}>) {
  const locale = useBrowserLocale();

  if (loading) return <SquiggleGridSkeleton />;
  if (shown.length === 0) {
    return (
      <p className="tw-m-0 tw-rounded-lg tw-border tw-border-solid tw-border-iron-800 tw-p-6 tw-text-iron-300">
        {t(locale, "museum.squiggle.explorer.none")}
      </p>
    );
  }
  return <SquiggleGrid rows={shown} limit={limit} onMore={onMore} />;
}

/**
 * All 10,000 Chromie Squiggles, filtered by the traits the script gives
 * them and by when they were minted. The filters live in the address, so a
 * filtered view can be shared and the Back button returns to it.
 */
export function SquiggleExplorer() {
  const locale = useBrowserLocale();

  const [loaded, retry] = useSquiggleIndex();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [filters, setFiltersState] = useState<Filters>(() =>
    parseFilters(new URLSearchParams(searchParams.toString()))
  );
  /** How many results the grid shows; a new filter or order starts again. */
  const [limit, setLimit] = useState(GRID_PAGE);
  const dialog = useRef<HTMLDialogElement>(null);
  const rows = useMemo(
    () => (loaded.state === "ready" ? buildRows(loaded.index) : []),
    [loaded]
  );
  const shown = useMemo(() => applyFilters(rows, filters), [rows, filters]);

  const setFilters = useCallback(
    (next: Filters) => {
      setFiltersState(next);
      setLimit(GRID_PAGE);
      const query = filtersToQuery(next);
      router.replace(query === "" ? pathname : `${pathname}?${query}`, {
        scroll: false,
      });
    },
    [pathname, router]
  );

  const openNumber = useCallback(() => {
    const value = filters.number;
    if (value === "" || Number(value) >= rows.length) return;
    if (shown.length === 1 && String(shown[0]?.id) === value) {
      router.push(squiggleRoutes.token(Number(value)));
    }
  }, [filters.number, rows.length, router, shown]);

  if (loaded.state === "failed") {
    return (
      <div className="tw-flex tw-flex-col tw-items-start tw-gap-4 tw-rounded-lg tw-border tw-border-solid tw-border-iron-800 tw-p-6">
        <p className="tw-m-0 tw-text-iron-200">
          {t(locale, "museum.squiggle.explorer.unavailable")}
        </p>
        <button type="button" onClick={retry} className={QUIET_BUTTON}>
          {t(locale, "museum.squiggle.explorer.retry")}
        </button>
      </div>
    );
  }

  const index = loaded.state === "ready" ? loaded.index : null;
  const minted = index?.minted ?? [];
  const minDay = minted.length > 0 ? dayOf(Math.min(...minted)) : "2020-11-27";
  const maxDay = minted.length > 0 ? dayOf(Math.max(...minted)) : "2026-12-31";
  const active = activeFilterCount(filters);
  const showing = showingText(index === null, limit, shown.length, locale);
  const filtersLabel = t(locale, "museum.squiggle.explorer.filters");
  const panel = (prefix: string) => (
    <FilterPanel
      prefix={prefix}
      rows={rows}
      filters={filters}
      setFilters={setFilters}
      onNumberEnter={openNumber}
      minDay={minDay}
      maxDay={maxDay}
    />
  );
  const clear =
    active === 0 ? null : (
      <button
        type="button"
        onClick={() => setFilters({ ...NO_FILTERS, sort: filters.sort })}
        className={`${TEXT_LINK} tw-min-h-11 tw-border-0 tw-bg-transparent tw-p-0 tw-text-sm`}
      >
        {t(locale, "museum.squiggle.explorer.clear")}
      </button>
    );

  return (
    <div className="tw-grid tw-min-w-0 tw-gap-8 lg:tw-grid-cols-[17rem_minmax(0,1fr)]">
      {/*
       * The column scrolls with the page rather than in a box of its own, so
       * every filter down to the mint dates and Clear filters is reached by
       * scrolling the page, with no hidden inner scroller.
       */}
      <aside aria-label={filtersLabel} className="tw-hidden lg:tw-block">
        <div className="tw-pb-6 tw-pr-2">
          {panel("squiggle-side")}
          <div className="tw-mt-6">{clear}</div>
        </div>
      </aside>
      <dialog
        ref={dialog}
        aria-label={filtersLabel}
        className="tw-m-0 tw-h-[100svh] tw-max-h-none tw-w-full tw-max-w-none tw-border-0 tw-bg-black tw-p-0 tw-text-iron-100 backdrop:tw-bg-black/70 lg:tw-hidden"
      >
        <div className="tw-flex tw-h-full tw-flex-col">
          <div className="tw-flex tw-items-center tw-justify-between tw-border-x-0 tw-border-b tw-border-t-0 tw-border-solid tw-border-iron-800 tw-px-4 tw-py-2">
            <h2 className="tw-m-0 tw-text-lg tw-font-semibold">
              {filtersLabel}
            </h2>
            <button
              type="button"
              onClick={() => dialog.current?.close()}
              className={`${QUIET_BUTTON} tw-border-transparent`}
            >
              <XMarkIcon aria-hidden="true" className="tw-size-5" />
              <span className="tw-sr-only">
                {t(locale, "museum.squiggle.explorer.close")}
              </span>
            </button>
          </div>
          <div className="tw-min-h-0 tw-flex-1 tw-overflow-y-auto tw-px-4 tw-py-5">
            {panel("squiggle-sheet")}
          </div>
          <div className="tw-flex tw-items-center tw-justify-between tw-gap-4 tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-iron-800 tw-px-4 tw-py-3">
            {clear ?? <span />}
            <button
              type="button"
              onClick={() => dialog.current?.close()}
              className={`${QUIET_BUTTON} tw-border-iron-100 tw-bg-iron-100 tw-text-black hover:tw-text-black`}
            >
              {t(locale, "museum.squiggle.explorer.showCount", {
                count: formatInteger(locale, shown.length),
              })}
            </button>
          </div>
        </div>
      </dialog>
      <div className="tw-min-w-0">
        <div className="tw-mb-5 tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-3">
          <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-x-4">
            <p
              role="status"
              className="tw-m-0 tw-flex tw-flex-wrap tw-gap-x-3 tw-text-sm tw-tabular-nums tw-text-iron-300"
            >
              <span>
                {countText(
                  index === null,
                  active,
                  shown.length,
                  rows.length,
                  locale
                )}
              </span>
              {showing === null ? null : (
                <span className="tw-text-iron-400">{showing}</span>
              )}
            </p>
            {/* Beside the count whenever a filter is set, at every width. */}
            {clear}
          </div>
          <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-3">
            <button
              type="button"
              onClick={() => dialog.current?.showModal()}
              className={`${QUIET_BUTTON} lg:tw-hidden`}
            >
              <AdjustmentsHorizontalIcon
                aria-hidden="true"
                className="tw-size-4"
              />
              {active === 0
                ? filtersLabel
                : t(locale, "museum.squiggle.explorer.filtersCount", {
                    count: formatInteger(locale, active),
                  })}
            </button>
            <SortSelect
              value={filters.sort}
              onChange={(sort) => setFilters({ ...filters, sort })}
            />
          </div>
        </div>
        <Results
          loading={index === null}
          shown={shown}
          limit={limit}
          onMore={() => setLimit((value) => value + GRID_PAGE)}
        />
      </div>
    </div>
  );
}
