"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/wave-thread";
import { t } from "@/i18n/messages";
import { RateChangeType } from "./DropListItemRateGive";
import { useContext } from "react";
import { AuthContext } from "@/components/auth/Auth";
import { ProfileConnectedStatus } from "@/entities/IProfile";

export default function DropListItemRateGiveChangeButton({
  type,
  canVote,
  handleMouseDown,
  handleMouseUp,
  isMobile = false,
}: {
  readonly type: RateChangeType;
  readonly canVote: boolean;
  readonly handleMouseDown: (changeType: RateChangeType) => void;
  readonly handleMouseUp: () => void;
  readonly isMobile?: boolean | undefined;
}) {
  const locale = useBrowserLocale();
  const { connectionStatus } = useContext(AuthContext);

  const svgpaths: Record<RateChangeType, string> = {
    [RateChangeType.INCREASE]: "M18 15L12 9L6 15",
    [RateChangeType.DECREASE]: "M6 9L12 15L18 9",
  };

  const ariaLabels: Record<RateChangeType, string> = {
    [RateChangeType.INCREASE]: t(locale, "waves.vote.choosePositive"),
    [RateChangeType.DECREASE]: t(locale, "waves.vote.decreaseLabel"),
  };

  const onMouseDown = () => {
    if (connectionStatus !== ProfileConnectedStatus.HAVE_PROFILE) {
      return;
    }
    handleMouseDown(type);
  };

  const onMouseUpOrLeave = () => {
    if (connectionStatus !== ProfileConnectedStatus.HAVE_PROFILE) {
      return;
    }
    handleMouseUp();
  };

  const getButtonClasses = (ratingAllowed: boolean) => {
    if (ratingAllowed) {
      return "focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-iron-700 tw-text-iron-300";
    }
    return "tw-text-iron-500";
  };

  const buttonClasses = getButtonClasses(canVote);

  return (
    <button
      type="button"
      onMouseDown={(e) => {
        e.stopPropagation();
        onMouseDown();
      }}
      onMouseUp={(e) => {
        e.stopPropagation();
        onMouseUpOrLeave();
      }}
      onMouseLeave={onMouseUpOrLeave}
      onClick={(e) => e.stopPropagation()}
      disabled={!canVote}
      aria-label={ariaLabels[type]}
      className={`tw-flex tw-items-center tw-justify-center tw-rounded-lg tw-border-0 tw-text-iron-300 tw-ring-1 tw-ring-iron-700/50 tw-transition-all tw-duration-300 ${
        isMobile
          ? "tw-size-10 tw-bg-iron-800 active:tw-scale-95 active:tw-bg-iron-600"
          : "tw-size-6 tw-bg-iron-900 hover:tw-bg-iron-800 hover:tw-text-iron-200 hover:tw-ring-iron-600/50"
      } tw-transition-all tw-duration-150 ${buttonClasses}`}
    >
      <svg
        className={`${
          isMobile ? "tw-size-6" : "tw-size-4"
        } tw-flex-shrink-0 tw-rotate-90`}
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d={svgpaths[type]}
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </button>
  );
}
