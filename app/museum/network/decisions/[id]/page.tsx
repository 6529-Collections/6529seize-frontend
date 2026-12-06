import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Fragment, type ReactNode } from "react";
import { Breadcrumbs } from "@/components/museum/catalogue/Breadcrumbs";
import { museumMetadata } from "@/components/museum/catalogue/metadata";
import { StatusLabel } from "@/components/museum/catalogue/StatusLabel";
import { WorkCard } from "@/components/museum/catalogue/WorkCard";
import {
  FOCUS_RING,
  LIST_LINK,
  SCROLL_AREA,
  TEXT_LINK,
} from "@/components/museum/catalogue/styles";
import { formatInteger, formatNumber, formatTime } from "@/i18n/format";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t, tRich, type MessageKey } from "@/i18n/messages";
import { museumRoutes } from "@/lib/museum/catalogue/routes";
import { getCatalogue } from "@/lib/museum/catalogue/runtime.server";
import type {
  Catalogue,
  CatalogueDecision,
  CatalogueLink,
  CatalogueTally,
  CatalogueVote,
} from "@/lib/museum/catalogue/types";
import {
  FactList,
  WorkGrid,
  type Fact,
} from "../../artists/_components/CatalogueParts";
import { findBySegment } from "../../_reading/params";
import {
  LinkList,
  ReadingHeader,
  ReadingPage,
  ReadingSection,
  ReadingUnavailable,
  RecordBlock,
  RichMessage,
} from "../../_reading/ReadingParts";
import {
  isEmptyLayout,
  layoutText,
  ReadingText,
} from "../../_reading/ReadingText";
import { textLinkResolver } from "../../_reading/textLinks";
import { listSegments, museumDate } from "../../_reading/museumText";
import {
  decisionDescription,
  decisionKindWord,
  decisionLead,
  decisionVotersText,
  leadEndsInSubjectStop,
  type DecisionLead,
} from "../decisionLead";
import { decisionWorks } from "../decisionList";
import {
  decisionName,
  decisionTitle,
} from "@/components/museum/catalogue/decisionName";
import { StandardsSection } from "@/components/museum/catalogue/standards/StandardsSection";

const locale = DEFAULT_LOCALE;

interface DecisionPageProps {
  readonly params: Promise<{ id: string }>;
}

type Loaded =
  | {
      readonly status: "ready";
      readonly catalogue: Catalogue;
      readonly decision: CatalogueDecision;
    }
  | { readonly status: "unavailable" }
  | { readonly status: "missing" };

async function loadDecision(
  params: DecisionPageProps["params"]
): Promise<Loaded> {
  const { id } = await params;
  const state = await getCatalogue();
  if (state.status !== "ready") return { status: "unavailable" };
  const decision = findBySegment(id, (value) =>
    state.catalogue.decisionById(value)
  );
  return decision === null
    ? { status: "missing" }
    : { status: "ready", catalogue: state.catalogue, decision };
}

export async function generateMetadata({
  params,
}: DecisionPageProps): Promise<Metadata> {
  await connection();
  const loaded = await loadDecision(params);
  if (loaded.status === "missing") notFound();
  if (loaded.status === "unavailable") {
    return museumMetadata({
      title: t(locale, "museum.catalogue.decisions.title"),
      description: t(locale, "museum.catalogue.decisions.description"),
      path: museumRoutes.decisions,
      robots: { index: false },
    });
  }
  const { decision } = loaded;
  return museumMetadata({
    title: decisionName(decision),
    description: decisionDescription(decision),
    path: decision.href,
  });
}

/** "On 18 November 2026 the 6529 Network voted to accept the gift of …". */
function LeadSentence({ lead }: Readonly<{ lead: DecisionLead }>) {
  const date = museumDate(lead.date);
  const subject = (
    <>
      {listSegments(lead.subjects).map((segment, position) =>
        segment.kind === "item" ? (
          <Link
            key={`item-${segment.index}`}
            href={segment.item.href}
            prefetch={false}
            className={TEXT_LINK}
          >
            {segment.item.label}
          </Link>
        ) : (
          // Separators repeat (", "); their place in the list is their identity.
          <Fragment key={`separator-${position}`}>{segment.text}</Fragment>
        )
      )}
    </>
  );
  const parts = tRich<ReactNode>(locale, lead.frame, {
    date: date === null ? "" : <time dateTime={lead.date ?? ""}>{date}</time>,
    action:
      lead.action === null ? (
        ""
      ) : (
        <RichMessage messageKey={lead.action} params={{ subject }} />
      ),
  });
  // A title that ends in its own stop ("Take the Key!") ends the sentence.
  const last = parts.at(-1);
  if (leadEndsInSubjectStop(lead) && typeof last === "string") {
    parts[parts.length - 1] = last.replace(/\.$/u, "");
  }
  return (
    <p className="tw-m-0 tw-mt-5 tw-text-lg tw-leading-8 tw-text-iron-100 sm:tw-text-xl sm:tw-leading-9">
      {parts.map((part, index) => (
        // The parts are the message's fixed order; they have no other identity.
        <Fragment key={index}>{part}</Fragment>
      ))}
    </p>
  );
}

/** Outcome, voters and the Wave, each only when recorded. */
function DecisionFacts({
  decision,
}: Readonly<{ decision: CatalogueDecision }>) {
  const voters = decisionVotersText(decision);
  if (decision.outcome === null && voters === null && decision.wave === null) {
    return null;
  }
  return (
    <div
      aria-label={t(locale, "museum.catalogue.decisions.facts")}
      role="group"
      className="tw-mt-5 tw-flex tw-flex-wrap tw-items-center tw-gap-x-5 tw-gap-y-2 tw-text-sm tw-leading-6"
    >
      {decision.outcome === null ? null : (
        <StatusLabel status={decision.outcome} />
      )}
      {voters === null ? null : (
        <span className="tw-text-iron-300">{voters}</span>
      )}
      {decision.wave === null ? null : (
        <a
          href={decision.wave.href}
          rel="noreferrer"
          className={`tw-inline-flex tw-min-h-11 tw-items-center ${TEXT_LINK}`}
        >
          {t(locale, "museum.catalogue.decisions.wave")}
        </a>
      )}
    </div>
  );
}

/** What was decided, in the decision record's own words, one paragraph per block. */
function Statement({ statement }: Readonly<{ statement: string | null }>) {
  const paragraphs = (statement ?? "")
    .split(/\n\s*\n/u)
    .map((paragraph) => paragraph.replaceAll(/\s+/gu, " ").trim())
    .filter((paragraph) => paragraph !== "");
  if (paragraphs.length === 0) return null;
  return (
    <section aria-labelledby="statement" className="tw-max-w-3xl">
      <h2
        id="statement"
        className="tw-m-0 tw-scroll-mt-24 tw-text-2xl tw-font-semibold tw-tracking-tight tw-text-iron-50"
      >
        {t(locale, "museum.catalogue.decisions.statement")}
      </h2>
      <div className="tw-mt-4 tw-space-y-4">
        {paragraphs.map((paragraph, index) => (
          // Paragraphs are the statement's fixed order; they have no other identity.
          <p
            key={index}
            className="tw-m-0 tw-break-words tw-text-base tw-leading-7 tw-text-iron-200"
          >
            {paragraph}
          </p>
        ))}
      </div>
    </section>
  );
}

/** The acquisitions or policies that followed, under a singular or plural noun. */
function FollowedSection({
  id,
  links,
  one,
  many,
}: Readonly<{
  id: string;
  links: readonly CatalogueLink[];
  one: MessageKey;
  many: MessageKey;
}>) {
  if (links.length === 0) return null;
  return (
    <ReadingSection
      id={id}
      heading={t(locale, links.length === 1 ? one : many)}
    >
      <LinkList links={links} linkClassName={LIST_LINK} />
    </ReadingSection>
  );
}

/** Votes the table shows before the rest fold away under a disclosure. */
const VOTES_SHOWN = 25;

const NOTE = "tw-m-0 tw-mt-4 tw-text-base tw-leading-7 tw-text-iron-300";
const CELL = "tw-px-3 tw-py-2 tw-align-top";
const NUMBER_CELL = `${CELL} tw-text-right tw-tabular-nums`;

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

/**
 * "twenty-four hours": the span before the decision over which the Wave
 * averages each vote, in words for a whole number of hours below a hundred,
 * else in figures.
 */
function timeLockText(milliseconds: number): string {
  const hours = milliseconds / 3_600_000;
  if (Number.isInteger(hours) && hours >= 1 && hours < 100) {
    return hours === 1 ? "hour" : `${numberInWords(hours)} hours`;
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

function VoteRow({
  vote,
  showCast,
}: Readonly<{ vote: CatalogueVote; showCast: boolean }>) {
  const iso = utcIsoOf(vote.lastVotedAt);
  const time = iso === null ? null : voteTimeText(iso);
  return (
    <tr className="tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-iron-800">
      <th scope="row" className={`${CELL} tw-font-normal`}>
        <VoterLink vote={vote} />
      </th>
      <td className={CELL}>{directionText(vote)}</td>
      <td className={NUMBER_CELL}>{formatInteger(locale, vote.counted)}</td>
      {showCast ? (
        <td className={NUMBER_CELL}>
          {vote.cast === vote.counted ? null : formatInteger(locale, vote.cast)}
        </td>
      ) : null}
      <td className={`${CELL} tw-whitespace-nowrap tw-text-iron-300`}>
        {time === null ? null : <time dateTime={iso ?? ""}>{time}</time>}
      </td>
    </tr>
  );
}

/** A table of votes in a box that scrolls sideways on a narrow screen. */
function VoteTable({
  id,
  caption,
  captionHidden,
  votes,
  showCast,
}: Readonly<{
  id: string;
  caption: string;
  captionHidden: boolean;
  votes: readonly CatalogueVote[];
  showCast: boolean;
}>) {
  const headings: MessageKey[] = [
    "museum.catalogue.decisions.vote.column.voter",
    "museum.catalogue.decisions.vote.column.vote",
    "museum.catalogue.decisions.vote.column.counted",
    ...(showCast
      ? (["museum.catalogue.decisions.vote.column.cast"] as const)
      : []),
    "museum.catalogue.decisions.vote.column.time",
  ];
  const numeric = new Set<MessageKey>([
    "museum.catalogue.decisions.vote.column.counted",
    "museum.catalogue.decisions.vote.column.cast",
  ]);
  return (
    <div
      role="region"
      aria-labelledby={id}
      tabIndex={0}
      className={`tw-max-w-full tw-overflow-x-auto ${SCROLL_AREA} ${FOCUS_RING}`}
    >
      <table className="tw-w-full tw-min-w-[36rem] tw-border-collapse tw-text-left tw-text-sm tw-leading-6 tw-text-iron-200">
        <caption
          id={id}
          className={
            captionHidden
              ? "tw-sr-only"
              : "tw-pb-3 tw-text-left tw-text-sm tw-font-medium tw-text-iron-300"
          }
        >
          {caption}
        </caption>
        <thead>
          <tr>
            {headings.map((key) => (
              <th
                key={key}
                scope="col"
                className={`${numeric.has(key) ? NUMBER_CELL : CELL} tw-font-semibold tw-text-iron-100`}
              >
                {t(locale, key)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {votes.map((vote) => (
            <VoteRow
              key={vote.profileId ?? vote.wallet ?? vote.handle}
              vote={vote}
              showCast={showCast}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** The facts of the vote: when it was proposed and decided, who voted, the TDH each way. */
function voteFacts(tally: CatalogueTally): Fact[] {
  const facts: Fact[] = [];
  if (tally.proposedAt !== null) {
    facts.push({
      label: t(locale, "museum.catalogue.decisions.vote.proposed"),
      value: <VoteDate value={tally.proposedAt} />,
    });
  }
  if (tally.decidedAt !== null && !tally.votingOpen) {
    facts.push({
      label: t(locale, "museum.catalogue.decisions.vote.decided"),
      value: <VoteDate value={tally.decidedAt} />,
    });
  }
  facts.push(
    {
      label: t(locale, "museum.catalogue.decisions.vote.voters"),
      value: formatInteger(locale, tally.voters),
    },
    {
      label: t(locale, "museum.catalogue.decisions.vote.for"),
      value: tdhText(tally.tdhFor),
    },
    {
      label: t(locale, "museum.catalogue.decisions.vote.against"),
      value: tdhText(tally.tdhAgainst),
    }
  );
  return facts;
}

/**
 * The Wave vote voter by voter: its facts, how the Wave weighs a vote, the
 * Wave's own total where the list differs from it, then each vote, the first
 * 25 shown and the rest under a disclosure that needs no script.
 */
function VoteSection({ tally }: Readonly<{ tally: CatalogueTally }>) {
  const showCast = tally.votes.some((vote) => vote.cast !== vote.counted);
  const shown = tally.votes.slice(0, VOTES_SHOWN);
  const rest = tally.votes.slice(VOTES_SHOWN);
  const readDate = museumDate(utcIsoOf(tally.readAt));
  return (
    <ReadingSection
      id="vote"
      heading={t(locale, "museum.catalogue.decisions.vote.heading")}
    >
      <FactList facts={voteFacts(tally)} />
      {!tally.votingOpen || readDate === null ? null : (
        <p className={NOTE}>
          {t(locale, "museum.catalogue.decisions.vote.open", {
            date: readDate,
          })}
        </p>
      )}
      {tally.timeLockMs === null ? null : (
        <p className={NOTE}>
          {t(locale, "museum.catalogue.decisions.vote.timeLock", {
            period: timeLockText(tally.timeLockMs),
          })}
        </p>
      )}
      {tally.listMinusStored === 0 ? null : (
        <p className={NOTE}>
          {t(locale, "museum.catalogue.decisions.vote.storedTotal", {
            stored: formatInteger(locale, tally.storedTotal),
            listed: formatInteger(locale, tally.tdhFor - tally.tdhAgainst),
          })}
        </p>
      )}
      {tally.votes.some((vote) => vote.counted === 0) ? (
        <p className={NOTE}>
          {t(locale, "museum.catalogue.decisions.vote.zero")}
        </p>
      ) : null}
      {shown.length === 0 ? null : (
        <div className="tw-mt-6">
          <VoteTable
            id="vote-table"
            caption={t(locale, "museum.catalogue.decisions.vote.caption")}
            captionHidden={false}
            votes={shown}
            showCast={showCast}
          />
        </div>
      )}
      {rest.length === 0 ? null : (
        <details className="tw-group tw-mt-4">
          <summary
            className={`hover:tw-text-primary-200 tw-flex tw-min-h-11 tw-cursor-pointer tw-list-none tw-items-center tw-gap-3 tw-text-sm tw-font-medium tw-text-primary-300 [&::-webkit-details-marker]:tw-hidden ${FOCUS_RING}`}
          >
            <span>
              {rest.length === 1
                ? t(locale, "museum.catalogue.decisions.vote.moreOne")
                : t(locale, "museum.catalogue.decisions.vote.more", {
                    count: formatInteger(locale, rest.length),
                  })}
            </span>
            <span
              aria-hidden="true"
              className="tw-transition-transform tw-duration-200 group-open:tw-rotate-180 motion-reduce:tw-transition-none"
            >
              ▾
            </span>
          </summary>
          <div className="tw-mt-2">
            <VoteTable
              id="vote-table-more"
              caption={t(locale, "museum.catalogue.decisions.vote.moreCaption")}
              captionHidden
              votes={rest}
              showCast={showCast}
            />
          </div>
        </details>
      )}
      {readDate === null ? null : (
        <p className="tw-m-0 tw-mt-4 tw-text-sm tw-leading-6 tw-text-iron-400">
          {t(locale, "museum.catalogue.decisions.vote.names", {
            date: readDate,
          })}
        </p>
      )}
    </ReadingSection>
  );
}

export default async function DecisionPage({ params }: DecisionPageProps) {
  await connection();
  const loaded = await loadDecision(params);
  if (loaded.status === "missing") notFound();
  if (loaded.status === "unavailable") {
    return (
      <ReadingUnavailable
        title={t(locale, "museum.catalogue.decisions.title")}
        retryHref={museumRoutes.decisions}
      />
    );
  }
  const { catalogue, decision } = loaded;
  const lead = decisionLead(decision);
  const layout =
    decision.text === null ? null : layoutText(decision.text.markdown);
  const works = decisionWorks(catalogue, decision);

  return (
    <ReadingPage>
      <Breadcrumbs
        items={[
          {
            label: t(locale, "museum.catalogue.shell.name"),
            href: museumRoutes.home,
          },
          {
            label: t(locale, "museum.catalogue.decisions.title"),
            href: museumRoutes.decisions,
          },
          { label: decisionName(decision), href: decision.href },
        ]}
      />
      <article>
        <ReadingHeader
          eyebrow={decisionKindWord(decision)}
          title={decisionTitle(decision)}
        >
          {lead === null ? null : <LeadSentence lead={lead} />}
          <DecisionFacts decision={decision} />
        </ReadingHeader>

        <Statement statement={decision.statement} />

        {works.length === 0 ? null : (
          <section aria-labelledby="works" className="tw-mt-12 tw-min-w-0">
            <h2
              id="works"
              className="tw-m-0 tw-mb-6 tw-scroll-mt-24 tw-text-2xl tw-font-semibold tw-tracking-tight tw-text-iron-50"
            >
              {t(
                locale,
                works.length === 1
                  ? "museum.catalogue.decisions.work"
                  : "museum.catalogue.decisions.works"
              )}
            </h2>
            <WorkGrid>
              {works.map((work) => (
                <li key={work.id} className="tw-min-w-0">
                  <WorkCard work={work} headingLevel={3} />
                </li>
              ))}
            </WorkGrid>
          </section>
        )}

        {layout === null || isEmptyLayout(layout) ? null : (
          <ReadingSection
            id="proposal"
            heading={t(locale, "museum.catalogue.decisions.proposal")}
          >
            <ReadingText
              layout={layout}
              headings="nested"
              subtitle
              sourcePath={decision.text?.path ?? null}
              resolveLink={textLinkResolver(catalogue, decision.href)}
            />
          </ReadingSection>
        )}

        <FollowedSection
          id="acquisitions"
          links={decision.acquisitions}
          one="museum.catalogue.decisions.acquisition"
          many="museum.catalogue.decisions.acquisitions"
        />
        <FollowedSection
          id="policies"
          links={decision.policies}
          one="museum.catalogue.decisions.policy"
          many="museum.catalogue.decisions.policies"
        />

        {decision.decidedBy === "museum" ? null : (
          <ReadingSection
            id="voting"
            heading={t(locale, "museum.catalogue.decisions.voting.heading")}
          >
            <p className="tw-m-0 tw-text-base tw-leading-7 tw-text-iron-300">
              {t(locale, "museum.catalogue.decisions.voting.body")}
            </p>
          </ReadingSection>
        )}

        {decision.tally === null ? null : (
          <VoteSection tally={decision.tally} />
        )}

        <StandardsSection
          standards={catalogue.standardsFor(
            decision.proof.subjectId,
            decision.href
          )}
        />
        <RecordBlock proof={decision.proof} source={catalogue.source} />
      </article>
    </ReadingPage>
  );
}
