"use client";
import {
  WAVE_HEADER_MOBILE_TEXT_ACTION_SURFACE_CLASSES,
  WAVE_HEADER_TEXT_ACTION_SURFACE_CLASSES,
} from "@/components/brain/left-sidebar/waves/WaveHeaderActions";
import {
  COMPACT_ACTION_BUTTON_CLASS,
  COMPACT_ACTION_TOUCH_TARGET_CLASS,
} from "@/components/utils/button/compactActionButtonStyles";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowRightIcon, PlusIcon } from "@heroicons/react/24/outline";
import { TabToggleWithOverflow } from "@/components/common/TabToggleWithOverflow";
import { PHONE_WAVES_LAYOUT_QUERY } from "@/constants/waves-layout";
import useDeviceInfo from "@/hooks/useDeviceInfo";
import useIsMobileLayoutViewport from "@/hooks/useIsMobileLayoutViewport";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { useLayout } from "@/components/brain/my-stream/layout/LayoutContext";
import type { ApiCompetition } from "@/generated/models/ApiCompetition";
import { ApiCompetitionType } from "@/generated/models/ApiCompetitionType";
import type { ApiWaveV3 } from "@/generated/models/ApiWaveV3";
import {
  useCompetitionHub,
  useCompetitionList,
} from "@/hooks/competitions/useCompetitionQueries";
import {
  getCompetitionRoute,
  getCompetitionsRoute,
} from "@/helpers/competition.helpers";
import { getWavePathRoute } from "@/helpers/navigation.helpers";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useWavesWritesPaused } from "@/hooks/useWavesMovePhase";
import "@/i18n/namespaces/competitions";
import { t } from "@/i18n/messages";
import { formatDate } from "@/i18n/format";
import { Time } from "@/helpers/time";
import { CompetitionState, COMPETITION_BUTTON } from "./CompetitionState";
import CompetitionPhaseBadge from "./CompetitionPhaseBadge";

import type { CompetitionCollectionFilter } from "@/services/api/competitions-api";

function CompetitionRow({
  competition,
  filter,
}: {
  readonly competition: ApiCompetition;
  readonly filter: CompetitionCollectionFilter;
}) {
  const locale = useBrowserLocale();
  const now = Time.currentMillis();
  const date = (timestamp: number) =>
    formatDate(locale, timestamp, { dateStyle: "medium", timeStyle: "short" });
  const start = competition.participation.starts_at;
  const end = competition.voting.ends_at;
  const nextResult =
    filter === "active" && competition.type === ApiCompetitionType.Rank
      ? competition.decisions.next_decision_time
      : null;

  return (
    <li className="tw-min-w-0 tw-@container">
      <Link
        href={getCompetitionRoute(competition.wave_id, competition.id)}
        className="tw-group tw-flex tw-items-start tw-gap-3 tw-rounded-xl tw-border tw-border-solid tw-border-white/[0.06] tw-bg-iron-950 tw-p-4 tw-text-iron-100 tw-no-underline tw-transition-colors hover:tw-border-iron-600 hover:tw-bg-iron-900/60 hover:tw-text-iron-100 hover:tw-no-underline focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400 @[561px]:tw-items-center @[561px]:tw-gap-5 @[561px]:tw-px-5 motion-reduce:tw-transition-none max-lg:tw-bg-iron-900 max-lg:hover:tw-bg-iron-800 [.capacitor-native_&]:tw-bg-iron-900"
      >
        <div className="tw-flex tw-min-w-0 tw-flex-1 tw-flex-col tw-gap-2 @[561px]:tw-flex-row @[561px]:tw-items-center @[561px]:tw-gap-5">
          <div className="tw-min-w-0 tw-flex-1">
            <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-2">
              <h2 className="tw-m-0 tw-min-w-0 tw-break-words tw-text-base tw-font-medium tw-leading-6 tw-text-iron-50">
                {competition.title}
              </h2>
              <CompetitionPhaseBadge phase={competition.computed_phase} />
            </div>
            <p className="tw-m-0 tw-mt-1 tw-text-meta tw-tabular-nums tw-leading-5 tw-text-iron-400">
              {t(locale, `competitions.type.${competition.type}`)}
              {start !== null && (
                <>
                  {" · "}
                  {t(
                    locale,
                    start <= now
                      ? "competitions.started"
                      : "competitions.starts",
                    { date: date(start) }
                  )}
                </>
              )}
              {end !== null && (
                <>
                  {" · "}
                  {t(
                    locale,
                    end <= now ? "competitions.ended" : "competitions.ends",
                    { date: date(end) }
                  )}
                </>
              )}
            </p>
            {competition.description && (
              <p className="tw-mb-0 tw-mt-2 tw-line-clamp-2 tw-break-words tw-text-sm tw-leading-6 tw-text-iron-400">
                {competition.description}
              </p>
            )}
          </div>
          {nextResult !== null && (
            <div className="tw-flex tw-flex-wrap tw-gap-x-1.5 tw-text-meta tw-leading-5 tw-text-iron-400 @[561px]:tw-max-w-[45%] @[561px]:tw-flex-col @[561px]:tw-text-end">
              <span>{t(locale, "competitions.rulesLabel.nextDecision")}</span>
              <span className="tw-font-medium tw-tabular-nums tw-text-iron-100">
                {date(nextResult)}
              </span>
            </div>
          )}
        </div>
        <ArrowRightIcon
          className="tw-mt-1 tw-size-4 tw-shrink-0 tw-text-iron-500 tw-transition group-hover:tw-translate-x-0.5 group-hover:tw-text-primary-300 group-focus-visible:tw-text-primary-300 @[561px]:tw-mt-0 motion-reduce:tw-transition-none"
          aria-hidden="true"
        />
      </Link>
    </li>
  );
}

export function CompetitionCollection({
  hub,
  behindEditor,
}: {
  readonly hub: ApiWaveV3;
  readonly behindEditor: boolean;
}) {
  const locale = useBrowserLocale();
  const { isApp } = useDeviceInfo();
  const isPhone = useMediaQuery(PHONE_WAVES_LAYOUT_QUERY);
  const useCompactFilters = isApp || isPhone;
  const isMobileViewport = useIsMobileLayoutViewport();
  // New decisions move to the 6529 Network and open there at the switch-on.
  const wavesWritesPaused = useWavesWritesPaused("decisions");
  const canCreateCompetition =
    hub.permissions.create_competition && !wavesWritesPaused;
  const createClassName = `${COMPACT_ACTION_BUTTON_CLASS} ${isMobileViewport ? COMPACT_ACTION_TOUCH_TARGET_CLASS : ""} tw-h-8 tw-no-underline hover:tw-no-underline`;
  const createContent = (
    <span
      className={
        isMobileViewport
          ? WAVE_HEADER_MOBILE_TEXT_ACTION_SURFACE_CLASSES
          : WAVE_HEADER_TEXT_ACTION_SURFACE_CLASSES
      }
    >
      <PlusIcon className="-tw-ml-1 tw-size-4 tw-shrink-0" aria-hidden="true" />
      <span>{t(locale, "competitions.createAction")}</span>
    </span>
  );
  const filtersScrollerRef = useRef<HTMLDivElement | null>(null);
  const [filter, setFilter] = useState<CompetitionCollectionFilter>("active");
  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      const scroller = filtersScrollerRef.current;
      if (!scroller) return;
      const selected =
        scroller.querySelector<HTMLButtonElement>(
          '[role="tab"][aria-selected="true"]'
        ) ??
        scroller.querySelector<HTMLButtonElement>(
          'button[aria-haspopup="menu"]'
        );
      if (!selected) return;
      selected.scrollIntoView({
        block: "nearest",
        inline: "nearest",
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "auto"
          : "smooth",
      });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [filter, useCompactFilters]);

  // The wave tabs already load active decisions, including on direct editor links.
  // Observe that request or the selected filter's cache without another read.
  const query = useCompetitionList(hub.id, filter, !behindEditor);
  const visible = query.data?.pages.flatMap((page) => page.data) ?? [];
  let results = <CompetitionState padded={false} />;
  if (query.isError)
    results = (
      <CompetitionState
        error
        padded={false}
        retry={() => {
          void query.refetch();
        }}
      />
    );
  else if (query.data)
    results = visible.length ? (
      <ul className="tw-m-0 tw-grid tw-list-none tw-grid-cols-1 tw-gap-3 tw-p-0">
        {visible.map((competition) => (
          <CompetitionRow
            key={competition.id}
            competition={competition}
            filter={filter}
          />
        ))}
      </ul>
    ) : (
      <div className="tw-space-y-3">
        <output className="tw-block tw-text-sm tw-text-iron-400">
          {t(locale, "competitions.empty")}
        </output>
      </div>
    );
  const filters: CompetitionCollectionFilter[] = ["active", "history"];
  if (hub.permissions.administer) filters.push("drafts");
  filters.push("all");
  const panelId = `competition-collection-${hub.id}-${filter}`;
  const tabOptions = filters.map((value) => ({
    key: value,
    label: t(locale, `competitions.${value}`),
    panelId: `competition-collection-${hub.id}-${value}`,
  }));
  const selectFilter = (key: string) => {
    const selected = filters.find((value) => value === key);
    if (selected) setFilter(selected);
  };
  const displayTabOptions = useCompactFilters
    ? [
        ...tabOptions.filter((option) => option.key === filter),
        ...tabOptions.filter((option) => option.key !== filter),
      ]
    : tabOptions;
  return (
    <>
      <div className="tw-flex tw-shrink-0 tw-items-center tw-gap-3 tw-bg-iron-950 tw-px-4 tw-py-1.5 md:tw-px-6">
        <div className="tw-relative tw-min-w-0 tw-flex-1">
          <div
            ref={filtersScrollerRef}
            data-competition-filters-scroll
            className={`tw-overflow-x-auto ${useCompactFilters ? "tw-no-scrollbar tw-scroll-px-0 tw-overscroll-x-contain" : "tw-scroll-px-10 tw-scrollbar-thin tw-scrollbar-track-iron-800 tw-scrollbar-thumb-iron-500"}`}
          >
            <div className="tw-w-max tw-pr-px [&_button]:tw-text-meta [&_button]:tw-font-medium">
              <TabToggleWithOverflow
                variant="compactPills"
                maxVisibleTabs={useCompactFilters ? 1 : tabOptions.length}
                options={displayTabOptions}
                activeKey={filter}
                onSelect={selectFilter}
              />
            </div>
          </div>
        </div>
        {canCreateCompetition && (
          <Link
            href={getCompetitionRoute(hub.id, "new")}
            onNavigate={(event) => {
              if (globalThis.location.pathname !== getCompetitionsRoute(hub.id))
                return;
              // Let the mounted wave shell show the dialog without replacing the list.
              event.preventDefault();
              globalThis.history.pushState(
                { decisionListWaveId: hub.id },
                "",
                getCompetitionRoute(hub.id, "new")
              );
            }}
            className={createClassName}
            aria-label={
              isMobileViewport ? t(locale, "competitions.new") : undefined
            }
          >
            {createContent}
          </Link>
        )}
      </div>
      <div
        id={panelId}
        role="tabpanel"
        aria-label={t(locale, `competitions.${filter}`)}
        className="tw-min-h-0 tw-flex-1 tw-overflow-y-auto tw-p-4 tw-scrollbar-thin tw-scrollbar-track-transparent tw-scrollbar-thumb-white/10 hover:tw-scrollbar-thumb-white/15 sm:tw-px-6"
      >
        <div className="tw-mx-auto tw-max-w-5xl tw-space-y-5">
          {results}
          {query.hasNextPage && (
            <button
              type="button"
              className={COMPETITION_BUTTON}
              disabled={query.isFetchingNextPage}
              onClick={() => {
                void query.fetchNextPage();
              }}
            >
              {t(locale, "competitions.more")}
            </button>
          )}
        </div>
      </div>
    </>
  );
}
export default function CompetitionHub({
  waveId,
  embedded = false,
  behindEditor = false,
}: {
  readonly waveId: string;
  readonly embedded?: boolean;
  readonly behindEditor?: boolean;
}) {
  const locale = useBrowserLocale();
  const { isApp } = useDeviceInfo();
  const { waveViewStyle } = useLayout();
  const hub = useCompetitionHub(waveId);
  let content = <CompetitionState />;
  if (hub.isError)
    content = (
      <CompetitionState
        error
        retry={() => {
          void hub.refetch();
        }}
      />
    );
  else if (hub.data)
    content = (
      <CompetitionCollection hub={hub.data} behindEditor={behindEditor} />
    );
  return (
    <section
      style={embedded && isApp ? waveViewStyle : undefined}
      className="tw-flex tw-h-full tw-min-h-0 tw-flex-col max-lg:tw-bg-iron-950 [.capacitor-native_&]:tw-bg-iron-950"
      aria-labelledby={embedded ? undefined : "competition-hub-heading"}
      aria-label={embedded ? t(locale, "competitions.title") : undefined}
    >
      {!embedded && (
        <div className="tw-flex tw-shrink-0 tw-flex-wrap tw-items-center tw-justify-between tw-gap-3 tw-p-4 sm:tw-p-6">
          <div>
            <p className="tw-mb-1 tw-text-sm tw-text-iron-400">
              {hub.data?.name}
            </p>
            <h1
              id="competition-hub-heading"
              className="tw-m-0 tw-text-xl tw-font-semibold tw-text-iron-50"
            >
              {t(locale, "competitions.title")}
            </h1>
          </div>
          <Link href={getWavePathRoute(waveId)} className={COMPETITION_BUTTON}>
            {t(locale, "competitions.chat")}
          </Link>
        </div>
      )}
      {content}
    </section>
  );
}
