"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { DEFAULT_LOCALE, type SupportedLocale } from "@/i18n/locales";
import styles from "./UserStatsRow.module.css";
import {
  formatUserStatsRowInteger,
  formatUserStatsRowStatFloor,
  getUserStatsRowMessage,
} from "./user-stats-row.messages";

export enum UserStatsRowSize {
  SMALL = "SMALL",
  MEDIUM = "MEDIUM",
}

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
  /** False leaves the xTDH figure out. */
  readonly showXtdh?: boolean | undefined;
  /** How many identities rate NIC and Rep, shown under each figure. */
  readonly raters?: StatRaters | undefined;
  /**
   * The last counted TDH day, as "Thu 10 Dec": with it, TDH's change
   * shows under the figure as "+61,420 on Thu 10 Dec".
   */
  readonly tdhDay?: string | null | undefined;
}

export interface StatRaters {
  readonly nic: number | null;
  readonly rep: number | null;
}

function ratersOf(
  id: string,
  raters: StatRaters | undefined
): number | null | undefined {
  if (id === "nic") return raters?.nic;
  if (id === "rep") return raters?.rep;
  return undefined;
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
  showXtdh = true,
  raters,
  tdhDay,
}: UserStatsRowProps) {
  const profileHref = `/${encodeURIComponent(handle.toLowerCase())}`;
  const count = followersCount ?? 0;
  const followerLabel = getUserStatsRowMessage(
    count === 1
      ? "user.statsRow.labels.followers.one"
      : "user.statsRow.labels.followers.other",
    {},
    locale
  );
  const compact = size === UserStatsRowSize.SMALL;
  const rateSize = rateClassName ?? (compact ? "" : "tw-text-xs");
  const rateClasses = `${styles["rate"] ?? ""} ${rateSize}`;
  const followersValue = formatUserStatsRowInteger(count, locale);
  const followersActionLabel = {
    handle,
    value: followersValue,
    followersLabel: followerLabel,
  };
  const followersContent = (
    <>
      <span className={styles["value"]}>{followersValue}</span>{" "}
      <span className={styles["label"]}>{followerLabel}</span>
    </>
  );

  const stats = [
    { id: "tdh", path: "/collected", amount: tdh, rate: tdh_rate },
    { id: "xtdh", path: "/xtdh", amount: xtdh, rate: xtdh_rate },
    { id: "nic", path: "", amount: cic, rate: 0 },
    { id: "rep", path: "", amount: rep, rate: 0 },
  ] as const;
  const shownStats = showXtdh
    ? stats
    : stats.filter((stat) => stat.id !== "xtdh");

  return (
    <div className={`@container ${className}`}>
      <div
        className={compact ? styles["compact"] : styles["regular"]}
        style={raters ? { alignItems: "baseline" } : undefined}
      >
        {shownStats.map(({ id, path, amount, rate }) => {
          const value = formatUserStatsRowStatFloor(amount, locale);
          const showRate = (id === "tdh" || id === "xtdh") && rate > 0;
          const rateValue = showRate
            ? formatUserStatsRowStatFloor(rate, locale)
            : "";
          const linkLabel = getUserStatsRowMessage(
            showRate
              ? `user.statsRow.links.${id}WithRate`
              : `user.statsRow.links.${id}`,
            { handle, value, rate: rateValue },
            locale
          );

          const raterCount = ratersOf(id, raters);
          const rateUnder = id === "tdh" && showRate && !!tdhDay;
          const link = (
            <Link
              key={id}
              href={`${profileHref}${path}`}
              aria-label={linkLabel}
              className={styles["action"]}
            >
              <span className={styles["value"]}>{value}</span>{" "}
              <span className={styles["label"]}>
                {getUserStatsRowMessage(
                  `user.statsRow.labels.${id}`,
                  {},
                  locale
                )}
              </span>
              {showRate && !rateUnder && (
                <>
                  {" "}
                  <span className={rateClasses}>+{rateValue}</span>
                </>
              )}
            </Link>
          );
          if (rateUnder) {
            return (
              <span
                key={id}
                className="tw-inline-flex tw-flex-col"
                data-tdh-day=""
              >
                {link}
                <span className={rateClasses}>
                  {getUserStatsRowMessage(
                    "user.statsRow.rateOnDay",
                    { rate: rateValue, day: tdhDay },
                    locale
                  )}
                </span>
              </span>
            );
          }
          if (typeof raterCount !== "number") {
            return link;
          }
          return (
            <span
              key={id}
              className="tw-inline-flex tw-flex-col"
              data-raters={id}
            >
              {link}
              <span className="tw-text-xs tw-text-iron-500">
                {getUserStatsRowMessage(
                  raterCount === 1
                    ? "user.statsRow.raters.one"
                    : "user.statsRow.raters.other",
                  { count: formatUserStatsRowInteger(raterCount, locale) },
                  locale
                )}
              </span>
            </span>
          );
        })}

        {onFollowersClick ? (
          <button
            type="button"
            onClick={onFollowersClick}
            aria-label={getUserStatsRowMessage(
              "user.statsRow.buttons.followers",
              followersActionLabel,
              locale
            )}
            className={`tw-cursor-pointer tw-border-none tw-bg-transparent tw-p-0 ${styles["action"] ?? ""}`}
          >
            {followersContent}
          </button>
        ) : (
          <Link
            href={profileHref}
            aria-label={getUserStatsRowMessage(
              "user.statsRow.links.followers",
              followersActionLabel,
              locale
            )}
            className={styles["action"]}
          >
            {followersContent}
          </Link>
        )}
        {followingStat}
      </div>
    </div>
  );
}
