"use client";

import "@/i18n/namespaces/wave-discovery-score";
import {
  ExploreWaveCompactMetrics,
  getWavePreviewContent,
  useExploreWaveDetails,
} from "@/components/home/explore-waves/ExploreWaveCard";
import { getButtonClasses } from "@/components/utils/button/buttonStyles";
import ContentDisplay from "@/components/waves/drops/ContentDisplay";
import { getScaledImageUri, ImageScale } from "@/helpers/image.helpers";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useVisibleInterval } from "@/hooks/usePageVisibility";
import { t } from "@/i18n/messages";
import type { SidebarWave } from "@/types/waves.types";
import {
  ArrowRightIcon,
  ChartBarIcon,
  ChevronRightIcon,
} from "@heroicons/react/24/outline";
import Image from "next/image";
import Link from "next/link";
import { useId, useState, type ReactNode } from "react";
import { MainStageArtwork } from "./MainStageArtwork";

const MINUTE_MS = 60_000;
const RECENT_DROP_MS = 10 * MINUTE_MS;

function highlightRecentTime(
  label: string,
  timestamp: number | null,
  now: number | undefined
) {
  if (timestamp === null || now === undefined) return label;
  const age = now - timestamp;
  if (!Number.isFinite(age) || age < 0 || age >= RECENT_DROP_MS) return label;

  // Keep the entire translated time phrase, including any prefix or suffix.
  const divider = label.indexOf(" · ");
  if (divider < 1) return label;
  return (
    <>
      <time
        dateTime={new Date(timestamp).toISOString()}
        className="tw-text-emerald-400"
      >
        {label.slice(0, divider)}
      </time>
      {label.slice(divider)}
    </>
  );
}

export function MobileDiscoverWaves({
  waves,
  title,
  formula,
}: {
  readonly waves: readonly SidebarWave[];
  readonly title: string;
  readonly formula: ReactNode;
}) {
  const locale = useBrowserLocale();
  const [scores, setScores] = useState(false);
  const [first, ...rest] = waves;
  if (!first)
    return (
      <>
        <h1 className="tw-sr-only">{title}</h1>
        <div aria-hidden="true" className="tw-space-y-5">
          <div className="tw-h-[calc(clamp(8rem,40vw,14rem)_+_12rem)] tw-rounded-xl tw-bg-iron-950" />
          <div className="tw-h-6 tw-w-1/2 tw-rounded-lg tw-bg-iron-950" />
          {[0, 1, 2].map((index) => (
            <div key={index} className="tw-h-16 tw-rounded-lg tw-bg-iron-950" />
          ))}
        </div>
      </>
    );
  return (
    <>
      <h1 className="tw-sr-only">{title}</h1>
      <MobileWaveCard key={first.id} wave={first} featured scores={scores} />
      <div className="tw-mt-3 tw-flex tw-flex-wrap tw-items-center tw-gap-x-2">
        <span
          aria-hidden="true"
          className="tw-m-0 tw-min-w-0 tw-flex-1 tw-break-words tw-text-lg tw-font-semibold tw-leading-6 tw-tracking-tight tw-text-white"
        >
          {title}
        </span>
        <button
          type="button"
          aria-pressed={scores}
          onClick={() => setScores(!scores)}
          className="tw-flex tw-min-h-11 tw-items-center tw-gap-1.5 tw-rounded-lg tw-border-0 tw-bg-transparent tw-px-1 tw-text-xs tw-font-medium tw-text-iron-400 aria-pressed:tw-text-primary-300 aria-pressed:tw-underline focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-300"
        >
          <ChartBarIcon className="tw-size-4" aria-hidden="true" />
          {t(locale, "waveDiscoveryScore.labels.scores")}
        </button>
        {formula}
      </div>
      <MobileDiscussionRows waves={rest} scores={scores} />
    </>
  );
}

function MobileDiscussionRows({
  waves,
  scores,
}: {
  readonly waves: readonly SidebarWave[];
  readonly scores: boolean;
}) {
  const [now, setNow] = useState(() => Date.now());
  const nextTick = waves.reduce((delay, wave) => {
    if (wave.latestDropTimestamp === null) return delay;
    const remaining = wave.latestDropTimestamp + RECENT_DROP_MS - now;
    return remaining > 0 ? Math.min(delay, remaining) : delay;
  }, MINUTE_MS);
  useVisibleInterval(() => setNow(Date.now()), waves.length ? nextTick : null);

  return (
    <div className="tw-divide-x-0 tw-divide-y tw-divide-solid tw-divide-white/10">
      {waves.map((wave) => (
        <MobileWaveCard
          key={wave.id}
          wave={wave}
          scores={scores}
          activityNow={now}
        />
      ))}
    </div>
  );
}

function MobileWaveCard({
  wave,
  featured = false,
  scores,
  activityNow,
}: {
  readonly wave: SidebarWave;
  readonly featured?: boolean;
  readonly scores: boolean;
  readonly activityNow?: number;
}) {
  const locale = useBrowserLocale();
  const { waveHref, activity, metrics, cardAriaLabel, imageAreaStyle } =
    useExploreWaveDetails(wave, { fullRep: true, activityNow });
  const preview = getWavePreviewContent(wave, true);
  const infoId = useId();
  const activityId = useId();
  const nameId = useId();
  const actionId = useId();
  const cover = wave.picture && (
    <Image
      fill
      loading={featured ? "eager" : "lazy"}
      sizes={featured ? "100vw" : "68px"}
      src={getScaledImageUri(wave.picture, ImageScale.AUTOx450)}
      alt={t(locale, "waves.explore.card.coverAlt", { waveName: wave.name })}
      className="tw-object-cover"
    />
  );
  const openLabel = t(locale, "waves.discoveryScore.results.openWaveLink");
  const heading = (
    <span
      id={nameId}
      className={
        featured
          ? "tw-break-words tw-text-[clamp(1.1875rem,5.75vw,1.5rem)] tw-font-semibold tw-leading-tight tw-tracking-[-0.035em] tw-text-white"
          : "tw-break-words tw-text-base tw-font-semibold tw-leading-5 tw-tracking-tight tw-text-iron-50"
      }
    >
      {wave.name}
    </span>
  );
  const description = preview && (
    <ContentDisplay
      content={preview}
      linkify={false}
      shouldClamp={false}
      className="tw-flex tw-min-w-0 tw-items-start tw-gap-1 tw-overflow-hidden"
      textClassName={`tw-line-clamp-2 tw-min-w-0 tw-break-words tw-text-[13px] tw-leading-[18px] ${featured ? "tw-text-iron-300" : "tw-text-iron-300/80"}`}
    />
  );
  const details = scores && metrics.length > 0 && (
    <ExploreWaveCompactMetrics
      metrics={metrics}
      compact={false}
      horizontalOnMobile={false}
      artworkOverlay
    />
  );
  const linkClass =
    "tw-flex tw-min-w-0 tw-no-underline focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-300 active:tw-bg-iron-900/60";
  if (!featured)
    return (
      <Link
        href={waveHref}
        prefetch={false}
        data-home-action="Open wave"
        aria-label={cardAriaLabel}
        aria-describedby={infoId}
        className={`${linkClass} tw-items-center tw-gap-3 tw-py-3`}
      >
        <span
          className="tw-relative tw-size-[clamp(3.5rem,17vw,4.25rem)] tw-shrink-0 tw-overflow-hidden tw-rounded-lg tw-bg-iron-950 tw-ring-1 tw-ring-white/10"
          style={imageAreaStyle}
        >
          {cover}
        </span>
        <span className="tw-flex tw-min-w-0 tw-flex-1 tw-flex-col tw-gap-1">
          {heading}
          <span id={infoId} className="tw-flex tw-min-w-0 tw-flex-col tw-gap-1">
            {description}
            <span className="tw-text-xs tw-text-iron-400">
              {highlightRecentTime(
                activity,
                wave.latestDropTimestamp,
                activityNow
              )}
            </span>
          </span>
          {details}
        </span>
        <span className="tw-grid tw-size-7 tw-shrink-0 tw-place-items-center tw-rounded-full tw-bg-iron-900 tw-text-iron-200">
          <ChevronRightIcon className="tw-size-4" aria-hidden="true" />
        </span>
      </Link>
    );
  return (
    <div className="tw-relative tw-isolate tw-overflow-hidden tw-rounded-xl tw-bg-iron-950 tw-ring-1 tw-ring-white/10">
      <div
        className="tw-absolute tw-inset-x-0 tw-top-0 tw-h-[clamp(12rem,60vw,21rem)]"
        style={imageAreaStyle}
      >
        {cover}
        {!wave.isDirectMessage && <MainStageArtwork wave={wave} />}
      </div>
      <Link
        data-home-action="Open wave"
        href={waveHref}
        prefetch={false}
        aria-labelledby={`${actionId} ${nameId}`}
        aria-describedby={preview ? `${infoId} ${activityId}` : activityId}
        className={`${linkClass} tw-relative tw-flex-col tw-pt-[clamp(8rem,40vw,14rem)] focus-visible:-tw-outline-offset-2`}
      >
        <span className="tw-flex tw-flex-col tw-gap-1.5 tw-bg-[linear-gradient(to_top,theme(colors.iron.950)_calc(100%_-_5rem),rgb(19_19_22/0.93)_calc(100%_-_3.5rem),transparent_100%)] tw-px-4 tw-pb-4 tw-pt-14 max-[350px]:tw-px-3">
          {heading}
          {description && <span id={infoId}>{description}</span>}
          {details}
          <span className="tw-mt-2 tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-2">
            <span
              id={actionId}
              className={getButtonClasses({
                variant: "primary",
                size: "lg",
                className:
                  "max-sm:tw-max-w-full max-sm:tw-whitespace-normal max-sm:tw-break-words max-[380px]:tw-px-3 max-[380px]:tw-text-xs",
              })}
            >
              {openLabel}
              <ArrowRightIcon className="tw-size-4" aria-hidden="true" />
            </span>
            <span
              id={activityId}
              className="tw-text-xs tw-font-medium tw-text-iron-300"
            >
              {activity}
              {metrics.map((metric) => (
                <span className="tw-sr-only" key={metric.kind}>
                  {" "}
                  {metric.ariaLabel}
                </span>
              ))}
            </span>
          </span>
        </span>
      </Link>
    </div>
  );
}
