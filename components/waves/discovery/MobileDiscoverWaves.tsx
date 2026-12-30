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
import "@/i18n/namespaces/wave-thread";
import {
  DiscoverActivityClock,
  DiscoverActivityRow,
  WaveActivityLabel,
} from "@/components/home/explore-waves/DiscoverActivity";
import { t } from "@/i18n/messages";
import type { SidebarWave } from "@/types/waves.types";
import { ArrowRightIcon, ChevronRightIcon } from "@heroicons/react/24/outline";
import Image from "next/image";
import Link from "next/link";
import { useId, useState, type ReactNode } from "react";
import { DiscoverScoresToggle } from "./DiscoverScoresToggle";
import { DiscoverResultsSkeleton } from "./DiscoverSkeleton";
import { MainStageArtwork } from "./MainStageArtwork";

export function MobileDiscoverWaves({
  waves,
  title,
  formula,
  home = false,
}: {
  readonly waves: readonly SidebarWave[];
  readonly title: string;
  readonly formula?: ReactNode;
  readonly home?: boolean;
}) {
  const [scores, setScores] = useState(false);
  const [first, ...rest] = waves;
  const ListTitle = home ? "h3" : "span";
  if (!first)
    return (
      <>
        {!home && <h1 className="tw-sr-only">{title}</h1>}
        <DiscoverResultsSkeleton />
      </>
    );
  return (
    <>
      {!home && <h1 className="tw-sr-only">{title}</h1>}
      <MobileWaveCard
        key={first.id}
        wave={first}
        featured
        scores={scores}
        cacheOnly={home}
      />
      <div className="tw-mt-3 tw-flex tw-flex-wrap tw-items-center tw-gap-x-2">
        <ListTitle
          aria-hidden={!home}
          className="tw-m-0 tw-min-w-0 tw-flex-1 tw-break-words tw-text-lg tw-font-semibold tw-leading-6 tw-tracking-tight tw-text-white"
        >
          {title}
        </ListTitle>
        <DiscoverScoresToggle
          scores={scores}
          onToggle={() => setScores(!scores)}
        />
        {formula}
      </div>
      <DiscoverActivityClock waves={rest}>
        <div className="tw-divide-x-0 tw-divide-y tw-divide-solid tw-divide-white/10 tw-@container/discover-grid">
          {rest.map((wave) => (
            <MobileWaveCard key={wave.id} wave={wave} scores={scores} />
          ))}
        </div>
      </DiscoverActivityClock>
    </>
  );
}

function MobileWaveCard({
  wave,
  featured = false,
  scores,
  cacheOnly = false,
}: {
  readonly wave: SidebarWave;
  readonly featured?: boolean;
  readonly scores: boolean;
  readonly cacheOnly?: boolean;
}) {
  const locale = useBrowserLocale();
  const { waveHref, metrics, cardAriaLabel, imageAreaStyle } =
    useExploreWaveDetails(wave, { fullRep: true });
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
      textClassName={`tw-min-w-0 tw-break-words tw-text-[13px] tw-leading-[18px] ${featured ? "tw-line-clamp-2 tw-text-iron-300" : "tw-line-clamp-1 tw-text-iron-300/80"}`}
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
        className={`${linkClass} tw-relative tw-isolate tw-flex-col tw-items-start tw-gap-3 tw-py-3 before:tw-pointer-events-none before:tw-absolute before:-tw-inset-x-2 before:tw-inset-y-1 before:-tw-z-10 before:tw-rounded-xl before:tw-content-[''] @[11rem]/discover-grid:tw-flex-row @[11rem]/discover-grid:tw-items-center desktop-hover:hover:before:tw-bg-iron-950 motion-safe:before:tw-transition-colors motion-safe:before:tw-duration-200`}
      >
        <span
          className="tw-relative tw-aspect-square tw-w-[clamp(3.5rem,17vw,4.25rem)] tw-max-w-full tw-shrink-0 tw-overflow-hidden tw-rounded-lg tw-bg-iron-950 tw-ring-1 tw-ring-white/10"
          style={imageAreaStyle}
        >
          {cover}
        </span>
        <span className="tw-flex tw-w-full tw-min-w-0 tw-flex-col tw-gap-1 @[11rem]/discover-grid:tw-flex-1">
          {heading}
          <span id={infoId} className="tw-flex tw-min-w-0 tw-flex-col tw-gap-1">
            {description}
            <DiscoverActivityRow wave={wave} mobile />
          </span>
          {details}
        </span>
        <span className="tw-hidden tw-size-7 tw-shrink-0 tw-place-items-center tw-rounded-full tw-bg-iron-900 tw-text-iron-200 @[11rem]/discover-grid:tw-grid">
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
        {wave.isDirectMessage ? (
          cover
        ) : (
          <MainStageArtwork
            wave={wave}
            fallback={cover}
            cacheOnly={cacheOnly}
          />
        )}
      </div>
      <Link
        data-home-action="Open wave"
        href={waveHref}
        prefetch={false}
        aria-labelledby={`${actionId} ${nameId}`}
        aria-describedby={preview ? `${infoId} ${activityId}` : activityId}
        className={`${linkClass} tw-group tw-relative tw-flex-col tw-pt-[clamp(8rem,40vw,14rem)] focus-visible:-tw-outline-offset-2`}
      >
        <span className="tw-relative tw-isolate tw-flex tw-flex-col tw-gap-1.5 tw-px-4 tw-pb-4 tw-pt-14 before:tw-absolute before:tw-inset-0 before:-tw-z-10 before:tw-bg-[linear-gradient(to_top,theme(colors.iron.950)_calc(100%_-_5rem),rgb(19_19_22/0.93)_calc(100%_-_3.5rem),transparent_100%)] before:tw-content-[''] desktop-hover:group-hover:before:tw-brightness-150 motion-safe:before:tw-transition-[filter] motion-safe:before:tw-duration-200 max-[350px]:tw-px-3">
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
              <WaveActivityLabel wave={wave} />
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
