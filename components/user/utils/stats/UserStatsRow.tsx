"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { DEFAULT_LOCALE, type SupportedLocale } from "@/i18n/locales";
import {
  formatUserStatsRowInteger,
  formatUserStatsRowStatFloor,
  getUserStatsRowMessage,
} from "./user-stats-row.messages";

export enum UserStatsRowSize {
  SMALL = "SMALL",
  MEDIUM = "MEDIUM",
}

const SIZE_CLASSES = {
  [UserStatsRowSize.SMALL]: {
    row: "tw-text-[13px]/[18px]",
    action: "tw-group/profile-stat tw-max-w-full",
    value: "tw-font-bold tw-text-iron-50",
    label:
      "tw-font-normal tw-text-iron-500 tw-underline-offset-2 desktop-hover:group-hover/profile-stat:tw-underline",
    rateSize: "",
    rateWeight: "tw-font-medium",
  },
  [UserStatsRowSize.MEDIUM]: {
    row: "sm:tw-gap-y-0.5 lg:tw-gap-x-6",
    action:
      "tw-transition tw-duration-300 tw-ease-out desktop-hover:hover:tw-underline",
    value: "tw-text-md tw-font-semibold tw-text-iron-200",
    label: "tw-text-md tw-font-medium tw-text-iron-500",
    rateSize: "tw-text-xs",
    rateWeight: "tw-font-semibold",
  },
};

interface UserStatsRowProps {
  readonly handle: string;
  readonly tdh: number;
  readonly tdh_rate: number;
  readonly xtdh: number;
  readonly xtdh_rate: number;
  readonly rep: number;
  readonly cic: number;
  readonly followersCount: number | null;
  readonly followingStat?: ReactNode;
  readonly className?: string | undefined;
  readonly size?: UserStatsRowSize | undefined;
  readonly rateClassName?: string | undefined;
  readonly onFollowersClick?: (() => void) | undefined;
  readonly locale?: SupportedLocale | undefined;
}

export default function UserStatsRow({
  handle,
  tdh,
  tdh_rate,
  xtdh,
  xtdh_rate,
  rep,
  cic,
  followersCount,
  followingStat,
  className = "",
  size = UserStatsRowSize.MEDIUM,
  rateClassName,
  onFollowersClick,
  locale = DEFAULT_LOCALE,
}: UserStatsRowProps) {
  const routeHandle = encodeURIComponent(handle.toLowerCase());
  const count = followersCount ?? 0;
  const followerLabel = getUserStatsRowMessage(
    count === 1
      ? "user.statsRow.labels.followers.one"
      : "user.statsRow.labels.followers.other",
    {},
    locale
  );
  const classes = SIZE_CLASSES[size];
  const rateClasses = `${rateClassName ?? classes.rateSize} ${classes.rateWeight} tw-text-emerald-500`;
  const actionClasses = `tw-no-underline ${classes.action}`;
  const tdhValue = formatUserStatsRowStatFloor(tdh, locale);
  const tdhRateValue = formatUserStatsRowStatFloor(tdh_rate, locale);
  const xtdhValue = formatUserStatsRowStatFloor(xtdh, locale);
  const xtdhRateValue = formatUserStatsRowStatFloor(xtdh_rate, locale);
  const nicValue = formatUserStatsRowStatFloor(cic, locale);
  const repValue = formatUserStatsRowStatFloor(rep, locale);
  const followersValue = formatUserStatsRowInteger(count, locale);
  const tdhLinkLabel = getUserStatsRowMessage(
    tdh_rate > 0
      ? "user.statsRow.links.tdhWithRate"
      : "user.statsRow.links.tdh",
    { handle, value: tdhValue, rate: tdhRateValue },
    locale
  );
  const xtdhLinkLabel = getUserStatsRowMessage(
    xtdh_rate > 0
      ? "user.statsRow.links.xtdhWithRate"
      : "user.statsRow.links.xtdh",
    { handle, value: xtdhValue, rate: xtdhRateValue },
    locale
  );
  const followersActionLabel = {
    handle,
    value: followersValue,
    followersLabel: followerLabel,
  };

  return (
    <div className={`@container ${className}`}>
      <div
        className={`tw-flex tw-flex-wrap tw-items-center tw-gap-x-4 tw-gap-y-1 ${classes.row}`}
      >
        <Link
          href={`/${routeHandle}/collected`}
          aria-label={tdhLinkLabel}
          className={actionClasses}
        >
          <span className={classes.value}>{tdhValue}</span>{" "}
          <span className={classes.label}>
            {getUserStatsRowMessage("user.statsRow.labels.tdh", {}, locale)}
          </span>
          {tdh_rate > 0 && (
            <>
              {" "}
              <span className={rateClasses}>+{tdhRateValue}</span>
            </>
          )}
        </Link>

        <Link
          href={`/${routeHandle}/xtdh`}
          aria-label={xtdhLinkLabel}
          className={actionClasses}
        >
          <span className={classes.value}>{xtdhValue}</span>{" "}
          <span className={classes.label}>
            {getUserStatsRowMessage("user.statsRow.labels.xtdh", {}, locale)}
          </span>
          {xtdh_rate > 0 && (
            <>
              {" "}
              <span className={rateClasses}>+{xtdhRateValue}</span>
            </>
          )}
        </Link>

        <Link
          href={`/${routeHandle}`}
          aria-label={getUserStatsRowMessage(
            "user.statsRow.links.nic",
            { handle, value: nicValue },
            locale
          )}
          className={actionClasses}
        >
          <span className={classes.value}>{nicValue}</span>{" "}
          <span className={classes.label}>
            {getUserStatsRowMessage("user.statsRow.labels.nic", {}, locale)}
          </span>
        </Link>

        <Link
          href={`/${routeHandle}`}
          aria-label={getUserStatsRowMessage(
            "user.statsRow.links.rep",
            { handle, value: repValue },
            locale
          )}
          className={actionClasses}
        >
          <span className={classes.value}>{repValue}</span>{" "}
          <span className={classes.label}>
            {getUserStatsRowMessage("user.statsRow.labels.rep", {}, locale)}
          </span>
        </Link>

        {onFollowersClick ? (
          <button
            type="button"
            onClick={onFollowersClick}
            aria-label={getUserStatsRowMessage(
              "user.statsRow.buttons.followers",
              followersActionLabel,
              locale
            )}
            className={`tw-cursor-pointer tw-border-none tw-bg-transparent tw-p-0 ${actionClasses}`}
          >
            <span className={classes.value}>{followersValue}</span>{" "}
            <span className={classes.label}>{followerLabel}</span>
          </button>
        ) : (
          <Link
            href={`/${routeHandle}`}
            aria-label={getUserStatsRowMessage(
              "user.statsRow.links.followers",
              followersActionLabel,
              locale
            )}
            className={actionClasses}
          >
            <span className={classes.value}>{followersValue}</span>{" "}
            <span className={classes.label}>{followerLabel}</span>
          </Link>
        )}
        {followingStat}
      </div>
    </div>
  );
}
