import Link from "next/link";
import type { ReactNode } from "react";
import { LIST_LINK, QUIET_BUTTON } from "@/components/museum/catalogue/styles";
import { formatInteger, formatNumber, formatTime } from "@/i18n/format";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import type {
  CatalogueTally,
  CatalogueVote,
} from "@/lib/museum/catalogue/types";
import { ReadingSection } from "../_reading/ReadingParts";
import { museumDate } from "../_reading/museumText";

const locale = DEFAULT_LOCALE;

/** Votes the table shows before the rest fold away under a disclosure. */
const VOTES_SHOWN = 25;

const NOTE = "tw-m-0 tw-mt-4 tw-text-base tw-leading-7 tw-text-iron-300";
const CELL =
  "tw-min-w-0 tw-max-w-full tw-py-0.5 tw-align-top @[19rem]/votes:tw-px-[min(0.5rem,1.5vw)] @[19rem]/votes:tw-py-2 @[32rem]/votes:tw-px-[min(0.75rem,1.5vw)]";
const NUMBER_CELL = `${CELL} tw-ml-auto tw-text-right tw-tabular-nums`;
const HEADING_CELL = "tw-font-semibold tw-text-iron-100";
/** On narrow tables the last vote time moves under the voter's name. */
const WIDE_CELL = "tw-hidden @[32rem]/votes:tw-table-cell";
/**
 * The site gives elements an empty ::before and ::after. Inside a table they
 * become anonymous cells, which a fixed layout widens into empty columns, so
 * the table, its sections and its rows turn them off.
 */
const NO_PSEUDO = "before:tw-content-none after:tw-content-none";
// Below 19rem the name takes the first line. The vote and its amount
// can then share a line or use the whole width for a long number.
const ROW = `${NO_PSEUDO} tw-flex tw-flex-wrap tw-items-baseline tw-justify-between tw-gap-x-1 tw-py-2 @[19rem]/votes:tw-table-row @[19rem]/votes:tw-py-0`;
const VOTER_CELL = `${CELL} tw-w-full @[19rem]/votes:tw-w-auto`;
const NARROW_LINE = "tw-block @[32rem]/votes:tw-hidden";
const SECOND_LINE = "tw-text-xs tw-font-normal tw-leading-5 tw-text-iron-400";

/** An ISO time as a UTC instant; null when it is not one. */
function utcIsoOf(value: string | null): string | null {
  const time = Date.parse(value ?? "");
  return Number.isNaN(time) ? null : new Date(time).toISOString();
}

/** "27 August 2026", the UTC day of an ISO time, as a `<time>`. */
function VoteDate({ value }: Readonly<{ value: string }>) {
  const iso = utcIsoOf(value);
  const date = museumDate(iso);
  return date === null ? null : <time dateTime={iso ?? value}>{date}</time>;
}

/** "26 August 2026, 08:11": a vote's UTC day and time. */
function voteTimeText(iso: string): string | null {
  const date = museumDate(iso);
  if (date === null) return null;
  const time = formatTime(locale, iso, {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: "UTC",
  });
  return time === ""
    ? date
    : t(locale, "museum.catalogue.decisions.vote.time", { date, time });
}

function tdhText(amount: number): string {
  return t(locale, "museum.catalogue.decisions.vote.tdh", {
    amount: formatInteger(locale, amount),
  });
}

const ONES = [
  "",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
  "ten",
  "eleven",
  "twelve",
  "thirteen",
  "fourteen",
  "fifteen",
  "sixteen",
  "seventeen",
  "eighteen",
  "nineteen",
] as const;
const TENS = [
  "",
  "",
  "twenty",
  "thirty",
  "forty",
  "fifty",
  "sixty",
  "seventy",
  "eighty",
  "ninety",
] as const;

/** A whole number from 1 to 99 in words, as the house style writes numbers in prose. */
function numberInWords(value: number): string {
  if (value < 20) return ONES[value]!;
  const ones = ONES[value % 10]!;
  return ones === ""
    ? TENS[Math.floor(value / 10)]!
    : `${TENS[Math.floor(value / 10)]!}-${ones}`;
}

/** A count that opens a sentence: "Ten", in words below a hundred, else "108". */
function countText(count: number): string {
  if (count >= 100) return formatInteger(locale, count);
  const words = numberInWords(count);
  return `${words.charAt(0).toUpperCase()}${words.slice(1)}`;
}

/**
 * "twenty-four hours": a span of the Wave's rules, in words for a whole
 * number of hours below a hundred, else in figures.
 */
function periodText(milliseconds: number): string {
  const hours = milliseconds / 3_600_000;
  if (Number.isInteger(hours) && hours >= 1 && hours < 100) {
    return hours === 1 ? "one hour" : `${numberInWords(hours)} hours`;
  }
  return formatNumber(locale, hours, {
    style: "unit",
    unit: "hour",
    unitDisplay: "long",
    maximumFractionDigits: 1,
  });
}

/** For, against, or withdrawn: a vote set back to 0 before the time lock began. */
function directionText(vote: CatalogueVote): string {
  if (vote.direction === "withdrawn") {
    return t(locale, "museum.catalogue.decisions.vote.withdrawn");
  }
  return t(
    locale,
    vote.direction === "for"
      ? "museum.catalogue.decisions.vote.for"
      : "museum.catalogue.decisions.vote.against"
  );
}

/** The voter's 6529.io profile, by handle, else by primary wallet. */
function VoterLink({ vote }: Readonly<{ vote: CatalogueVote }>) {
  const name = vote.handle ?? vote.wallet;
  if (name === null) return null;
  return (
    <Link
      href={`/${encodeURIComponent(name)}`}
      prefetch={false}
      className={`${LIST_LINK} ${vote.handle === null ? "tw-break-all tw-font-mono tw-text-xs" : ""}`}
    >
      {name}
    </Link>
  );
}

/**
 * The columns every vote table shares, so the rows under the disclosure
 * line up with those above it. Reserve a share for the voter at every
 * text size. Fixed rem widths could consume the entire row at 200%.
 */
function VoteColumns() {
  return (
    <colgroup className="tw-hidden @[19rem]/votes:tw-table-column-group">
      <col />
      <col className="tw-w-[28%] @[32rem]/votes:tw-w-[20%]" />
      <col className="tw-w-[38%] @[32rem]/votes:tw-w-[26%]" />
      <col className="tw-hidden @[32rem]/votes:tw-table-column @[32rem]/votes:tw-w-[30%]" />
    </colgroup>
  );
}

function VoteRow({
  vote,
  votingOpen,
}: Readonly<{ vote: CatalogueVote; votingOpen: boolean }>) {
  const iso = utcIsoOf(vote.lastVotedAt);
  const time = iso === null ? null : voteTimeText(iso);
  const stamp = time === null ? null : <time dateTime={iso ?? ""}>{time}</time>;
  // While voting is open nothing has been counted, so the vote shows as set.
  const cast = !votingOpen && vote.cast !== vote.counted;
  return (
    <tr
      className={`${ROW} tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-iron-800`}
    >
      <th scope="row" className={`${VOTER_CELL} tw-font-normal`}>
        <VoterLink vote={vote} />
        {stamp === null ? null : (
          <span className={`${NARROW_LINE} ${SECOND_LINE}`}>{stamp}</span>
        )}
      </th>
      <td className={CELL}>{directionText(vote)}</td>
      <td className={NUMBER_CELL}>
        {formatInteger(locale, vote.counted)}
        {cast ? (
          <span className={`tw-block tw-whitespace-normal ${SECOND_LINE}`}>
            {t(locale, "museum.catalogue.decisions.vote.cast", {
              amount: formatInteger(locale, vote.cast),
            })}
          </span>
        ) : null}
      </td>
      <td className={`${CELL} ${WIDE_CELL} tw-text-iron-300`}>{stamp}</td>
    </tr>
  );
}

/**
 * Vote rows stack when fixed columns would split the TDH figures. The table under the disclosure keeps its header for assistive
 * technology only, so the list reads as one table.
 */
function VoteTable({
  id,
  caption,
  headed,
  votes,
  votingOpen,
}: Readonly<{
  id: string;
  caption: string;
  headed: boolean;
  votes: readonly CatalogueVote[];
  votingOpen: boolean;
}>) {
  const time = t(locale, "museum.catalogue.decisions.vote.column.time");
  return (
    <table
      className={`${NO_PSEUDO} tw-w-full tw-table-fixed tw-border-collapse tw-text-left tw-text-sm tw-leading-6 tw-text-iron-200`}
    >
      <caption
        id={id}
        className={
          headed
            ? "tw-pb-3 tw-text-left tw-text-sm tw-font-medium tw-text-iron-300"
            : "tw-sr-only"
        }
      >
        {caption}
      </caption>
      <VoteColumns />
      <thead className={headed ? NO_PSEUDO : `${NO_PSEUDO} tw-sr-only`}>
        <tr className={ROW}>
          <th scope="col" className={`${VOTER_CELL} ${HEADING_CELL}`}>
            {t(locale, "museum.catalogue.decisions.vote.column.voter")}
            <span className={`${NARROW_LINE} ${SECOND_LINE}`}>{time}</span>
          </th>
          <th scope="col" className={`${CELL} ${HEADING_CELL}`}>
            {t(locale, "museum.catalogue.decisions.vote.column.vote")}
          </th>
          <th scope="col" className={`${NUMBER_CELL} ${HEADING_CELL}`}>
            {t(
              locale,
              votingOpen
                ? "museum.catalogue.decisions.vote.column.tdh"
                : "museum.catalogue.decisions.vote.column.counted"
            )}
          </th>
          <th scope="col" className={`${CELL} ${WIDE_CELL} ${HEADING_CELL}`}>
            {time}
          </th>
        </tr>
      </thead>
      <tbody className={NO_PSEUDO}>
        {votes.map((vote) => (
          <VoteRow
            key={vote.profileId ?? vote.wallet ?? vote.handle}
            vote={vote}
            votingOpen={votingOpen}
          />
        ))}
      </tbody>
    </table>
  );
}

interface VoteFact {
  readonly label: string;
  readonly value: ReactNode;
}

/**
 * Labelled figures, each label on its value's baseline. Prominent ones (the
 * close date and the totals) are set larger than the rest.
 */
function VoteFacts({
  facts,
  prominent,
}: Readonly<{ facts: readonly VoteFact[]; prominent: boolean }>) {
  if (facts.length === 0) return null;
  return (
    <dl
      className={`tw-m-0 tw-flex tw-flex-wrap tw-items-baseline tw-gap-y-1 ${prominent ? "tw-gap-x-8" : "tw-mt-2 tw-gap-x-6"}`}
    >
      {facts.map((fact) => (
        <div
          key={fact.label}
          className="tw-flex tw-min-w-0 tw-flex-wrap tw-items-baseline tw-gap-x-2"
        >
          <dt className="tw-text-sm tw-text-iron-400">{fact.label}</dt>
          <dd
            className={
              prominent
                ? "tw-m-0 tw-text-lg tw-font-semibold tw-tabular-nums tw-text-iron-50"
                : "tw-m-0 tw-text-sm tw-tabular-nums tw-text-iron-200"
            }
          >
            {fact.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** When the Wave decided and the TDH each way: what the eye lands on first. */
function headlineFacts(tally: CatalogueTally): VoteFact[] {
  const decided =
    tally.decidedAt === null || tally.votingOpen
      ? []
      : [
          {
            label: t(locale, "museum.catalogue.decisions.vote.decided"),
            value: <VoteDate value={tally.decidedAt} />,
          },
        ];
  return [
    ...decided,
    {
      label: t(locale, "museum.catalogue.decisions.vote.for"),
      value: tdhText(tally.tdhFor),
    },
    {
      label: t(locale, "museum.catalogue.decisions.vote.against"),
      value: tdhText(tally.tdhAgainst),
    },
  ];
}

/** When the proposal was posted, and how many voters the Wave counts. */
function detailFacts(tally: CatalogueTally): VoteFact[] {
  const proposed =
    tally.proposedAt === null
      ? []
      : [
          {
            label: t(locale, "museum.catalogue.decisions.vote.proposed"),
            value: <VoteDate value={tally.proposedAt} />,
          },
        ];
  return [
    ...proposed,
    {
      label: t(locale, "museum.catalogue.decisions.vote.voters"),
      value: formatInteger(locale, tally.voters),
    },
  ];
}

/** The net of the list, the Wave's own total and the gap between them. */
function totalFacts(tally: CatalogueTally): VoteFact[] {
  return [
    {
      label: t(locale, "museum.catalogue.decisions.vote.net"),
      value: tdhText(tally.tdhFor - tally.tdhAgainst),
    },
    {
      label: t(locale, "museum.catalogue.decisions.vote.stored"),
      value: tdhText(tally.storedTotal),
    },
    {
      label: t(locale, "museum.catalogue.decisions.vote.difference"),
      value: tdhText(Math.abs(tally.listMinusStored)),
    },
  ];
}

/** The approval Wave's rule, and on an open vote where the proposal stood. */
function ruleText(tally: CatalogueTally): string | null {
  if (tally.threshold === null) return null;
  const params = {
    threshold: formatInteger(locale, tally.threshold.tdh),
    duration: periodText(tally.threshold.holdMs),
  };
  return tally.votingOpen
    ? t(locale, "museum.catalogue.decisions.vote.ruleOpen", {
        ...params,
        total: formatInteger(locale, tally.storedTotal),
      })
    : t(locale, "museum.catalogue.decisions.vote.rule", params);
}

/**
 * Votes set back to 0: how many, what their date means, and that the Wave
 * leaves them out of its count of voters.
 */
function withdrawnText(tally: CatalogueTally): string | null {
  const count = tally.votes.filter(
    (vote) => vote.direction === "withdrawn"
  ).length;
  if (count === 0) return null;
  // Before the last hours of a decided vote, under its time lock; an open
  // vote, or one with no time lock, has no such span to name.
  const span =
    tally.votingOpen || tally.timeLockMs === null
      ? null
      : periodText(tally.timeLockMs);
  if (count === 1) {
    return span === null
      ? t(locale, "museum.catalogue.decisions.vote.withdrawnOnePlain")
      : t(locale, "museum.catalogue.decisions.vote.withdrawnOne", {
          period: span,
        });
  }
  const params = { count: countText(count) };
  return span === null
    ? t(locale, "museum.catalogue.decisions.vote.withdrawnManyPlain", params)
    : t(locale, "museum.catalogue.decisions.vote.withdrawnMany", {
        ...params,
        period: span,
      });
}

/**
 * Votes still set above 0 that counted 0 TDH: averaged over the time lock,
 * each came to less than a whole TDH. Only a decided vote counts.
 */
function zeroText(tally: CatalogueTally): string | null {
  if (tally.votingOpen || tally.timeLockMs === null) return null;
  const count = tally.votes.filter(
    (vote) => vote.direction !== "withdrawn" && vote.counted === 0
  ).length;
  if (count === 0) return null;
  const period = periodText(tally.timeLockMs);
  return count === 1
    ? t(locale, "museum.catalogue.decisions.vote.zeroOne", { period })
    : t(locale, "museum.catalogue.decisions.vote.zeroMany", {
        count: countText(count),
        period,
      });
}

/**
 * How the Wave weighs a late vote, then what the "cast" line under a counted
 * figure is, where any row has one. Only a decided vote has either.
 */
function timeLockText(tally: CatalogueTally): string | null {
  if (tally.votingOpen) return null;
  const parts: string[] = [];
  if (tally.timeLockMs !== null) {
    parts.push(
      t(locale, "museum.catalogue.decisions.vote.timeLock", {
        period: periodText(tally.timeLockMs),
      })
    );
  }
  if (tally.votes.some((vote) => vote.cast !== vote.counted)) {
    parts.push(t(locale, "museum.catalogue.decisions.vote.castNote"));
  }
  return parts.length === 0 ? null : parts.join(" ");
}

function VoteNote({ text }: Readonly<{ text: string | null }>) {
  return text === null ? null : <p className={NOTE}>{text}</p>;
}

/**
 * The Wave vote voter by voter: when it closed and the TDH each way, then
 * the Wave's rule, how it weighs a late vote and what a cast line is, the
 * Wave's own total where the list differs from it, the votes that count 0,
 * and each vote, the first 25 shown and the rest under a disclosure that
 * needs no script.
 */
export function VoteSection({ tally }: Readonly<{ tally: CatalogueTally }>) {
  const { votingOpen } = tally;
  const shown = tally.votes.slice(0, VOTES_SHOWN);
  const rest = tally.votes.slice(VOTES_SHOWN);
  const readDate = museumDate(utcIsoOf(tally.readAt));
  return (
    <ReadingSection
      id="vote"
      heading={t(locale, "museum.catalogue.decisions.vote.heading")}
    >
      <VoteFacts facts={headlineFacts(tally)} prominent />
      <VoteFacts facts={detailFacts(tally)} prominent={false} />
      <VoteNote
        text={
          !votingOpen || readDate === null
            ? null
            : t(locale, "museum.catalogue.decisions.vote.open", {
                date: readDate,
              })
        }
      />
      <VoteNote text={ruleText(tally)} />
      <VoteNote text={timeLockText(tally)} />
      {tally.listMinusStored === 0 ? null : (
        <div className="tw-mt-4">
          <VoteFacts facts={totalFacts(tally)} prominent={false} />
          <p className={NOTE}>
            {t(
              locale,
              votingOpen
                ? "museum.catalogue.decisions.vote.storedOpen"
                : "museum.catalogue.decisions.vote.storedDecided"
            )}
          </p>
        </div>
      )}
      <VoteNote text={withdrawnText(tally)} />
      <VoteNote text={zeroText(tally)} />
      {shown.length === 0 ? null : (
        <div className="tw-mt-6 tw-@container/votes">
          <VoteTable
            id="vote-table"
            caption={t(locale, "museum.catalogue.decisions.vote.caption")}
            headed
            votes={shown}
            votingOpen={votingOpen}
          />
        </div>
      )}
      {rest.length === 0 ? null : (
        <details className="tw-group tw-mt-4">
          <summary
            className={`${QUIET_BUTTON} tw-cursor-pointer tw-list-none [&::-webkit-details-marker]:tw-hidden`}
          >
            <span
              aria-hidden="true"
              className="tw-inline-block tw-transition-transform group-open:tw-rotate-90 motion-reduce:tw-transition-none"
            >
              ›
            </span>
            <span className="group-open:tw-hidden">
              {rest.length === 1
                ? t(locale, "museum.catalogue.decisions.vote.moreOne")
                : t(locale, "museum.catalogue.decisions.vote.more", {
                    count: formatInteger(locale, rest.length),
                  })}
            </span>
            <span className="tw-hidden group-open:tw-inline">
              {t(locale, "museum.catalogue.decisions.vote.fewer")}
            </span>
          </summary>
          <div className="tw-mt-4 tw-@container/votes">
            <VoteTable
              id="vote-table-more"
              caption={t(locale, "museum.catalogue.decisions.vote.moreCaption")}
              headed={false}
              votes={rest}
              votingOpen={votingOpen}
            />
          </div>
        </details>
      )}
      {votingOpen || readDate === null ? null : (
        <p className="tw-m-0 tw-mt-4 tw-text-sm tw-leading-6 tw-text-iron-400">
          {t(locale, "museum.catalogue.decisions.vote.names", {
            date: readDate,
          })}
        </p>
      )}
    </ReadingSection>
  );
}
