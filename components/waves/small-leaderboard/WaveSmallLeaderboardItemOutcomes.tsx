"use client";

import React, { useId, useRef, useState } from "react";
import BodyPortalTooltip from "@/components/utils/tooltip/BodyPortalTooltip";
import type { ApiDrop } from "@/generated/models/ApiDrop";
import { buildTooltipId, TOOLTIP_STYLES } from "@/helpers/tooltip.helpers";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import useIsTouchDevice from "@/hooks/useIsTouchDevice";
import { useWaveRankReward } from "@/hooks/waves/useWaveRankReward";
import { formatList, formatNumber } from "@/i18n/format";
import "@/i18n/namespaces/wave-thread";
import { getMessageLocale, t } from "@/i18n/messages";

interface WaveSmallLeaderboardItemOutcomesProps {
  readonly drop: ApiDrop;
  readonly isMobile?: boolean | undefined;
  readonly outcomesVisible?: boolean | undefined;
}

const WaveSmallLeaderboardItemOutcomesContent: React.FC<
  WaveSmallLeaderboardItemOutcomesProps
> = ({ drop }) => {
  const rewards = useWaveRankReward({ waveId: drop.wave.id, rank: drop.rank });
  if (rewards.isLoading) {
    return (
      <div className="tw-h-6 tw-w-16 tw-animate-pulse tw-rounded-lg tw-bg-iron-800" />
    );
  }
  if (
    !rewards.nicTotal &&
    !rewards.repTotal &&
    !rewards.manualOutcomes.length
  ) {
    return null;
  }

  return <OutcomeTrigger dropId={drop.id} rewards={rewards} />;
};

function OutcomeTrigger({
  dropId,
  rewards,
}: {
  readonly dropId: string;
  readonly rewards: ReturnType<typeof useWaveRankReward>;
}) {
  const { nicTotal, repTotal, manualOutcomes } = rewards;
  const locale = useBrowserLocale();
  const isTouch = useIsTouchDevice();
  const anchorId = buildTooltipId("wave-outcomes", dropId, useId());
  const descriptionId = `${anchorId}-description`;
  const [openedBy, setOpenedBy] = useState<"active" | "hover" | null>(null);
  const isOpen = openedBy !== null;
  // Moving the pointer away must not dismiss a keyboard or tap disclosure.
  const hoverEnabled = !isTouch && openedBy !== "active";
  const closeOnTap = useRef(false);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === "Enter" || event.key === " ") {
      event.stopPropagation();
      closeOnTap.current = false;
    } else if (event.key === "Escape" && isOpen) {
      event.stopPropagation();
      setOpenedBy(null);
    }
  };

  const label = t(locale, "waves.leaderboard.podium.outcome");
  const labelLocale = getMessageLocale(
    locale,
    "waves.leaderboard.podium.outcome"
  );
  const nic = nicTotal ? formatNumber(locale, nicTotal) : null;
  const rep = repTotal ? formatNumber(locale, repTotal) : null;
  const description = formatList(locale, [
    ...(nic ? [`NIC ${nic}`] : []),
    ...(rep ? [`Rep ${rep}`] : []),
    ...manualOutcomes,
  ]);

  const tooltipContent = (
    <div className="tw-min-w-0 tw-space-y-3 tw-p-3 [overflow-wrap:anywhere]">
      <div className="tw-space-y-2">
        <span
          lang={labelLocale}
          className="tw-text-xs tw-font-medium tw-text-iron-300"
        >
          {label}
        </span>
        <div className="tw-space-y-1.5">
          {nic && (
            <div className="tw-flex tw-items-center tw-justify-between tw-gap-3">
              <span className="tw-text-xs tw-font-medium tw-text-iron-300">
                NIC
              </span>
              <span className="tw-text-xs tw-font-medium tw-text-blue-200/90">
                {nic}
              </span>
            </div>
          )}
          {rep && (
            <div className="tw-flex tw-items-center tw-justify-between tw-gap-3">
              <span className="tw-text-xs tw-font-medium tw-text-iron-300">
                Rep
              </span>
              <span className="tw-text-xs tw-font-medium tw-text-purple-200/90">
                {rep}
              </span>
            </div>
          )}
          {manualOutcomes.map((outcome) => (
            <div
              key={outcome}
              className="tw-flex tw-items-center tw-justify-between"
            >
              <span className="tw-text-xs tw-font-medium tw-text-amber-100/90">
                {outcome}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );

  return (
    // Portal clicks also bubble through the card's React tree.
    <div
      className="tw-contents"
      role="presentation"
      onClick={(event) => event.stopPropagation()}
    >
      <button
        type="button"
        id={anchorId}
        lang={labelLocale}
        aria-describedby={descriptionId}
        onPointerDown={(event) => {
          // A tap can focus the button before click. Remember its prior state.
          closeOnTap.current =
            isOpen && (isTouch || event.pointerType === "touch");
        }}
        onPointerCancel={() => {
          closeOnTap.current = false;
        }}
        onFocus={() => setOpenedBy("active")}
        onBlur={() => setOpenedBy(null)}
        onKeyDown={handleKeyDown}
        onClick={(event) => {
          // Some touch browsers skip focus on tap. Blur any previous trigger.
          if (!closeOnTap.current)
            event.currentTarget.focus({ preventScroll: true });
          setOpenedBy(closeOnTap.current ? null : "active");
          closeOnTap.current = false;
        }}
        className="tw-flex tw-min-h-7 tw-cursor-pointer tw-items-center tw-rounded-lg tw-border tw-border-solid tw-border-iron-500 tw-bg-iron-900/60 tw-px-3 tw-py-1.5 tw-backdrop-blur-sm tw-transition-colors tw-duration-200 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-300 desktop-hover:hover:tw-border-iron-400 desktop-hover:hover:tw-bg-iron-800/60"
      >
        <span className="tw-text-xs tw-font-medium tw-text-iron-300">
          {label}
        </span>
      </button>
      <span id={descriptionId} lang={locale} hidden>
        {description}
      </span>
      {/* Binding by selector keeps react-tooltip from appending a second description. */}
      <BodyPortalTooltip
        className="tailwind-scope"
        anchorSelect={`#${anchorId}`}
        isOpen={isOpen}
        setIsOpen={(show) =>
          setOpenedBy((current) => (show ? (current ?? "hover") : null))
        }
        place="top"
        offset={8}
        opacity={1}
        clickable
        openEvents={{ mouseenter: hoverEnabled }}
        closeEvents={{ mouseleave: hoverEnabled }}
        globalCloseEvents={{ escape: true, clickOutsideAnchor: true }}
        style={{
          ...TOOLTIP_STYLES,
          pointerEvents: "auto",
          minWidth: "min(200px, calc(100vw - 32px))",
          maxWidth: "min(360px, calc(100vw - 32px))",
          whiteSpace: "normal",
        }}
      >
        {tooltipContent}
      </BodyPortalTooltip>
    </div>
  );
}

export const WaveSmallLeaderboardItemOutcomes: React.FC<
  WaveSmallLeaderboardItemOutcomesProps
> = ({ outcomesVisible = true, ...props }) => {
  if (!outcomesVisible) {
    return null;
  }

  return <WaveSmallLeaderboardItemOutcomesContent {...props} />;
};
