"use client";

import "@/i18n/namespaces/museum-catalogue";
import Link from "next/link";
import type { ReactNode } from "react";
import { museumDate } from "@/components/museum/catalogue/museumDate";
import { StatusLabel } from "@/components/museum/catalogue/StatusLabel";
import { shortenValue } from "@/components/museum/catalogue/explorer";
import { formatInteger, formatList } from "@/i18n/format";
import { t } from "@/i18n/messages";
import type { AcquisitionPath } from "@/lib/museum/catalogue/types";
import type { SignersReport } from "@/lib/museum/safeSigners";
import type { LoopStory, LoopTally } from "../loopModel";
import {
  Caption,
  etherText,
  FOCUS,
  LINE_BUTTON,
  LINE_BUTTON_BASE,
  locale,
  LoopImage,
  MONO,
  Row,
  shortAddress,
  SMALL_CAPS,
} from "./loopParts";
import { WAY_KEYS } from "./loopText";

/* The visual of each station of the home page's tour. */

/** Signer rows the Held station lists before "and N more": phones, then wide screens. */
const SIGNER_ROWS_NARROW = 3;
const SIGNER_ROWS_WIDE = 9;

export function OpeningVisual({ story }: Readonly<{ story: LoopStory }>) {
  return (
    <div className="tw-flex tw-h-full tw-flex-col tw-gap-3">
      <LoopImage story={story} className="tw-flex-1" />
      <Caption story={story} />
    </div>
  );
}

export function TokenVisual({ story }: Readonly<{ story: LoopStory }>) {
  return (
    <div className="tw-flex tw-h-full tw-items-center tw-justify-center">
      <div className="tw-flex tw-h-full tw-max-h-[34rem] tw-w-full tw-max-w-xl tw-flex-col tw-gap-4 tw-border tw-border-solid tw-border-iron-700 tw-p-4 sm:tw-p-5">
        <LoopImage story={story} className="tw-flex-1" />
        <dl className="tw-m-0">
          <Row label={t(locale, "museum.catalogue.home.loop.token.contract")}>
            <span className={MONO}>{shortAddress(story.token.contract)}</span>
          </Row>
          <Row label={t(locale, "museum.catalogue.home.loop.token.id")}>
            <span className="tw-tabular-nums">{story.token.tokenId}</span>
          </Row>
          {story.holder === null ? null : (
            <Row label={t(locale, "museum.catalogue.home.loop.token.owner")}>
              {t(locale, "museum.catalogue.home.loop.safe")}{" "}
              <span className={`${MONO} tw-text-iron-400`}>
                {shortAddress(story.holder)}
              </span>
            </Row>
          )}
        </dl>
      </div>
    </div>
  );
}

/** The dot size and gap for a ballot, by turnout, so a large vote still fits. */
function dotScale(count: number): { size: number; gap: number } {
  if (count > 300) return { size: 5, gap: 3 };
  if (count > 120) return { size: 7, gap: 4 };
  if (count > 50) return { size: 10, gap: 6 };
  return { size: 14, gap: 8 };
}

function Ballot({
  voters,
  tally,
}: Readonly<{ voters: number; tally: LoopTally | null }>) {
  const label = t(
    locale,
    voters === 1
      ? "museum.catalogue.home.votersOne"
      : "museum.catalogue.home.voters",
    { count: formatInteger(locale, voters) }
  );
  if (tally !== null && tally.voters.length > 0) {
    const max = Math.max(...tally.voters.map((voter) => voter.weight), 1);
    const largest = tally.voters.length > 120 ? 18 : 28;
    const sorted = [...tally.voters].sort(
      (left, right) => right.weight - left.weight
    );
    return (
      <div
        role="img"
        aria-label={label}
        className="tw-flex tw-max-w-xl tw-flex-wrap tw-items-center tw-gap-1.5"
      >
        {sorted.map((voter, index) => {
          const size = Math.max(
            4,
            Math.round(largest * Math.sqrt(voter.weight / max))
          );
          let tone = voter.against ? "tw-bg-iron-400" : "tw-bg-primary-300";
          // A vote the Wave counted at nothing is a ring, still one voter.
          if (voter.weight === 0) {
            tone = "tw-border tw-border-solid tw-border-iron-500";
          }
          return (
            <span
              // Voters are anonymous dots, in order of weight.
              key={index}
              style={{ width: size, height: size }}
              className={`tw-block tw-shrink-0 tw-rounded-full ${tone}`}
            />
          );
        })}
      </div>
    );
  }
  const { size, gap } = dotScale(voters);
  return (
    <div
      role="img"
      aria-label={label}
      style={{ gap }}
      className="tw-flex tw-max-w-xl tw-flex-wrap"
    >
      {Array.from({ length: voters }, (_, index) => (
        <span
          key={index}
          style={{ width: size, height: size }}
          className="tw-block tw-rounded-full tw-bg-primary-300"
        />
      ))}
    </div>
  );
}

export function ChosenVisual({ story }: Readonly<{ story: LoopStory }>) {
  const { decision } = story.chosen;
  const date = museumDate(decision.date);
  return (
    <div className="tw-flex tw-h-full tw-flex-col tw-gap-4 lg:tw-gap-5">
      <LoopImage
        story={story}
        className="tw-min-h-[6rem] tw-flex-1"
        position="tw-object-left"
      />
      {decision.voters === null || decision.voters === 0 ? null : (
        <Ballot voters={decision.voters} tally={decision.tally} />
      )}
      <div className="tw-flex tw-flex-col tw-gap-1.5">
        <p className="tw-m-0 tw-flex tw-flex-wrap tw-items-center tw-gap-x-3 tw-gap-y-1 tw-text-sm tw-text-iron-300">
          {decision.voters === null ? null : (
            <span className="tw-tabular-nums">
              {t(
                locale,
                decision.voters === 1
                  ? "museum.catalogue.home.votersOne"
                  : "museum.catalogue.home.voters",
                { count: formatInteger(locale, decision.voters) }
              )}
            </span>
          )}
          {date === null ? null : <span>{date}</span>}
          {decision.outcome === null ? null : (
            <StatusLabel status={decision.outcome} />
          )}
        </p>
        <p className="tw-m-0 tw-text-xs tw-leading-5 tw-text-iron-400">
          {t(
            locale,
            decision.tally === null
              ? "museum.catalogue.home.loop.ballot.dots"
              : "museum.catalogue.home.loop.ballot.weighted"
          )}
          {decision.tally?.anyAgainst === true
            ? ` ${t(locale, "museum.catalogue.home.loop.ballot.against")}`
            : null}
        </p>
      </div>
    </div>
  );
}

function FundsStep({
  children,
  accent = false,
}: Readonly<{ children: ReactNode; accent?: boolean }>) {
  return (
    <li className="tw-relative tw-flex tw-min-h-9 tw-items-center tw-gap-3 tw-pl-6 lg:tw-min-h-11">
      <span
        aria-hidden="true"
        className={`tw-absolute tw-left-[0.4375rem] tw-top-0 tw-h-full tw-w-px ${accent ? "tw-bg-primary-400" : "tw-bg-iron-700"}`}
      />
      <span
        aria-hidden="true"
        className={`tw-absolute tw-left-1 tw-top-1/2 tw-size-2 -tw-translate-y-1/2 tw-rounded-full ${accent ? "tw-bg-primary-300" : "tw-bg-iron-500"}`}
      />
      <span className="tw-text-sm tw-leading-6 tw-text-iron-200">
        {children}
      </span>
    </li>
  );
}

/** Who the funds or the work came from, as the records name them. */
function fromName(story: LoopStory): string {
  const { paid } = story;
  if (paid.kind === "gift") {
    return paid.donor ?? t(locale, "museum.catalogue.home.loop.funds.donor");
  }
  if (paid.kind === "communityPurchase") {
    return t(locale, "museum.catalogue.home.loop.funds.members");
  }
  return t(locale, "museum.catalogue.home.loop.funds.memeCard");
}

/** A step on the path of the funds, with what orders it. */
interface FundsStepItem {
  readonly text: string;
  readonly date: string | null;
  /** On the same day the work's arrival comes first, then the payment, then the deed. */
  readonly rank: number;
}

/** "0.459 ETH paid to the seller on 2 September 2026", with or without each part. */
function paidText(amount: string | null, date: string | null): string {
  if (amount !== null && date !== null) {
    return t(locale, "museum.catalogue.home.loop.funds.paid", { amount, date });
  }
  if (amount !== null) {
    return t(locale, "museum.catalogue.home.loop.funds.paidNoDate", { amount });
  }
  return date === null
    ? t(locale, "museum.catalogue.home.loop.funds.paidBare")
    : t(locale, "museum.catalogue.home.loop.funds.paidNoAmount", { date });
}

/**
 * The dated steps between the source and the Safe, oldest first, by the
 * time each record gives. A step dated by its day alone (a deed's signing
 * day) goes after the timed steps of that day: the work's arrival, then the
 * payment, then the deed, when nothing else orders them.
 */
function fundsSteps(story: LoopStory): FundsStepItem[] {
  const items: FundsStepItem[] = [];
  if (story.deed !== null) {
    const date = museumDate(story.deed.signedOn);
    items.push({
      text:
        date === null
          ? t(locale, "museum.catalogue.home.loop.funds.deedNoDate")
          : t(locale, "museum.catalogue.home.loop.funds.deed", { date }),
      date: story.deed.signedOn,
      rank: 2,
    });
  }
  for (const transaction of story.transactions) {
    const date = museumDate(transaction.date);
    if (transaction.step === "paid") {
      items.push({
        text: paidText(etherText(transaction.amountWei), date),
        date: transaction.date,
        rank: 1,
      });
    } else if (date !== null) {
      items.push({
        text: t(locale, "museum.catalogue.home.loop.funds.received", { date }),
        date: transaction.date,
        rank: 0,
      });
    }
  }
  const day = (value: string | null) => value?.slice(0, 10) ?? "9999";
  const time = (value: string | null) =>
    value !== null && value.length > 10 ? Date.parse(value) : Number.NaN;
  return items.sort((left, right) => {
    const byDay = day(left.date).localeCompare(day(right.date));
    if (byDay !== 0) return byDay;
    const byTime = time(left.date) - time(right.date);
    return Number.isNaN(byTime) || byTime === 0
      ? left.rank - right.rank
      : byTime;
  });
}

export function FundsVisual({ story }: Readonly<{ story: LoopStory }>) {
  const { paid } = story;
  // Other funders stand with the source, before the dated steps.
  const steps: string[] = [];
  if ("funders" in paid && paid.funders.length > 0) {
    steps.push(
      t(locale, "museum.catalogue.home.loop.funds.with", {
        names: formatList(locale, paid.funders),
      })
    );
  }
  steps.push(...fundsSteps(story).map((item) => item.text));
  return (
    <div className="tw-flex tw-h-full tw-flex-col tw-gap-5">
      <LoopImage
        story={story}
        className="tw-min-h-[5rem] tw-flex-1"
        position="tw-object-left"
      />
      <ol className="tw-m-0 tw-list-none tw-p-0">
        <li className="tw-flex tw-flex-col tw-justify-center tw-py-1">
          <span className={SMALL_CAPS}>
            {t(locale, "museum.catalogue.home.loop.funds.from")}
          </span>
          <span className="tw-text-base tw-text-iron-50">
            {fromName(story)}
          </span>
        </li>
        {steps.map((step) => (
          <FundsStep key={step} accent>
            {step}
          </FundsStep>
        ))}
        <li className="tw-flex tw-flex-col tw-justify-center tw-py-1">
          <span className={SMALL_CAPS}>
            {t(locale, "museum.catalogue.home.loop.funds.to")}
          </span>
          <span className="tw-text-base tw-text-iron-50">
            {t(locale, "museum.catalogue.home.loop.safe")}
          </span>
        </li>
      </ol>
    </div>
  );
}

export type SignersState =
  | { readonly kind: "idle" | "reading" | "failed" }
  | { readonly kind: "read"; readonly report: SignersReport };

function SignersBlock({
  state,
  onRetry,
}: Readonly<{ state: SignersState; onRetry: () => void }>) {
  if (state.kind === "failed") {
    return (
      <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-3">
        <p className="tw-m-0 tw-text-sm tw-text-iron-300">
          {t(locale, "museum.catalogue.about.page.signers.failed")}
        </p>
        <button type="button" onClick={onRetry} className={LINE_BUTTON}>
          {t(locale, "museum.catalogue.about.page.signers.retry")}
        </button>
      </div>
    );
  }
  if (state.kind !== "read") {
    return (
      <p className="tw-m-0 tw-text-sm tw-text-iron-400">
        {t(locale, "museum.catalogue.about.page.signers.reading")}
      </p>
    );
  }
  const { report } = state;
  const total = report.signers.length;
  const moreText = (more: number) =>
    t(
      locale,
      more === 1
        ? "museum.catalogue.home.loop.signers.moreOne"
        : "museum.catalogue.home.loop.signers.more",
      { count: formatInteger(locale, more) }
    );
  const narrowMore = total - SIGNER_ROWS_NARROW;
  const wideMore = total - SIGNER_ROWS_WIDE;
  const moreLine =
    "tw-m-0 tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-iron-800 tw-pt-2 tw-text-sm tw-text-iron-400";
  return (
    <div className="tw-flex tw-min-w-0 tw-flex-col">
      <p className="tw-m-0 tw-text-base tw-font-semibold tw-text-iron-50">
        {t(locale, "museum.catalogue.home.loop.signers.summary", {
          threshold: formatInteger(locale, report.threshold),
          owners: formatInteger(locale, total),
        })}
      </p>
      <ul
        aria-label={t(locale, "museum.catalogue.about.page.signers.list")}
        className="tw-m-0 tw-mt-2 tw-list-none tw-p-0"
      >
        {report.signers.slice(0, SIGNER_ROWS_WIDE).map((signer, index) => (
          <li
            key={signer.address}
            className={`tw-min-w-0 tw-items-baseline tw-justify-between tw-gap-3 tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-iron-800 tw-py-2 tw-text-sm ${
              index < SIGNER_ROWS_NARROW ? "tw-flex" : "tw-hidden lg:tw-flex"
            }`}
          >
            <span className="tw-min-w-0 tw-truncate tw-text-iron-100">
              {signer.identity?.handle ?? signer.ens ?? ""}
            </span>
            <span className={`${MONO} tw-shrink-0 tw-text-iron-400`}>
              {shortAddress(signer.address)}
            </span>
          </li>
        ))}
      </ul>
      {narrowMore <= 0 ? null : (
        <p className={`${moreLine} lg:tw-hidden`}>{moreText(narrowMore)}</p>
      )}
      {wideMore <= 0 ? null : (
        <p className={`${moreLine} tw-hidden lg:tw-block`}>
          {moreText(wideMore)}
        </p>
      )}
      <p className="tw-m-0 tw-mt-2 tw-text-xs tw-text-iron-400">
        {t(locale, "museum.catalogue.about.page.signers.block", {
          block: formatInteger(locale, Number(report.block)),
        })}
      </p>
    </div>
  );
}

export function HeldVisual({
  story,
  signers,
  onRetry,
}: Readonly<{
  story: LoopStory;
  signers: SignersState;
  onRetry: () => void;
}>) {
  return (
    <div className="tw-grid tw-h-full tw-grid-rows-[minmax(0,1fr)_auto] tw-gap-4 lg:tw-grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:tw-grid-rows-1 lg:tw-items-center lg:tw-gap-8">
      <div className="tw-flex tw-h-full tw-min-h-0 tw-items-center tw-justify-center lg:tw-h-auto">
        <div className="tw-h-full tw-w-full tw-border tw-border-solid tw-border-iron-600 tw-p-1.5 lg:tw-aspect-[4/5] lg:tw-h-auto">
          <div className="tw-h-full tw-border tw-border-solid tw-border-iron-800 tw-p-3 sm:tw-p-5">
            <LoopImage story={story} className="tw-h-full" />
          </div>
        </div>
      </div>
      <SignersBlock state={signers} onRetry={onRetry} />
    </div>
  );
}

export function KeptVisual({ story }: Readonly<{ story: LoopStory }>) {
  const { record } = story;
  return (
    <div className="tw-flex tw-h-full tw-flex-col tw-gap-5">
      <LoopImage
        story={story}
        className="tw-min-h-[5rem] tw-flex-1"
        position="tw-object-left"
      />
      <dl className="tw-m-0 tw-max-w-xl">
        <Row label={t(locale, "museum.catalogue.home.loop.record.id")}>
          <span className={MONO}>{shortenValue(record.subjectId, 6, 4)}</span>
        </Row>
        <Row label={t(locale, "museum.catalogue.home.loop.record.version")}>
          <span className="tw-tabular-nums">
            {t(locale, "museum.catalogue.home.loop.record.versionOf", {
              version: formatInteger(locale, record.version),
              count: formatInteger(locale, record.versionCount),
            })}
          </span>
        </Row>
        {record.releaseId === null ? null : (
          <Row label={t(locale, "museum.catalogue.home.loop.record.release")}>
            <span className="tw-tabular-nums">
              {formatInteger(locale, record.releaseId)}
            </span>
          </Row>
        )}
        <Row label={t(locale, "museum.catalogue.home.loop.record.network")}>
          {t(locale, "museum.catalogue.home.loop.record.networkValue")}
        </Row>
        {record.blockNumber === null ? null : (
          <Row label={t(locale, "museum.catalogue.home.loop.record.block")}>
            <span className="tw-tabular-nums">
              {formatInteger(locale, record.blockNumber)}
            </span>
          </Row>
        )}
        {story.imageCid === null ? null : (
          <Row label={t(locale, "museum.catalogue.home.loop.record.files")}>
            <span className={MONO}>{shortenValue(story.imageCid, 10, 6)}</span>
          </Row>
        )}
      </dl>
    </div>
  );
}

function Door({
  label,
  dark = false,
  children,
}: Readonly<{ label: string; dark?: boolean; children: ReactNode }>) {
  return (
    <li
      className={`tw-flex tw-min-h-0 tw-min-w-0 tw-flex-col tw-gap-2 tw-overflow-hidden tw-p-3 tw-transition-colors tw-duration-500 motion-reduce:tw-transition-none sm:tw-p-4 ${
        dark
          ? "tw-border tw-border-dashed tw-border-iron-800 tw-bg-black"
          : "tw-border tw-border-solid tw-border-iron-700"
      }`}
    >
      <div className="tw-min-h-0 tw-flex-1 tw-overflow-hidden">{children}</div>
      <span
        className={`tw-text-xs sm:tw-text-sm ${dark ? "tw-text-iron-600" : "tw-text-iron-300"}`}
      >
        {label}
      </span>
    </li>
  );
}

export function DoorsVisual({
  story,
  off,
  onToggle,
  registry,
}: Readonly<{
  story: LoopStory;
  off: boolean;
  onToggle: () => void;
  registry: string | null;
}>) {
  const { record } = story;
  // The toolkit's own command; the lines after it are notes on what it reads.
  const terminal = [
    record.releaseId === null
      ? "$ node examples/verify-release.mjs"
      : `$ RELEASE=${record.releaseId} node examples/verify-release.mjs`,
    registry === null ? null : `# registry ${shortenValue(registry, 6, 4)}`,
    `# record ${shortenValue(record.subjectId, 6, 4)}, version ${record.version}`,
    record.cid === null ? null : `# cid ${shortenValue(record.cid, 8, 6)}`,
  ].filter((line): line is string => line !== null);
  return (
    <div className="tw-flex tw-h-full tw-flex-col tw-gap-3">
      <ul className="tw-m-0 tw-grid tw-min-h-0 tw-flex-1 tw-list-none tw-grid-cols-2 tw-grid-rows-2 tw-gap-2 tw-p-0 sm:tw-gap-3">
        <Door label="6529.io" dark={off}>
          {off ? (
            <p className="tw-m-0 tw-text-xs tw-text-iron-600 sm:tw-text-sm">
              {t(locale, "museum.catalogue.home.loop.doors.dark")}
            </p>
          ) : (
            <div className="tw-flex tw-h-full tw-flex-col tw-gap-2 tw-bg-black">
              <LoopImage story={story} className="tw-flex-1" alt={false} />
              <p className="tw-m-0 tw-truncate tw-text-[0.6875rem] tw-text-iron-300 sm:tw-text-xs">
                {story.artists === "" ? null : <>{story.artists}, </>}
                <i>{story.title}</i>
              </p>
            </div>
          )}
        </Door>
        <Door label={t(locale, "museum.catalogue.home.loop.doors.plain")}>
          <div className="tw-flex tw-h-full tw-flex-col tw-gap-1.5 tw-bg-white tw-p-2 tw-font-serif tw-text-black">
            <LoopImage story={story} className="tw-flex-1" alt={false} />
            <p className="tw-m-0 tw-truncate tw-text-[0.6875rem] sm:tw-text-xs">
              {story.title}
            </p>
          </div>
        </Door>
        <Door label={t(locale, "museum.catalogue.home.loop.doors.raw")}>
          <pre className="tw-m-0 tw-h-full tw-overflow-hidden tw-whitespace-pre tw-font-mono tw-text-[0.625rem] tw-leading-4 tw-text-iron-200 sm:tw-text-[0.6875rem]">
            {record.excerpt ?? ""}
          </pre>
        </Door>
        <Door label={t(locale, "museum.catalogue.home.loop.doors.terminal")}>
          <pre className="tw-m-0 tw-h-full tw-overflow-hidden tw-whitespace-pre tw-font-mono tw-text-[0.625rem] tw-leading-4 tw-text-iron-200 sm:tw-text-[0.6875rem]">
            {terminal.join("\n")}
          </pre>
        </Door>
      </ul>
      <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-x-4 tw-gap-y-2">
        <button
          type="button"
          aria-pressed={off}
          onClick={onToggle}
          className={
            off
              ? `${LINE_BUTTON_BASE} tw-text-primary-200 tw-border-primary-400 hover:tw-text-white`
              : LINE_BUTTON
          }
        >
          {t(
            locale,
            off
              ? "museum.catalogue.home.loop.doors.switchOn"
              : "museum.catalogue.home.loop.doors.switchOff"
          )}
        </button>
        <p aria-live="polite" className="tw-text-primary-200 tw-m-0 tw-text-sm">
          {off ? t(locale, "museum.catalogue.home.loop.doors.still") : ""}
        </p>
      </div>
    </div>
  );
}

export function JoinVisual({
  story,
  aboutHref,
  waveHref,
  nextWay,
  onFollow,
}: Readonly<{
  story: LoopStory;
  aboutHref: string;
  waveHref: string;
  nextWay: AcquisitionPath | null;
  onFollow: (way: AcquisitionPath) => void;
}>) {
  const action =
    "tw-flex tw-min-h-12 tw-w-full tw-items-center tw-justify-between tw-gap-4 tw-px-4 tw-text-left tw-text-base tw-font-medium tw-no-underline";
  return (
    <div className="tw-flex tw-h-full tw-flex-col tw-gap-4">
      <LoopImage
        story={story}
        className="tw-min-h-[7rem] tw-flex-1"
        position="tw-object-left"
      />
      <div className="tw-flex tw-max-w-md tw-flex-col tw-gap-2">
        <Link
          href={waveHref}
          className={`${action} tw-bg-iron-50 tw-text-black hover:tw-bg-white ${FOCUS}`}
        >
          {t(locale, "museum.catalogue.home.loop.join.vote")}
          <span aria-hidden="true">→</span>
        </Link>
        <Link
          href={aboutHref}
          className={`${action} tw-border tw-border-solid tw-border-iron-700 tw-text-iron-50 hover:tw-border-iron-400 ${FOCUS}`}
        >
          {t(locale, "museum.catalogue.home.loop.join.about")}
          <span aria-hidden="true">→</span>
        </Link>
        {nextWay === null ? null : (
          <button
            type="button"
            onClick={() => onFollow(nextWay)}
            className={`${action} tw-cursor-pointer tw-border tw-border-solid tw-border-iron-700 tw-bg-transparent tw-text-iron-50 hover:tw-border-iron-400 ${FOCUS}`}
          >
            {t(locale, "museum.catalogue.home.loop.join.follow", {
              way: t(locale, WAY_KEYS[nextWay]),
            })}
            <span aria-hidden="true">→</span>
          </button>
        )}
      </div>
    </div>
  );
}
