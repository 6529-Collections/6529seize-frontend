"use client";

import { selectCountKey } from "@/i18n/count-key";
import clsx from "clsx";
import Link from "next/link";
import type { ReactNode } from "react";
import { DEFAULT_LOCALE, type SupportedLocale } from "@/i18n/locales";
import "@/i18n/namespaces/user-collected-stats";
import { tRich } from "@/i18n/messages";
import type { WeekdayDateNames } from "@/lib/identity-page/weekdayDate";
import styles from "./UserStatsRow.module.css";
import {
  formatRaters,
  formatUserStatsRowInteger,
  formatUserStatsRowStatFloor,
  getUserStatsRowMessage,
} from "./user-stats-row.messages";

export enum UserStatsRowSize {
  SMALL = "SMALL",
  MEDIUM = "MEDIUM",
}

const PROFILE_STAT_DETAIL_CLASS =
  "tw-text-xs tw-font-normal tw-proportional-nums tw-leading-[21px] md:tw-leading-6";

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
  readonly summary?: boolean;
  readonly className?: string | undefined;
  readonly size?: UserStatsRowSize | undefined;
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
 * Reserve space for the widest weekday and month and a two-digit day
 * before the date arrives.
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

export function TdhDayChange({
  rate,
  day: tdhDay,
  names: tdhDayNames,
  locale,
  className: rateClasses = "",
}: {
  readonly rate: number;
  readonly day?: string | null | undefined;
  readonly names?: WeekdayDateNames | undefined;
  readonly locale: SupportedLocale;
  readonly className?: string;
}) {
  const rateValue = formatUserStatsRowStatFloor(rate, locale);
  const change = tdhDay
    ? getUserStatsRowMessage(
        "user.statsRow.rateOnDay",
        { rate: rateValue, day: tdhDay },
        locale
      )
    : `+${rateValue}`;
  return tdhDayNames ? (
    // The change and the day's room in one cell, the room
    // unseen and drawn from data attributes, so it isn't
    // the page's text.
    <span className="tw-grid">
      <span
        className={`${rateClasses} tw-col-start-1 tw-row-start-1 tw-proportional-nums`}
        data-tdh-day-change=""
      >
        {change}
      </span>
      <span
        aria-hidden="true"
        className={`${rateClasses} tw-invisible tw-col-start-1 tw-row-start-1 tw-proportional-nums`}
        data-tdh-day-room=""
      >
        <TdhDayRoom rate={rateValue} names={tdhDayNames} locale={locale} />
      </span>
    </span>
  ) : (
    <span className={rateClasses} data-tdh-day-change="">
      {change}
    </span>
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
  summary = false,
  className = "",
  size = UserStatsRowSize.MEDIUM,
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
  const detailClasses = profileHeader
    ? PROFILE_STAT_DETAIL_CLASS
    : "tw-text-xs";
  const rateClasses = clsx(styles["rate"], !compact && detailClasses);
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
  const [tdhStat, , nicStat, repStat] = stats;
  const shownStats =
    summary || (profileHeader && xtdh === undefined)
      ? [tdhStat, repStat, nicStat]
      : stats.filter(({ id }) => id !== "xtdh" || xtdh !== undefined);

  const statItems = shownStats.map((stat) => {
    const { id, amount, rate } = stat;
    const value = formatUserStatsRowStatFloor(amount, locale);
    const showRate = (id === "tdh" || id === "xtdh") && rate > 0;
    const rateValue = showRate ? formatUserStatsRowStatFloor(rate, locale) : "";

    const raterCount = ratersOf(id, raters);
    const rateUnder =
      id === "tdh" && showRate && (summary || !!tdhDay || !!tdhDayNames);
    const showDot = profileHeader && (id === "tdh" || id === "rep");
    const content = (
      <>
        <span className={styles["value"]}>{value}</span>{" "}
        <span
          className={clsx(
            styles["label"],
            showDot && "tw-inline-flex tw-items-center"
          )}
        >
          {getUserStatsRowMessage(`user.statsRow.labels.${id}`, {}, locale)}
          {showDot && (
            <span
              aria-hidden="true"
              className={`tw-ml-[7px] tw-inline-block tw-size-2 tw-shrink-0 tw-rounded-full ${id === "tdh" ? "tw-bg-[#72ecd2]" : "tw-bg-[#c1a5ff]"}`}
            />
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
      return (
        <span key={id} className="tw-inline-flex tw-flex-col" data-tdh-day="">
          {link}
          <TdhDayChange
            rate={rate}
            day={tdhDay}
            names={tdhDayNames}
            locale={locale}
            className={rateClasses}
          />
        </span>
      );
    }
    if (typeof raterCount !== "number") {
      return link;
    }
    return (
      <span key={id} className="tw-inline-flex tw-flex-col" data-raters={id}>
        {link}
        <span className={clsx("tw-text-iron-400", detailClasses)}>
          {formatRaters(raterCount, locale)}
        </span>
      </span>
    );
  });

  const followers = onFollowersClick ? (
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
  );

  const social = (
    <>
      {followers}
      {followingStat}
    </>
  );
  const socialStats =
    profileHeader || summary ? (
      <div className={styles["social"]}>{social}</div>
    ) : (
      social
    );

  if (summary) {
    return (
      <div className={styles["summary"]}>
        {statItems}
        {socialStats}
      </div>
    );
  }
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
        {statItems}
        {socialStats}
      </div>
    </div>
  );
}
