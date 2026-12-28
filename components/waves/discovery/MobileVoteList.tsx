"use client";

import {
  ExploreWaveCompactMetrics,
  getWavePreviewContent,
  useExploreWaveDetails,
} from "@/components/home/explore-waves/ExploreWaveCard";
import ContentDisplay from "@/components/waves/drops/ContentDisplay";
import type { ApiActiveWaveVote } from "@/generated/models/ApiActiveWaveVote";
import { getScaledImageUri, ImageScale } from "@/helpers/image.helpers";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import useDeviceInfo from "@/hooks/useDeviceInfo";
import { useDisplayTimeZone } from "@/hooks/useDisplayTimeZone";
import { mapApiWaveOverviewToSidebarWave } from "@/services/api/waves-v2-api";
import {
  ChevronRightIcon,
  ClockIcon,
  FlagIcon,
  RectangleStackIcon,
} from "@heroicons/react/24/outline";
import Image from "next/image";
import Link from "next/link";
import { useId } from "react";
import { getActiveWaveVoteStatus } from "./active-wave-vote.helpers";
import { mobileVoteClasses } from "./ActiveVotesSkeleton";

const statusIcons = {
  submissions: RectangleStackIcon,
  ends: FlagIcon,
  decision: ClockIcon,
  open: ClockIcon,
};

const { list, row, entry, thumbnail, arrow } = mobileVoteClasses;

export function MobileVoteList({
  votes,
}: {
  readonly votes: readonly ApiActiveWaveVote[];
}) {
  const { isApp } = useDeviceInfo();
  const locale = useBrowserLocale();
  const zone = useDisplayTimeZone();
  return (
    <div className={list}>
      {votes.map((vote) => (
        <MobileVoteLink
          key={vote.wave.id}
          vote={vote}
          isApp={isApp}
          status={getActiveWaveVoteStatus(vote, locale, zone)}
        />
      ))}
    </div>
  );
}

function MobileVoteLink({
  vote,
  isApp,
  status,
}: {
  readonly vote: ApiActiveWaveVote;
  readonly isApp: boolean;
  readonly status: ReturnType<typeof getActiveWaveVoteStatus>;
}) {
  const wave = mapApiWaveOverviewToSidebarWave(vote.wave);
  const { waveHref, metrics, cardAriaLabel, imageAreaStyle } =
    useExploreWaveDetails(wave, { isApp, fullRep: true });
  const preview = getWavePreviewContent(wave, true);
  const detailsId = useId();
  const StatusIcon = statusIcons[status.kind];
  return (
    <Link
      href={waveHref}
      prefetch={false}
      aria-label={cardAriaLabel}
      aria-describedby={detailsId}
      data-home-action="Open wave"
      className={`${row} tw-group tw-block tw-no-underline focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-300 active:tw-bg-iron-900 desktop-hover:hover:tw-bg-iron-900 motion-safe:desktop-hover:tw-transition-colors motion-safe:desktop-hover:tw-duration-200`}
    >
      <span className={entry}>
        <span
          className={`${thumbnail} tw-ring-1 tw-ring-white/10`}
          style={imageAreaStyle}
        >
          {wave.picture && (
            <Image
              src={getScaledImageUri(wave.picture, ImageScale.W_200_H_200)}
              alt=""
              fill
              sizes="62px"
              className="tw-object-cover"
            />
          )}
        </span>
        <span className="tw-flex tw-min-w-0 tw-flex-1 tw-flex-col tw-gap-1">
          <bdi className="tw-break-words tw-text-base tw-font-semibold tw-leading-5 tw-tracking-[-0.035em] tw-text-iron-50 max-[350px]:tw-text-[15px] max-[350px]:tw-leading-[19px]">
            {wave.name}
          </bdi>
          <span
            id={detailsId}
            className="tw-flex tw-min-w-0 tw-flex-col tw-gap-1"
          >
            <span
              className={`tw-flex tw-items-center tw-gap-[5px] tw-text-xs tw-font-medium tw-leading-[17px] tw-tracking-[-0.01em] max-[350px]:tw-text-[11.5px] max-[350px]:tw-tracking-[-0.02em] ${vote.active_submission_count === 0 ? "tw-text-iron-400" : "tw-text-primary-300"}`}
            >
              <StatusIcon
                strokeWidth={1.8}
                className="tw-size-3.5 tw-shrink-0"
                aria-hidden="true"
              />
              {status.label}
            </span>
            {preview && (
              <ContentDisplay
                content={preview}
                linkify={false}
                shouldClamp={false}
                className="tw-flex tw-min-w-0 tw-items-start tw-gap-1 tw-overflow-hidden"
                textClassName="tw-line-clamp-1 tw-min-w-0 tw-break-words tw-text-[13px] tw-leading-[18px] tw-tracking-[-0.013em] tw-text-iron-400"
              />
            )}
          </span>
        </span>
        <span
          className={`${arrow} tw-text-iron-200 desktop-hover:group-hover:tw-bg-iron-800 motion-safe:desktop-hover:tw-transition-colors motion-safe:desktop-hover:tw-duration-200`}
        >
          <ChevronRightIcon
            strokeWidth={1.8}
            className="tw-size-[15px] rtl:tw-rotate-180"
            aria-hidden="true"
          />
        </span>
      </span>
      {metrics.length > 0 && (
        <span className="tw-mt-2.5 tw-block [&>span]:tw-justify-between [&>span]:tw-gap-x-2 [&_svg]:tw-block">
          <ExploreWaveCompactMetrics
            metrics={metrics}
            compact={false}
            horizontalOnMobile={false}
            artworkOverlay
          />
        </span>
      )}
    </Link>
  );
}
