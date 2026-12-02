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
  const compact = size === UserStatsRowSize.SMALL;
  const rateSize = rateClassName ?? (compact ? "" : "tw-text-xs");
  const rateClasses = `${styles["rate"] ?? ""} ${rateSize}`;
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

  const stats = [
    {
      id: "tdh",
      href: `/${routeHandle}/collected`,
      ariaLabel: tdhLinkLabel,
      value: tdhValue,
      rate: tdh_rate > 0 ? tdhRateValue : null,
    },
    {
      id: "xtdh",
      href: `/${routeHandle}/xtdh`,
      ariaLabel: xtdhLinkLabel,
      value: xtdhValue,
      rate: xtdh_rate > 0 ? xtdhRateValue : null,
    },
    {
      id: "nic",
      href: `/${routeHandle}`,
      ariaLabel: getUserStatsRowMessage(
        "user.statsRow.links.nic",
        { handle, value: nicValue },
        locale
      ),
      value: nicValue,
      rate: null,
    },
    {
      id: "rep",
      href: `/${routeHandle}`,
      ariaLabel: getUserStatsRowMessage(
        "user.statsRow.links.rep",
        { handle, value: repValue },
        locale
      ),
      value: repValue,
      rate: null,
    },
  ] as const;

  return (
    <div className={`@container ${className}`}>
      <div className={compact ? styles["compact"] : styles["regular"]}>
        {stats.map(({ id, href, ariaLabel, value, rate }) => (
          <Link
            key={id}
            href={href}
            aria-label={ariaLabel}
            className={styles["action"]}
          >
            <span className={styles["value"]}>{value}</span>{" "}
            <span className={styles["label"]}>
              {getUserStatsRowMessage(`user.statsRow.labels.${id}`, {}, locale)}
            </span>
            {rate !== null && (
              <>
                {" "}
                <span className={rateClasses}>+{rate}</span>
              </>
            )}
          </Link>
        ))}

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
            <span className={styles["value"]}>{followersValue}</span>{" "}
            <span className={styles["label"]}>{followerLabel}</span>
          </button>
        ) : (
          <Link
            href={`/${routeHandle}`}
            aria-label={getUserStatsRowMessage(
              "user.statsRow.links.followers",
              followersActionLabel,
              locale
            )}
            className={styles["action"]}
          >
            <span className={styles["value"]}>{followersValue}</span>{" "}
            <span className={styles["label"]}>{followerLabel}</span>
          </Link>
        )}
        {followingStat}
      </div>
    </div>
  );
}
