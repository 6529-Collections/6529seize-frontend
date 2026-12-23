"use client";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { DEFAULT_LOCALE, type MessageLocale } from "@/i18n/locales";
import "@/i18n/namespaces/museum-catalogue";
import Link from "next/link";
import type { ReactNode } from "react";
import { museumDate } from "@/components/museum/catalogue/museumDate";
import { StatusLabel } from "@/components/museum/catalogue/StatusLabel";
import { formatInteger, formatList } from "@/i18n/format";
import { t, type MessageKey } from "@/i18n/messages";
import type { AcquisitionPath } from "@/lib/museum/catalogue/types";
import { ONCHAIN_MUSEUM_SOURCE } from "@/lib/museum/onchain/constants";
import type { SignersReport } from "@/lib/museum/safeSigners";
// Types only: the model's code stays on the server.
import type { LoopStory, LoopTally } from "../loopModel";
import {
  etherIsExact,
  etherText,
  FOCUS,
  LINE_BUTTON,
  LINE_BUTTON_BASE,
  LoopImage,
  MONO,
  Row,
  shortAddress,
  SMALL_CAPS,
} from "./loopParts";
import { othersArrived, WAY_KEYS } from "./loopText";

/* The visual of each station of the home page's tour. */

/** Signer rows the Held station lists before "and N more": phones, then wide screens. */
const SIGNER_ROWS_NARROW = 3;
/**
 * The most height a work takes on a phone at every station after the
 * opening, so a work keeps one size from station to station.
 */
const STATION_IMAGE_MAX = "34svh";
const SIGNER_ROWS_WIDE = 9;

export function OpeningVisual({ story }: Readonly<{ story: LoopStory }>) {
  return (
    <div className="tw-flex tw-h-full tw-flex-col">
      <LoopImage story={story} className="lg:tw-flex-1" />
    </div>
  );
}

export function TokenVisual({ story }: Readonly<{ story: LoopStory }>) {
  const locale = useBrowserLocale();

  return (
    <div className="tw-flex tw-h-full tw-items-center tw-justify-center">
      <div className="tw-flex tw-h-full tw-max-h-[34rem] tw-w-full tw-max-w-xl tw-flex-col tw-gap-4 tw-border tw-border-solid tw-border-iron-700 tw-p-4 sm:tw-p-5">
        <LoopImage
          story={story}
          className="lg:tw-flex-1"
          position="tw-object-center"
          maxHeight={STATION_IMAGE_MAX}
        />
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
  const locale = useBrowserLocale();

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
          const tone = voter.against ? "tw-bg-iron-400" : "tw-bg-primary-300";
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

function ballotCaption(tally: LoopTally | null): MessageKey {
  if (tally === null) return "museum.catalogue.home.loop.ballot.dots";
  return tally.anyAgainst
    ? "museum.catalogue.home.loop.ballot.weightedAgainst"
    : "museum.catalogue.home.loop.ballot.weighted";
}

export function ChosenVisual({ story }: Readonly<{ story: LoopStory }>) {
  const locale = useBrowserLocale();

  const { decision } = story.chosen;
  const date = museumDate(decision.date, locale);
  return (
    <div className="tw-flex tw-h-full tw-flex-col tw-gap-4 lg:tw-gap-5">
      <LoopImage
        story={story}
        className="lg:tw-min-h-[6rem] lg:tw-flex-1"
        maxHeight={STATION_IMAGE_MAX}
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
          {t(locale, ballotCaption(decision.tally))}
        </p>
        <p className="tw-m-0 tw-max-w-xl tw-text-xs tw-leading-5 tw-text-iron-400">
          {t(locale, "museum.catalogue.home.loop.ballot.tdh")}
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
function fromName(
  story: LoopStory,
  locale: MessageLocale = DEFAULT_LOCALE
): string {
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
function paidText(
  amount: string | null,
  date: string | null,
  locale: MessageLocale = DEFAULT_LOCALE
): string {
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
 * The arrival on one day: "The work arrived", or, when a lot's works
 * arrived together, "This work and 4 others arrived".
 */
function arrivalText(
  story: LoopStory,
  day: string | null,
  date: string,
  locale: MessageLocale = DEFAULT_LOCALE
): string {
  const others = othersArrived(story, day);
  if (others === 0) {
    return t(locale, "museum.catalogue.home.loop.funds.received", { date });
  }
  return others === 1
    ? t(locale, "museum.catalogue.home.loop.funds.receivedWithOne", { date })
    : t(locale, "museum.catalogue.home.loop.funds.receivedWith", {
        count: formatInteger(locale, others),
        date,
      });
}

/**
 * The dated steps between the source and the Safe, oldest first, by the
 * time each record gives. A step dated by its day alone (a deed's signing
 * day) goes after the timed steps of that day: the work's arrival, then the
 * payment, then the deed, when nothing else orders them.
 */
function fundsSteps(
  story: LoopStory,
  locale: MessageLocale = DEFAULT_LOCALE
): FundsStepItem[] {
  const items: FundsStepItem[] = [];
  if (story.deed !== null) {
    const date = museumDate(story.deed.signedOn, locale);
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
    const date = museumDate(transaction.date, locale);
    if (transaction.step === "paid") {
      items.push({
        // A rounded amount is left to the headline, which says "about".
        text: paidText(
          etherIsExact(transaction.amountWei)
            ? etherText(transaction.amountWei, undefined, locale)
            : null,
          date,
          locale
        ),
        date: transaction.date,
        rank: 1,
      });
    } else if (date !== null) {
      items.push({
        text: arrivalText(story, transaction.date, date, locale),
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
  const locale = useBrowserLocale();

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
  // A lot's transfers arrive together: the same line is shown once.
  for (const item of fundsSteps(story, locale)) {
    if (!steps.includes(item.text)) steps.push(item.text);
  }
  return (
    <div className="tw-flex tw-h-full tw-flex-col tw-gap-5">
      <LoopImage
        story={story}
        className="lg:tw-min-h-[5rem] lg:tw-flex-1"
        maxHeight={STATION_IMAGE_MAX}
      />
      <ol className="tw-m-0 tw-list-none tw-p-0">
        <li className="tw-flex tw-flex-col tw-justify-center tw-py-1">
          <span className={SMALL_CAPS}>
            {t(locale, "museum.catalogue.home.loop.funds.from")}
          </span>
          <span className="tw-text-base tw-text-iron-50">
            {fromName(story, locale)}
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

/** A signer's 6529 handle or ENS name; null when neither is known. */
function signerName(signer: SignersReport["signers"][number]): string | null {
  return signer.identity?.handle ?? signer.ens ?? null;
}

/** Signers with a name first, in the Safe's order within each group. */
function namedFirst(
  signers: SignersReport["signers"]
): SignersReport["signers"] {
  return [
    ...signers.filter((signer) => signerName(signer) !== null),
    ...signers.filter((signer) => signerName(signer) === null),
  ];
}

export type SignersState =
  | { readonly kind: "idle" | "reading" }
  | { readonly kind: "failed"; readonly attempt: number }
  | { readonly kind: "read"; readonly report: SignersReport };

/** Who holds the work, from the records, while the signers are not yet read. */
function SafeHolder({ holder }: Readonly<{ holder: string | null }>) {
  const locale = useBrowserLocale();

  if (holder === null) return null;
  return (
    <dl className="tw-m-0">
      <Row label={t(locale, "museum.catalogue.home.loop.token.owner")}>
        {t(locale, "museum.catalogue.home.loop.safe")}{" "}
        <span className={`${MONO} tw-text-iron-400`}>
          {shortAddress(holder)}
        </span>
      </Row>
    </dl>
  );
}

function SignersBlock({
  state,
  holder,
}: Readonly<{ state: SignersState; holder: string | null }>) {
  const locale = useBrowserLocale();

  // Until the signers are read, and if Ethereum cannot be reached, the
  // station shows the Safe that holds the work; the tour reads again.
  if (state.kind !== "read") return <SafeHolder holder={holder} />;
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
        className="tw-m-0 tw-mt-2 tw-list-none tw-p-0 lg:tw-grid lg:tw-grid-cols-2 lg:tw-gap-x-8"
      >
        {namedFirst(report.signers)
          .slice(0, SIGNER_ROWS_WIDE)
          .map((signer, index) => (
            <li
              key={signer.address}
              className={`tw-min-w-0 tw-items-baseline tw-justify-between tw-gap-3 tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-iron-800 tw-py-2 tw-text-sm ${
                index < SIGNER_ROWS_NARROW ? "tw-flex" : "tw-hidden lg:tw-flex"
              }`}
            >
              {signerName(signer) === null ? (
                <span className={`${MONO} tw-text-iron-200`}>
                  {shortAddress(signer.address)}
                </span>
              ) : (
                <>
                  <span className="tw-min-w-0 tw-truncate tw-text-iron-100">
                    {signerName(signer)}
                  </span>
                  <span className={`${MONO} tw-shrink-0 tw-text-iron-400`}>
                    {shortAddress(signer.address)}
                  </span>
                </>
              )}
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
}: Readonly<{
  story: LoopStory;
  signers: SignersState;
}>) {
  // On wide screens the frame hugs the work and leaves the signers room
  // below it; until they are read, the frame takes that room itself.
  const read = signers.kind === "read";
  return (
    <div className="tw-flex tw-h-full tw-flex-col tw-gap-5">
      <div
        className={`tw-border tw-border-solid tw-border-iron-600 tw-p-3 sm:tw-p-5 ${read ? "" : "lg:tw-flex lg:tw-min-h-0 lg:tw-flex-1 lg:tw-flex-col"}`}
      >
        <LoopImage
          story={story}
          sizing={read ? "always" : "phones"}
          className={read ? "" : "lg:tw-flex-1"}
          position="tw-object-center"
          maxHeight={STATION_IMAGE_MAX}
        />
      </div>
      <SignersBlock state={signers} holder={story.holder} />
    </div>
  );
}

export function KeptVisual({ story }: Readonly<{ story: LoopStory }>) {
  const locale = useBrowserLocale();

  const { record } = story;
  return (
    <div className="tw-flex tw-h-full tw-flex-col tw-gap-5">
      <LoopImage
        story={story}
        className="lg:tw-min-h-[5rem] lg:tw-flex-1"
        maxHeight={STATION_IMAGE_MAX}
      />
      <dl className="tw-m-0 tw-max-w-xl">
        <Row label={t(locale, "museum.catalogue.home.loop.record.version")}>
          <span className="tw-tabular-nums">
            {t(locale, "museum.catalogue.home.loop.record.versionOf", {
              version: formatInteger(locale, record.version),
              count: formatInteger(locale, record.versionCount),
            })}
          </span>
        </Row>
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
      <div className="tw-relative tw-min-h-0 tw-flex-1 tw-overflow-hidden">
        {children}
      </div>
      <span
        className={`tw-text-xs sm:tw-text-sm ${dark ? "tw-text-iron-600" : "tw-text-iron-300"}`}
      >
        {label}
      </span>
    </li>
  );
}

/**
 * The toolkit's own command, which checks the record's release from the chain
 * and IPFS. The script reads the toolkit's own registry pin unless told
 * otherwise, so the command names the chain, endpoint and registry these
 * pages read.
 */
function verifyReleaseCommand(releaseId: number | null): string {
  const { chainId, rpcUrl, registry } = ONCHAIN_MUSEUM_SOURCE;
  const release = releaseId === null ? "" : ` RELEASE=${releaseId}`;
  return `$ CHAIN_ID=${chainId} RPC_URL=${rpcUrl} REGISTRY=${registry}${release} node examples/verify-release.mjs`;
}

export function DoorsVisual({
  story,
  off,
}: Readonly<{
  story: LoopStory;
  off: boolean;
}>) {
  const locale = useBrowserLocale();

  const { record } = story;
  const terminal = verifyReleaseCommand(record.releaseId);
  return (
    <div className="tw-flex tw-h-full tw-flex-col tw-gap-3">
      {/* Below the wide layout each row grows to fit its doors' text. */}
      <ul className="tw-m-0 tw-grid tw-min-h-0 tw-list-none tw-auto-rows-[minmax(10rem,auto)] tw-grid-cols-2 tw-gap-2 tw-p-0 sm:tw-auto-rows-[minmax(13rem,auto)] sm:tw-gap-3 lg:tw-flex-1 lg:tw-grid-rows-2">
        <Door label="6529.io" dark={off}>
          {off ? (
            <p className="tw-m-0 tw-text-xs tw-text-iron-600 sm:tw-text-sm">
              {t(locale, "museum.catalogue.home.loop.doors.dark")}
            </p>
          ) : (
            <div className="tw-flex tw-h-full tw-flex-col tw-gap-2 tw-bg-black">
              <LoopImage
                story={story}
                className="tw-flex-1"
                alt={false}
                sizing="fill"
                position="tw-object-center"
              />
              <p className="tw-m-0 tw-line-clamp-2 tw-text-[0.6875rem] tw-text-iron-300 sm:tw-text-xs">
                {story.artists === "" ? null : <>{story.artists}, </>}
                <i>{story.title}</i>
              </p>
            </div>
          )}
        </Door>
        <Door label={t(locale, "museum.catalogue.home.loop.doors.plain")}>
          <div className="tw-flex tw-h-full tw-flex-col tw-gap-1.5 tw-bg-white tw-p-2 tw-font-serif tw-text-black">
            <LoopImage
              story={story}
              className="tw-flex-1"
              alt={false}
              sizing="fill"
              position="tw-object-center"
            />
            <p className="tw-m-0 tw-line-clamp-2 tw-text-[0.6875rem] sm:tw-text-xs">
              {story.artists === "" ? null : <>{story.artists}, </>}
              <i>{story.title}</i>
              {story.date === null ? null : <>, {story.date}</>}
            </p>
          </div>
        </Door>
        <Door label={t(locale, "museum.catalogue.home.loop.doors.raw")}>
          {/* The start of the record, fading where the door ends; the
              whole record is a link in Proof. */}
          <pre className="tw-absolute tw-inset-0 tw-m-0 tw-overflow-hidden tw-whitespace-pre-wrap tw-break-all tw-font-mono tw-text-[0.625rem] tw-leading-4 tw-text-iron-200 sm:tw-text-[0.6875rem]">
            {record.excerpt ?? ""}
          </pre>
          <span
            aria-hidden="true"
            className="tw-pointer-events-none tw-absolute tw-inset-x-0 tw-bottom-0 tw-h-10 tw-bg-gradient-to-t tw-from-black tw-to-transparent"
          />
        </Door>
        <Door label={t(locale, "museum.catalogue.home.loop.doors.terminal")}>
          <div className="tw-flex tw-h-full tw-flex-col tw-gap-2">
            <pre className="tw-m-0 tw-whitespace-pre-wrap tw-font-mono tw-text-[0.625rem] tw-leading-4 tw-text-iron-200 [overflow-wrap:anywhere] sm:tw-text-[0.6875rem]">
              {terminal}
            </pre>
            <p className="tw-m-0 tw-text-[0.6875rem] tw-leading-4 tw-text-iron-400 sm:tw-text-xs">
              {t(locale, "museum.catalogue.home.loop.doors.terminalNote")}
            </p>
          </div>
        </Door>
      </ul>
    </div>
  );
}

/** Switch off 6529.io: the 6529.io door goes dark and the others stay. */
export function DoorsSwitch({
  off,
  onToggle,
}: Readonly<{ off: boolean; onToggle: () => void }>) {
  const locale = useBrowserLocale();

  return (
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
  const locale = useBrowserLocale();

  const action =
    "tw-flex tw-min-h-12 tw-w-full tw-items-center tw-justify-between tw-gap-4 tw-px-4 tw-text-left tw-text-base tw-font-medium tw-no-underline";
  return (
    <div className="tw-flex tw-h-full tw-flex-col tw-gap-4">
      <LoopImage
        story={story}
        className="lg:tw-min-h-[7rem] lg:tw-flex-1"
        maxHeight={STATION_IMAGE_MAX}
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
