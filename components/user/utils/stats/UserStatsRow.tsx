"use client";

import { selectCountKey } from "@/i18n/count-key";
import Link from "next/link";
import type { ReactNode } from "react";
import { DEFAULT_LOCALE, type SupportedLocale } from "@/i18n/locales";
import { tRich } from "@/i18n/messages";
import type { WeekdayDateNames } from "@/lib/identity-page/weekdayDate";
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
  /** The xTDH figure; left out of the row when not given. */
  readonly xtdh?: number | undefined;
  readonly xtdh_rate?: number | undefined;
  readonly rep: number;
  readonly cic: number;
  readonly followersCount: number | null;
  readonly followingStat?: ReactNode;
  readonly profileHeader?: boolean;
  readonly className?: string | undefined;
  readonly size?: UserStatsRowSize | undefined;
  readonly rateClassName?: string | undefined;
  readonly onFollowersClick?: (() => void) | undefined;
  readonly locale?: SupportedLocale | undefined;
  /** How many identities rate NIC and Rep, shown under each figure. */
  readonly raters?: StatRaters | undefined;
  /**
   * The last counted TDH day, as "Thu 10 Dec": with it, TDH's change
   * shows under the figure as "+61,420 on Thu 10 Dec".
   */
  readonly tdhDay?: string | null | undefined;
  /**
   * The words a TDH day can be written with. Given, TDH's change sits under
   * the figure from the start, before the day is known, and an unseen copy
   * holds room for the widest day, so the row keeps its place when the day
   * comes.
   */
  readonly tdhDayNames?: WeekdayDateNames | undefined;
}

/**
 * Words drawn from a data attribute: they take their room on screen but
 * are not the page's text, so nothing that reads the page as text sees
 * them. The site's global styles place every ::before absolutely; this one
 * stays in the line, so its words take their room.
 */
function RoomWord({
  word,
  className = "",
}: {
  readonly word: string;
  readonly className?: string | undefined;
}) {
  return (
    <span
      className={`[&::before]:tw-static [&::before]:[content:attr(data-word)] ${className}`}
      data-word={word}
    />
  );
}

/** One cell, as wide as the widest of the words stacked in it. */
function Widest({ words }: { readonly words: readonly string[] }) {
  return (
    <span className="tw-inline-grid">
      {words.map((word) => (
        <RoomWord
          key={word}
          word={word}
          className="tw-col-start-1 tw-row-start-1"
        />
      ))}
    </span>
  );
}

/**
 * "+61,420 on Wed 28 Sep" as wide as any day makes it: every weekday
 * stacked in one cell and every month in another, so each takes the room
 * of its widest word, with a two-digit day between them.
 */
function TdhDayRoom({
  rate,
  names,
  locale,
}: {
  readonly rate: string;
  readonly names: WeekdayDateNames;
  readonly locale: SupportedLocale;
}) {
  const parts = tRich(locale, "user.statsRow.rateOnDay", {
    rate,
    day: (
      <span key="day">
        <Widest words={names.weekdays} />
        <RoomWord word={` ${names.day} `} />
        <Widest words={names.months} />
      </span>
    ),
  });
  return parts.map((part, i) =>
    typeof part === "string" ? <RoomWord key={i} word={part} /> : part
  );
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
  profileHeader = false,
  className = "",
  size = UserStatsRowSize.MEDIUM,
  rateClassName,
  onFollowersClick,
  locale = DEFAULT_LOCALE,
  raters,
  tdhDay,
  tdhDayNames,
}: UserStatsRowProps) {
  const profileHref = `/${encodeURIComponent(handle.toLowerCase())}`;
  const count = followersCount ?? 0;
  const followerLabel = getUserStatsRowMessage(
    selectCountKey(locale, count, {
      one: "user.statsRow.labels.followers.one",
      other: "user.statsRow.labels.followers.other",
    }),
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
    // The identity page has no xTDH section, so the figure opens nothing.
    { id: "xtdh", path: null, amount: xtdh ?? 0, rate: xtdh_rate ?? 0 },
    { id: "nic", path: "", amount: cic, rate: 0 },
    { id: "rep", path: "", amount: rep, rate: 0 },
  ] as const;
  const shownStats =
    xtdh === undefined ? stats.filter((stat) => stat.id !== "xtdh") : stats;

  const standardStyle = compact ? styles["compact"] : styles["regular"];
  return (
    <div
      className={`@container ${className}`}
      style={profileHeader ? { containerType: "inline-size" } : undefined}
    >
      <div
        className={profileHeader ? styles["header"] : standardStyle}
        style={raters ? { alignItems: "baseline" } : undefined}
      >
        {shownStats.map((stat) => {
          const { id, amount, rate } = stat;
          const value = formatUserStatsRowStatFloor(amount, locale);
          const showRate = (id === "tdh" || id === "xtdh") && rate > 0;
          const rateValue = showRate
            ? formatUserStatsRowStatFloor(rate, locale)
            : "";

          const raterCount = ratersOf(id, raters);
          const rateUnder =
            id === "tdh" && showRate && (!!tdhDay || !!tdhDayNames);
          const content = (
            <>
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
            </>
          );
          const link =
            stat.path === null ? (
              <span key={id} className={styles["stat"]}>
                {content}
              </span>
            ) : (
              <Link
                key={id}
                href={`${profileHref}${stat.path}`}
                aria-label={getUserStatsRowMessage(
                  showRate
                    ? `user.statsRow.links.${stat.id}WithRate`
                    : `user.statsRow.links.${stat.id}`,
                  { handle, value, rate: rateValue },
                  locale
                )}
                className={styles["action"]}
              >
                {content}
              </Link>
            );
          if (rateUnder) {
            const change = tdhDay
              ? getUserStatsRowMessage(
                  "user.statsRow.rateOnDay",
                  { rate: rateValue, day: tdhDay },
                  locale
                )
              : `+${rateValue}`;
            return (
              <span
                key={id}
                className="tw-inline-flex tw-flex-col"
                data-tdh-day=""
              >
                {link}
                {tdhDayNames ? (
                  // The change and the day's room in one cell, the room
                  // unseen and drawn from data attributes, so it isn't
                  // the page's text; tabular digits make any two-digit day
                  // as wide as the room's.
                  <span className="tw-grid">
                    <span
                      className={`${rateClasses} tw-col-start-1 tw-row-start-1 tw-tabular-nums`}
                      data-tdh-day-change=""
                    >
                      {change}
                    </span>
                    <span
                      aria-hidden="true"
                      className={`${rateClasses} tw-invisible tw-col-start-1 tw-row-start-1 tw-tabular-nums`}
                      data-tdh-day-room=""
                    >
                      <TdhDayRoom
                        rate={rateValue}
                        names={tdhDayNames}
                        locale={locale}
                      />
                    </span>
                  </span>
                ) : (
                  <span className={rateClasses} data-tdh-day-change="">
                    {change}
                  </span>
                )}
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
                  selectCountKey(locale, raterCount, {
                    one: "user.statsRow.raters.one",
                    other: "user.statsRow.raters.other",
                  }),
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
