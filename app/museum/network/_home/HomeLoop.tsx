"use client";

import "@/i18n/namespaces/museum-catalogue";
import {
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  PauseIcon,
  PlayIcon,
} from "@heroicons/react/24/outline";
import Link from "next/link";
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type FocusEvent,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  type TouchEvent,
} from "react";
import {
  ethereumAddressUrl,
  ethereumTransactionUrl,
  ipfsGatewayUrl,
  sepoliaAddressUrl,
  sepoliaTransactionUrl,
  shortenValue,
} from "@/components/museum/catalogue/explorer";
import { museumDate } from "@/components/museum/catalogue/museumDate";
import { StatusLabel } from "@/components/museum/catalogue/StatusLabel";
import { useVerifiedImage } from "@/components/museum/catalogue/verifiedImage";
import { publicEnv } from "@/config/env";
import { formatDecimalString, formatInteger, formatList } from "@/i18n/format";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t, type MessageKey } from "@/i18n/messages";
import { getMediaResolverSource } from "@/lib/media/decentralized-media";
import type { AcquisitionPath } from "@/lib/museum/catalogue/types";
import type { SignersReport } from "@/lib/museum/safeSigners";
import { weiToEther } from "./homeModel";
import styles from "./HomeLoop.module.css";
import type { LoopRecordCheck, LoopStory, LoopTally } from "./loopModel";

const locale = DEFAULT_LOCALE;

/** Stations after the opening: 1 to 7. */
const STATIONS = 7;
/** How long autoplay stays on a station. */
const DWELL_MS = 8000;
/** How long the opening waits before Surprise me runs on its own. */
const OPENING_MS = 4000;
const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";
const VISITED_KEY = "museum.home.loop.played";
const SIGNERS_TIMEOUT_MS = 20_000;
/** Signer rows the Held station lists before "and N more": phones, then wide screens. */
const SIGNER_ROWS_NARROW = 3;
const SIGNER_ROWS_WIDE = 9;

const FOCUS =
  "focus-visible:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-300 focus-visible:tw-ring-offset-2 focus-visible:tw-ring-offset-black";
const LINK = `tw-text-primary-300 tw-underline tw-decoration-primary-300/40 tw-underline-offset-4 hover:tw-text-primary-200 ${FOCUS} focus-visible:tw-rounded-sm`;
const MONO = "tw-font-mono tw-text-[0.8125rem] tw-tabular-nums";
const LABEL = "tw-text-sm tw-text-iron-400";
const SMALL_CAPS =
  "tw-text-xs tw-font-medium tw-uppercase tw-tracking-[0.08em] tw-text-iron-400";
const LINE_BUTTON = `tw-inline-flex tw-min-h-11 tw-items-center tw-justify-center tw-gap-2 tw-rounded-none tw-border tw-border-solid tw-border-iron-700 tw-bg-transparent tw-px-4 tw-text-sm tw-font-medium tw-text-iron-100 hover:tw-border-iron-400 hover:tw-text-white ${FOCUS}`;
const ICON_BUTTON = `tw-inline-flex tw-size-11 tw-shrink-0 tw-items-center tw-justify-center tw-rounded-none tw-border tw-border-solid tw-p-0 ${FOCUS}`;
const FADE_IN = "tw-animate-fadeIn motion-reduce:tw-animate-none";

const WAY_KEYS: Readonly<Record<AcquisitionPath, MessageKey>> = {
  gift: "museum.catalogue.home.loop.way.gift",
  communityPurchase: "museum.catalogue.home.loop.way.communityPurchase",
  memeCardFunding: "museum.catalogue.home.loop.way.memeCardFunding",
  openCall: "museum.catalogue.home.loop.way.openCall",
};

const STATION_KEYS: readonly MessageKey[] = [
  "museum.catalogue.home.loop.station.1",
  "museum.catalogue.home.loop.station.2",
  "museum.catalogue.home.loop.station.3",
  "museum.catalogue.home.loop.station.4",
  "museum.catalogue.home.loop.station.5",
  "museum.catalogue.home.loop.station.6",
  "museum.catalogue.home.loop.station.7",
];

function stationName(station: number): string {
  const key = STATION_KEYS[station - 1];
  return key === undefined ? "" : t(locale, key);
}

function draw(count: number, random: () => number = Math.random): number {
  return Math.min(Math.floor(random() * count), Math.max(count - 1, 0));
}

function etherText(wei: string | null): string | null {
  const ether = weiToEther(wei);
  return ether === null
    ? null
    : t(locale, "museum.catalogue.home.ether", {
        amount: formatDecimalString(locale, ether),
      });
}

function shortAddress(value: string): string {
  return shortenValue(value, 6, 4);
}

/* ------------------------------------------------------------------ */
/* Motion, automation and visibility                                   */
/* ------------------------------------------------------------------ */

function subscribeReducedMotion(onChange: () => void): () => void {
  if (typeof window.matchMedia !== "function") return () => undefined;
  const query = window.matchMedia(REDUCED_MOTION);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

function prefersReducedMotion(): boolean {
  return (
    typeof window.matchMedia === "function" &&
    window.matchMedia(REDUCED_MOTION).matches
  );
}

function subscribeNever(): () => void {
  return () => undefined;
}

/** True in a browser under automation: nothing then moves on by itself. */
function automatedBrowser(): boolean {
  return navigator.webdriver;
}

function subscribeVisibility(onChange: () => void): () => void {
  document.addEventListener("visibilitychange", onChange);
  return () => document.removeEventListener("visibilitychange", onChange);
}

function pageVisible(): boolean {
  return document.visibilityState !== "hidden";
}

/** A first visit: no earlier visit on this device has seen the loop play. */
function firstVisit(): boolean {
  try {
    return window.localStorage.getItem(VISITED_KEY) === null;
  } catch {
    return false;
  }
}

function rememberVisit(): void {
  try {
    window.localStorage.setItem(VISITED_KEY, "1");
  } catch {
    // Storage may be blocked; the loop then plays again on a later visit.
  }
}

/** True while at least half of `element` is on screen. */
function useInView(element: { readonly current: HTMLElement | null }) {
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const node = element.current;
    if (node === null || typeof IntersectionObserver === "undefined") {
      return undefined;
    }
    const observer = new IntersectionObserver(
      (entries) => setInView(entries.some((entry) => entry.isIntersecting)),
      { threshold: 0.5 }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [element]);
  return inView;
}

/* ------------------------------------------------------------------ */
/* The work's image                                                    */
/* ------------------------------------------------------------------ */

/**
 * The work's image, fetched by CID and checked against its SHA-256 as the
 * Museum's other images are, contained in its frame.
 */
function LoopImage({
  story,
  className,
  position = "tw-object-center",
  alt = true,
}: Readonly<{
  story: LoopStory;
  className: string;
  position?: string;
  alt?: boolean;
}>) {
  const frame = useRef<HTMLDivElement>(null);
  const { state } = useVerifiedImage(story.image.derivatives, frame, {
    eager: true,
  });
  return (
    <div ref={frame} className={`tw-relative tw-min-h-0 ${className}`}>
      {state.kind === "verified" ? (
        // A verified object URL: next/image cannot load it.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={state.url}
          src={state.url}
          alt={alt ? story.image.altText : ""}
          className={`tw-absolute tw-inset-0 tw-h-full tw-w-full tw-object-contain ${position} ${FADE_IN}`}
        />
      ) : null}
      {state.kind === "unavailable" || state.kind === "mismatch" ? (
        <p className="tw-absolute tw-inset-0 tw-m-0 tw-flex tw-items-center tw-justify-center tw-p-4 tw-text-center tw-text-sm tw-text-iron-400">
          {t(
            locale,
            state.kind === "mismatch"
              ? "museum.catalogue.work.viewer.mismatch"
              : "museum.catalogue.work.viewer.unavailable"
          )}
        </p>
      ) : null}
    </div>
  );
}

function Caption({ story }: Readonly<{ story: LoopStory }>) {
  return (
    <p className="tw-m-0 tw-text-sm tw-leading-6 tw-text-iron-300">
      <Link href={story.href} className={`${LINK} tw-text-iron-200`}>
        {story.artists === "" ? null : <>{story.artists}, </>}
        <i>{story.title}</i>
        {story.date === null ? null : <>, {story.date}</>}
      </Link>
    </p>
  );
}

/* ------------------------------------------------------------------ */
/* Station visuals                                                     */
/* ------------------------------------------------------------------ */

function Row({
  label,
  children,
}: Readonly<{ label: string; children: ReactNode }>) {
  return (
    <div className="tw-flex tw-min-w-0 tw-items-baseline tw-justify-between tw-gap-4 tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-iron-800 tw-py-2 lg:tw-py-2.5">
      <dt className={LABEL}>{label}</dt>
      <dd className="tw-m-0 tw-min-w-0 tw-truncate tw-text-right tw-text-sm tw-text-iron-100">
        {children}
      </dd>
    </div>
  );
}

function OpeningVisual({ story }: Readonly<{ story: LoopStory }>) {
  return (
    <div className="tw-flex tw-h-full tw-flex-col tw-gap-3">
      <LoopImage story={story} className="tw-flex-1" />
      <Caption story={story} />
    </div>
  );
}

function TokenVisual({ story }: Readonly<{ story: LoopStory }>) {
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
          const size = Math.max(3, Math.round(largest * Math.sqrt(voter.weight / max)));
          return (
            <span
              // Voters are anonymous dots; their order is by weight.
              // eslint-disable-next-line react/no-array-index-key
              key={index}
              style={{ width: size, height: size }}
              className="tw-block tw-rounded-full tw-bg-primary-300"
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

function ChosenVisual({ story }: Readonly<{ story: LoopStory }>) {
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
    return paid.donor?.label ?? t(locale, "museum.catalogue.home.loop.funds.donor");
  }
  if (paid.kind === "communityPurchase") {
    return t(locale, "museum.catalogue.home.loop.funds.members");
  }
  return t(locale, "museum.catalogue.home.loop.funds.memeCard");
}

function FundsVisual({ story }: Readonly<{ story: LoopStory }>) {
  const { paid } = story;
  const steps: ReactNode[] = [];
  if (story.deed !== null) {
    const date = museumDate(story.deed.signedOn);
    steps.push(
      date === null
        ? t(locale, "museum.catalogue.home.loop.funds.deedNoDate")
        : t(locale, "museum.catalogue.home.loop.funds.deed", { date })
    );
  }
  if ("funders" in paid && paid.funders.length > 0) {
    steps.push(
      t(locale, "museum.catalogue.home.loop.funds.with", {
        names: formatList(
          locale,
          paid.funders.map((funder) => funder.label)
        ),
      })
    );
  }
  for (const transaction of story.transactions) {
    const date = museumDate(transaction.date);
    const amount = etherText(transaction.amountWei);
    if (transaction.step === "paid") {
      steps.push(
        amount === null
          ? t(locale, "museum.catalogue.home.loop.funds.paidNoAmount", {
              date: date ?? "",
            })
          : t(locale, "museum.catalogue.home.loop.funds.paid", {
              amount,
              date: date ?? "",
            })
      );
    } else if (date !== null) {
      steps.push(t(locale, "museum.catalogue.home.loop.funds.received", { date }));
    }
  }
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
          <span className="tw-text-base tw-text-iron-50">{fromName(story)}</span>
        </li>
        {steps.map((step, index) => (
          // Steps are in date order and never reorder.
          // eslint-disable-next-line react/no-array-index-key
          <FundsStep key={index} accent>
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

type SignersState =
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
        {t(locale, "museum.catalogue.about.page.signers.summary", {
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

function HeldVisual({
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

function KeptVisual({ story }: Readonly<{ story: LoopStory }>) {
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
      <span className={`tw-text-xs sm:tw-text-sm ${dark ? "tw-text-iron-600" : "tw-text-iron-300"}`}>
        {label}
      </span>
    </li>
  );
}

function DoorsVisual({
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
  const terminal = [
    `$ RELEASE=${record.releaseId ?? ""} node examples/verify-release.mjs`,
    registry === null ? null : `registry  ${shortenValue(registry, 6, 4)}`,
    `record    ${shortenValue(record.subjectId, 6, 4)}`,
    `version   ${record.version}`,
    record.cid === null ? null : `cid       ${shortenValue(record.cid, 8, 6)}`,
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
          className={`${LINE_BUTTON} ${off ? "tw-border-primary-400 tw-text-primary-200" : ""}`}
        >
          {t(
            locale,
            off
              ? "museum.catalogue.home.loop.doors.switchOn"
              : "museum.catalogue.home.loop.doors.switchOff"
          )}
        </button>
        <p
          aria-live="polite"
          className="tw-m-0 tw-text-sm tw-text-primary-200"
        >
          {off ? t(locale, "museum.catalogue.home.loop.doors.still") : ""}
        </p>
      </div>
    </div>
  );
}

function JoinVisual({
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

/* ------------------------------------------------------------------ */
/* Headlines and lines                                                 */
/* ------------------------------------------------------------------ */

function chosenLine(story: LoopStory): string {
  const { chosen } = story;
  const date = museumDate(chosen.decision.date);
  if (chosen.kind === "program") {
    return t(locale, "museum.catalogue.home.loop.s2.program", {
      program: story.acquisition.label,
    });
  }
  if (chosen.kind === "advance") {
    return date === null
      ? t(locale, "museum.catalogue.home.loop.s2.advanceNoDate")
      : t(locale, "museum.catalogue.home.loop.s2.advance", { date });
  }
  const { voters, tally } = chosen.decision;
  if (voters !== null && date !== null) {
    const values = {
      count: formatInteger(locale, voters),
      date,
    };
    if (tally?.total !== null && tally?.total !== undefined) {
      return t(locale, "museum.catalogue.home.loop.s2.voteTdh", {
        ...values,
        tdh: formatInteger(locale, Math.round(tally.total)),
      });
    }
    return t(
      locale,
      voters === 1
        ? "museum.catalogue.home.loop.s2.voteOne"
        : "museum.catalogue.home.loop.s2.vote",
      values
    );
  }
  return date === null
    ? t(locale, "museum.catalogue.home.loop.s2.voteNoDate")
    : t(locale, "museum.catalogue.home.loop.s2.voteNoCount", { date });
}

function paidHeadline(story: LoopStory): string {
  const { paid } = story;
  if (paid.kind === "gift") {
    return paid.donor === null
      ? t(locale, "museum.catalogue.home.loop.s3.giftNoDonor")
      : t(locale, "museum.catalogue.home.loop.s3.gift", {
          donor: paid.donor.label,
        });
  }
  if (paid.kind === "communityPurchase") {
    const amount = etherText(paid.priceWei);
    return amount === null
      ? t(locale, "museum.catalogue.home.loop.s3.communityNoAmount")
      : t(locale, "museum.catalogue.home.loop.s3.community", { amount });
  }
  if (paid.kind === "openCall") {
    return t(locale, "museum.catalogue.home.loop.s3.openCall");
  }
  return paid.funders.length === 0
    ? t(locale, "museum.catalogue.home.loop.s3.memeCard")
    : t(locale, "museum.catalogue.home.loop.s3.memeCardWith", {
        names: formatList(
          locale,
          paid.funders.map((funder) => funder.label)
        ),
      });
}

function paidLine(story: LoopStory): string {
  if (story.paid.kind === "gift") {
    return t(locale, "museum.catalogue.home.loop.s3.giftLine");
  }
  if (story.paid.kind === "communityPurchase") {
    return t(locale, "museum.catalogue.home.loop.s3.communityLine");
  }
  return t(locale, "museum.catalogue.home.loop.s3.line");
}

function headlineOf(station: number, story: LoopStory): string {
  switch (station) {
    case 0:
      return t(locale, "museum.catalogue.home.loop.s0.headline");
    case 1:
      return t(locale, "museum.catalogue.home.loop.s1.headline");
    case 2:
      return t(locale, "museum.catalogue.home.loop.s2.headline");
    case 3:
      return paidHeadline(story);
    case 4:
      return t(locale, "museum.catalogue.home.loop.s4.headline");
    case 5:
      return t(locale, "museum.catalogue.home.loop.s5.headline");
    case 6:
      return t(locale, "museum.catalogue.home.loop.s6.headline");
    default:
      return t(locale, "museum.catalogue.home.loop.s7.headline");
  }
}

function lineOf(station: number, story: LoopStory): string {
  switch (station) {
    case 0:
      return t(locale, "museum.catalogue.home.loop.s0.line");
    case 1:
      return t(locale, "museum.catalogue.home.loop.s1.line");
    case 2:
      return chosenLine(story);
    case 3:
      return paidLine(story);
    case 4:
      return t(locale, "museum.catalogue.home.loop.s4.line");
    case 5:
      return t(locale, "museum.catalogue.home.loop.s5.line");
    case 6:
      return t(locale, "museum.catalogue.home.loop.s6.line");
    default:
      return t(locale, "museum.catalogue.home.loop.s7.line");
  }
}

/* ------------------------------------------------------------------ */
/* Proof layers                                                        */
/* ------------------------------------------------------------------ */

function ProofLink({
  href,
  children,
}: Readonly<{ href: string; children: ReactNode }>) {
  const external = /^https?:\/\//u.test(href);
  return external ? (
    <a href={href} rel="noreferrer" className={LINK}>
      {children}
    </a>
  ) : (
    <Link href={href} className={LINK}>
      {children}
    </Link>
  );
}

function ProofItem({
  label,
  children,
}: Readonly<{ label: string; children: ReactNode }>) {
  return (
    <div className="tw-min-w-0">
      <dt className={LABEL}>{label}</dt>
      <dd className="tw-m-0 tw-mt-0.5 tw-min-w-0 tw-break-all tw-text-sm tw-leading-6 tw-text-iron-100">
        {children}
      </dd>
    </div>
  );
}

type CheckState =
  | { readonly kind: "idle" | "checking" | "unavailable" | "mismatch" }
  | { readonly kind: "verified"; readonly host: string };

/**
 * Fetches the record's bytes by the CID the chain names and checks them
 * against the digest the chain records, in this browser.
 */
async function checkRecord(check: LoopRecordCheck): Promise<CheckState> {
  const [{ createCidFetcher }, { verifyOnchainContent }] = await Promise.all([
    import("@/lib/museum/onchain/ipfs"),
    import("@/lib/museum/onchain/verify"),
  ]);
  const expected = {
    contentHash: {
      algorithm: check.algorithm,
      digest: check.digest as `0x${string}`,
      canonicalizationId: "0x" as `0x${string}`,
    },
    canonicalizationLiteral: check.canonicalizationLiteral,
    cid: check.cid as `0x${string}`,
  };
  const verified = (bytes: Uint8Array) =>
    verifyOnchainContent(expected, { kind: "bytes", bytes }).status ===
    "verified";
  const fetchCid = createCidFetcher(
    getMediaResolverSource(publicEnv.MEDIA_RESOLVER_ENDPOINT),
    (input, init) =>
      fetch(input, { ...init, credentials: "omit", referrerPolicy: "no-referrer" })
  );
  const fetched = await fetchCid(check.cid as `0x${string}`, verified);
  if (fetched === null) return { kind: "unavailable" };
  return fetched.accepted
    ? { kind: "verified", host: fetched.host }
    : { kind: "mismatch" };
}

function RecordCheck({ check }: Readonly<{ check: LoopRecordCheck | null }>) {
  const [state, setState] = useState<CheckState>({ kind: "idle" });
  if (check === null) return null;
  const run = () => {
    setState({ kind: "checking" });
    checkRecord(check)
      .then(setState)
      .catch(() => setState({ kind: "unavailable" }));
  };
  let result: string | null = null;
  if (state.kind === "verified") {
    result = t(locale, "museum.catalogue.home.loop.check.verified", {
      host: state.host,
    });
  } else if (state.kind === "mismatch") {
    result = t(locale, "museum.catalogue.home.loop.check.mismatch");
  } else if (state.kind === "unavailable") {
    result = t(locale, "museum.catalogue.home.loop.check.unavailable");
  }
  return (
    <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-x-4 tw-gap-y-2 sm:tw-col-span-2">
      <button
        type="button"
        onClick={run}
        disabled={state.kind === "checking"}
        className={`${LINE_BUTTON} disabled:tw-opacity-60`}
      >
        {t(
          locale,
          state.kind === "checking"
            ? "museum.catalogue.home.loop.check.running"
            : "museum.catalogue.home.loop.check.run"
        )}
      </button>
      <p
        aria-live="polite"
        className={`tw-m-0 tw-text-sm ${state.kind === "verified" ? "tw-text-primary-200" : "tw-text-iron-300"}`}
      >
        {result ?? ""}
      </p>
    </div>
  );
}

function ProofBody({
  station,
  story,
  safe,
  registry,
}: Readonly<{
  station: number;
  story: LoopStory;
  safe: string | null;
  registry: string | null;
}>) {
  const items: ReactNode[] = [];
  const add = (key: string, label: MessageKey, value: ReactNode) =>
    items.push(
      <ProofItem key={key} label={t(locale, label)}>
        {value}
      </ProofItem>
    );
  const { record } = story;
  switch (station) {
    case 0:
      add("work", "museum.catalogue.home.loop.proof.work", (
        <ProofLink href={story.href}>{story.title}</ProofLink>
      ));
      add("acquisition", "museum.catalogue.home.loop.proof.acquisition", (
        <ProofLink href={story.acquisition.href}>
          {story.acquisition.label}
        </ProofLink>
      ));
      break;
    case 1:
      add("token", "museum.catalogue.home.loop.proof.token", (
        story.token.href === null ? (
          story.token.caip19
        ) : (
          <ProofLink href={story.token.href}>
            {t(locale, "museum.catalogue.home.loop.proof.tokenLink")}
          </ProofLink>
        )
      ));
      add("caip", "museum.catalogue.home.loop.proof.caip19", (
        <span className={MONO}>{story.token.caip19}</span>
      ));
      break;
    case 2: {
      const { decision } = story.chosen;
      add("decision", "museum.catalogue.home.loop.proof.decision", (
        <ProofLink href={decision.href}>{decision.name}</ProofLink>
      ));
      if (decision.wave !== null) {
        add("wave", "museum.catalogue.home.loop.proof.wave", (
          <ProofLink href={decision.wave.href}>{decision.wave.label}</ProofLink>
        ));
      }
      add("decisionRecord", "museum.catalogue.home.loop.proof.recordId", (
        <span className={MONO}>{decision.recordId}</span>
      ));
      break;
    }
    case 3:
      if (story.transactions.length === 0) {
        add("acquisition", "museum.catalogue.home.loop.proof.acquisition", (
          <ProofLink href={story.acquisition.href}>
            {story.acquisition.label}
          </ProofLink>
        ));
      }
      for (const transaction of story.transactions) {
        const date = museumDate(transaction.date) ?? "";
        add(
          transaction.hash,
          transaction.step === "paid"
            ? "museum.catalogue.home.loop.proof.payment"
            : "museum.catalogue.home.loop.proof.transfer",
          <ProofLink href={ethereumTransactionUrl(transaction.hash)}>
            {date === ""
              ? shortenValue(transaction.hash, 10, 8)
              : t(locale, "museum.catalogue.home.loop.proof.txOn", {
                  date,
                  hash: shortenValue(transaction.hash, 10, 8),
                })}
          </ProofLink>
        );
      }
      break;
    case 4:
      if (story.received !== null) {
        add("received", "museum.catalogue.home.loop.proof.transfer", (
          <ProofLink href={ethereumTransactionUrl(story.received.hash)}>
            {shortenValue(story.received.hash, 10, 8)}
          </ProofLink>
        ));
      }
      if (safe !== null) {
        add("safe", "museum.catalogue.home.loop.proof.safe", (
          <ProofLink href={ethereumAddressUrl(safe)}>{safe}</ProofLink>
        ));
      }
      break;
    case 5:
      if (record.digest !== null) {
        add("digest", "museum.catalogue.home.loop.proof.digest", (
          <span className={MONO}>{record.digest}</span>
        ));
      }
      if (record.cid !== null) {
        add("cid", "museum.catalogue.home.loop.proof.cid", (
          <ProofLink href={ipfsGatewayUrl(record.cid)}>{record.cid}</ProofLink>
        ));
      }
      if (record.transactionHash !== null) {
        add("tx", "museum.catalogue.home.loop.proof.published", (
          <ProofLink href={sepoliaTransactionUrl(record.transactionHash)}>
            {shortenValue(record.transactionHash, 10, 8)}
          </ProofLink>
        ));
      }
      items.push(<RecordCheck key="check" check={record.check} />);
      break;
    case 6:
      add("door1", "museum.catalogue.home.loop.proof.door1", (
        t(locale, "museum.catalogue.home.loop.proof.door1Text")
      ));
      add("door2", "museum.catalogue.home.loop.proof.door2", (
        story.imageCid === null ? (
          t(locale, "museum.catalogue.home.loop.proof.door2Text")
        ) : (
          <ProofLink href={ipfsGatewayUrl(story.imageCid)}>
            {t(locale, "museum.catalogue.home.loop.proof.door2Text")}
          </ProofLink>
        )
      ));
      add("door3", "museum.catalogue.home.loop.proof.door3", (
        record.cid === null ? (
          t(locale, "museum.catalogue.home.loop.proof.door3Text")
        ) : (
          <ProofLink href={ipfsGatewayUrl(record.cid)}>
            {t(locale, "museum.catalogue.home.loop.proof.door3Text")}
          </ProofLink>
        )
      ));
      add("door4", "museum.catalogue.home.loop.proof.door4", (
        registry === null ? (
          t(locale, "museum.catalogue.home.loop.proof.door4Text")
        ) : (
          <ProofLink href={sepoliaAddressUrl(registry)}>
            {t(locale, "museum.catalogue.home.loop.proof.door4Text")}
          </ProofLink>
        )
      ));
      break;
    default:
      add("sources", "museum.catalogue.home.loop.proof.sources", (
        t(locale, "museum.catalogue.home.loop.proof.sourcesText")
      ));
  }
  return (
    <dl className="tw-m-0 tw-grid tw-gap-x-8 tw-gap-y-3 sm:tw-grid-cols-2">
      {items}
    </dl>
  );
}

/* ------------------------------------------------------------------ */
/* The loop map                                                        */
/* ------------------------------------------------------------------ */

function LoopMap({
  station,
  size,
}: Readonly<{ station: number; size: number }>) {
  const radius = size / 2 - (size > 60 ? 10 : 5);
  const centre = size / 2;
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      className="tw-shrink-0"
    >
      <circle
        cx={centre}
        cy={centre}
        r={radius}
        fill="none"
        strokeWidth={1}
        className="tw-stroke-iron-700"
      />
      {Array.from({ length: STATIONS }, (_, index) => {
        const angle = -Math.PI / 2 + (index * 2 * Math.PI) / STATIONS;
        const current = index === station - 1;
        const seen = index < station - 1;
        const big = size > 60;
        let tone = "tw-fill-iron-700";
        if (current) tone = "tw-fill-primary-300";
        else if (seen) tone = "tw-fill-iron-200";
        return (
          <circle
            key={index}
            cx={centre + radius * Math.cos(angle)}
            cy={centre + radius * Math.sin(angle)}
            r={(current ? 6 : 3.5) * (big ? 1 : 0.7)}
            className={`${tone} tw-transition-[fill] tw-duration-300 motion-reduce:tw-transition-none`}
          />
        );
      })}
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* The loop                                                            */
/* ------------------------------------------------------------------ */

interface HomeLoopProps {
  readonly stories: readonly LoopStory[];
  readonly ways: readonly AcquisitionPath[];
  /** The story the visit opens on. */
  readonly openingId: string;
  /** The Safe that holds the works, from the records. */
  readonly safe: string | null;
  /** The registry the records are read from, on Sepolia. */
  readonly registry: string | null;
  readonly aboutHref: string;
  readonly waveHref: string;
  readonly signersHref: string;
}

/**
 * One real work followed around the museum of the network: its token, the
 * vote that chose it, who paid, the Safe that holds it, its record, and the
 * doors that open it. A chooser at the top switches the way in at any
 * station, each way showing a real work that came that way. On a first
 * visit the loop plays by itself once it is in view, unless the visitor's
 * system asks for reduced motion or the browser is automated; any touch,
 * click or key stops it, and Pause stops it too.
 */
export function HomeLoop({
  stories,
  ways,
  openingId,
  safe,
  registry,
  aboutHref,
  waveHref,
  signersHref,
}: HomeLoopProps) {
  const id = useId();
  const headlineId = `${id}-headline`;
  const proofId = `${id}-proof`;
  const root = useRef<HTMLElement>(null);
  const [storyId, setStoryId] = useState(openingId);
  const [station, setStation] = useState(0);
  const [proofOpen, setProofOpen] = useState(false);
  const [switchedOff, setSwitchedOff] = useState(false);
  const [chosenWay, setChosenWay] = useState<AcquisitionPath | null>(null);
  const [seenWays, setSeenWays] = useState<readonly AcquisitionPath[]>([]);
  const [announcement, setAnnouncement] = useState("");
  /** "pending" waits for the opening; "playing" moves on; "stopped" never again. */
  const [autoplay, setAutoplay] = useState<"pending" | "playing" | "stopped">(
    "pending"
  );
  const [signers, setSigners] = useState<SignersState>({ kind: "idle" });
  const touchStart = useRef<number | null>(null);

  const reducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    prefersReducedMotion,
    () => true
  );
  const automated = useSyncExternalStore(
    subscribeNever,
    automatedBrowser,
    () => true
  );
  const visible = useSyncExternalStore(
    subscribeVisibility,
    pageVisible,
    () => false
  );
  const inView = useInView(root);

  const story =
    stories.find((item) => item.id === storyId) ?? stories[0] ?? null;

  // Autoplay may start only on a first visit, with motion allowed.
  useEffect(() => {
    if (autoplay !== "pending") return;
    if (reducedMotion || automated || !firstVisit()) setAutoplay("stopped");
  }, [autoplay, reducedMotion, automated]);

  const running = inView && visible && !reducedMotion && !automated;

  useEffect(() => {
    if (!running || autoplay === "stopped") return undefined;
    const delay = autoplay === "pending" ? OPENING_MS : DWELL_MS;
    const timer = window.setTimeout(() => {
      if (autoplay === "pending") {
        rememberVisit();
        setAutoplay("playing");
        setStation(1);
        if (story !== null) setSeenWays([story.way]);
        return;
      }
      setStation((value) => {
        if (value >= STATIONS) {
          setAutoplay("stopped");
          return value;
        }
        return value + 1;
      });
    }, delay);
    return () => window.clearTimeout(timer);
  }, [running, autoplay, station, story]);

  // The playing loop stops at the last station.
  useEffect(() => {
    if (autoplay === "playing" && station >= STATIONS) setAutoplay("stopped");
  }, [autoplay, station]);

  const loadSigners = useCallback(() => {
    setSigners({ kind: "reading" });
    fetch(signersHref, { signal: AbortSignal.timeout(SIGNERS_TIMEOUT_MS) })
      .then(async (response) => {
        const body = (await response.json()) as {
          status?: string;
          report?: SignersReport;
        };
        setSigners(
          response.ok && body.status === "ready" && body.report !== undefined
            ? { kind: "read", report: body.report }
            : { kind: "failed" }
        );
      })
      .catch(() => setSigners({ kind: "failed" }));
  }, [signersHref]);

  // The signers are read once, when the loop first comes near the Held station.
  useEffect(() => {
    if (station >= 3 && signers.kind === "idle") loadSigners();
  }, [station, signers.kind, loadSigners]);

  const stop = useCallback(() => {
    if (autoplay !== "stopped") {
      rememberVisit();
      setAutoplay("stopped");
    }
  }, [autoplay]);

  if (story === null) return null;

  const announce = (next: number, nextStory: LoopStory) =>
    setAnnouncement(
      next === 0
        ? headlineOf(0, nextStory)
        : t(locale, "museum.catalogue.home.loop.announce", {
            station: formatInteger(locale, next),
            total: formatInteger(locale, STATIONS),
            name: stationName(next),
            headline: headlineOf(next, nextStory),
          })
    );

  const goTo = (next: number) => {
    const target = Math.max(0, Math.min(STATIONS, next));
    stop();
    setStation(target);
    setProofOpen(false);
    announce(target, story);
  };

  /** A work that came `way`, drawn at random, other than the one shown. */
  const pickStory = (way: AcquisitionPath): LoopStory | null => {
    const onWay = stories.filter((item) => item.way === way);
    const others = onWay.filter((item) => item.id !== story.id);
    const pool = others.length > 0 ? others : onWay;
    return pool[draw(pool.length)] ?? null;
  };

  const chooseWay = (way: AcquisitionPath, surprise = false) => {
    const next = pickStory(way);
    if (next === null) return;
    stop();
    setStoryId(next.id);
    setChosenWay(surprise ? null : way);
    setSeenWays((seen) => (seen.includes(way) ? seen : [...seen, way]));
    setSwitchedOff(false);
    const target = station === 0 || station === STATIONS ? 1 : station;
    setStation(target);
    announce(target, next);
  };

  const surprise = () => {
    const others = ways.filter((way) => way !== story.way);
    const pool = others.length > 0 ? others : ways;
    const way = pool[draw(pool.length)];
    if (way !== undefined) chooseWay(way, true);
  };

  const nextWay =
    ways.find((way) => !seenWays.includes(way) && way !== story.way) ??
    ways.find((way) => way !== story.way) ??
    null;

  /** Pause and Play decide autoplay themselves; any other touch or key stops it. */
  const onPlayControl = (target: EventTarget) =>
    target instanceof Element && target.closest("[data-loop-play]") !== null;

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    const target = event.target as HTMLElement;
    if (target.closest("input, textarea, select, [contenteditable]")) return;
    if (event.key === "ArrowRight") {
      event.preventDefault();
      goTo(station + 1);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      goTo(station - 1);
    } else if (!onPlayControl(target)) {
      stop();
    }
  };

  const onPointerDown = (event: PointerEvent<HTMLElement>) => {
    if (!onPlayControl(event.target)) stop();
  };

  /** Keyboard focus entering the tour stops it, as a touch does. */
  const onFocus = (event: FocusEvent<HTMLElement>) => {
    const target = event.target;
    if (onPlayControl(target)) return;
    try {
      if (target.matches(":focus-visible")) stop();
    } catch {
      stop();
    }
  };

  const onTouchStart = (event: TouchEvent<HTMLDivElement>) => {
    touchStart.current = event.touches[0]?.clientX ?? null;
  };
  const onTouchEnd = (event: TouchEvent<HTMLDivElement>) => {
    const start = touchStart.current;
    touchStart.current = null;
    const end = event.changedTouches[0]?.clientX;
    if (start === null || end === undefined) return;
    const distance = end - start;
    if (Math.abs(distance) < 48) return;
    goTo(station + (distance < 0 ? 1 : -1));
  };

  const togglePlay = () => {
    if (autoplay === "playing") {
      stop();
      return;
    }
    rememberVisit();
    setAutoplay("playing");
    if (station >= STATIONS) setStation(0);
  };

  const playing = autoplay === "playing" && running;
  const headline = headlineOf(station, story);
  const line = lineOf(station, story);
  const counter =
    station === 0
      ? t(locale, "museum.catalogue.home.loop.counterStart", {
          total: formatInteger(locale, STATIONS),
        })
      : t(locale, "museum.catalogue.home.loop.counter", {
          station: formatInteger(locale, station),
          total: formatInteger(locale, STATIONS),
        });

  let visual: ReactNode;
  switch (station) {
    case 0:
      visual = <OpeningVisual story={story} />;
      break;
    case 1:
      visual = <TokenVisual story={story} />;
      break;
    case 2:
      visual = <ChosenVisual story={story} />;
      break;
    case 3:
      visual = <FundsVisual story={story} />;
      break;
    case 4:
      visual = (
        <HeldVisual story={story} signers={signers} onRetry={loadSigners} />
      );
      break;
    case 5:
      visual = <KeptVisual story={story} />;
      break;
    case 6:
      visual = (
        <DoorsVisual
          story={story}
          off={switchedOff}
          onToggle={() => setSwitchedOff((value) => !value)}
          registry={registry}
        />
      );
      break;
    default:
      visual = (
        <JoinVisual
          story={story}
          aboutHref={aboutHref}
          waveHref={waveHref}
          nextWay={nextWay}
          onFollow={(way) => chooseWay(way)}
        />
      );
  }

  const wayButton = (
    way: AcquisitionPath | "surprise",
    label: string,
    pressed: boolean,
    onClick: () => void
  ) => (
    <button
      key={way}
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={`tw-inline-flex tw-min-h-11 tw-shrink-0 tw-cursor-pointer tw-items-center tw-rounded-full tw-border tw-border-solid tw-px-4 tw-text-sm tw-font-medium tw-transition-colors tw-duration-200 motion-reduce:tw-transition-none ${FOCUS} ${
        pressed
          ? "tw-border-iron-50 tw-bg-iron-50 tw-text-black"
          : "tw-border-iron-700 tw-bg-transparent tw-text-iron-200 hover:tw-border-iron-400 hover:tw-text-white"
      }`}
    >
      {label}
    </button>
  );

  return (
    <section
      ref={root}
      aria-labelledby={headlineId}
      onPointerDown={onPointerDown}
      onFocus={onFocus}
      onKeyDown={onKeyDown}
      className="tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-iron-800 tw-pt-8"
    >
      <div className="tw-grid tw-grid-cols-1 lg:tw-grid-cols-[minmax(0,1.5fr)_minmax(21rem,1fr)] lg:tw-grid-rows-[auto_auto_auto_1fr_auto]">
        {/* Header: where the loop is, and Pause. */}
        <div className="tw-flex tw-items-center tw-justify-between tw-gap-4 lg:tw-col-start-2 lg:tw-row-start-1 lg:tw-pl-10">
          <p className="tw-m-0 tw-text-sm tw-tabular-nums tw-text-iron-400">
            {counter}
          </p>
          <div className="tw-flex tw-items-center tw-gap-2">
            <button
              type="button"
              data-loop-play=""
              onClick={togglePlay}
              aria-label={t(
                locale,
                playing
                  ? "museum.catalogue.home.loop.pause"
                  : "museum.catalogue.home.loop.play"
              )}
              className={`${ICON_BUTTON} tw-border-transparent tw-bg-transparent tw-text-iron-200 hover:tw-text-white`}
            >
              {playing ? (
                <PauseIcon aria-hidden="true" className="tw-size-5" />
              ) : (
                <PlayIcon aria-hidden="true" className="tw-size-5" />
              )}
            </button>
          </div>
        </div>

        {/* The chooser. */}
        <div className="tw-mt-3 lg:tw-col-start-2 lg:tw-row-start-2 lg:tw-mt-5 lg:tw-pl-10">
          <p id={`${id}-ways`} className="tw-m-0 tw-mb-2 tw-text-sm tw-text-iron-400">
            {t(locale, "museum.catalogue.home.loop.waysLabel")}
          </p>
          <div
            role="group"
            aria-labelledby={`${id}-ways`}
            className="tw-flex tw-flex-wrap tw-gap-2"
          >
            {ways.map((way) =>
              wayButton(
                way,
                t(locale, WAY_KEYS[way]),
                chosenWay === way,
                () => chooseWay(way)
              )
            )}
            {ways.length > 1
              ? wayButton(
                  "surprise",
                  t(locale, "museum.catalogue.home.loop.way.surprise"),
                  false,
                  surprise
                )
              : null}
          </div>
        </div>

        {/* The stage: the station's visual. */}
        <div
          onTouchStart={onTouchStart}
          onTouchEnd={onTouchEnd}
          className="tw-relative tw-mt-5 tw-h-[22rem] tw-min-w-0 sm:tw-h-[28rem] lg:tw-col-start-1 lg:tw-row-span-5 lg:tw-row-start-1 lg:tw-mt-0 lg:tw-h-[40rem] lg:tw-pr-10"
        >
          <div key={`${station}-${story.id}`} className={`tw-h-full ${FADE_IN}`}>
            {visual}
          </div>
          {playing ? (
            <span
              aria-hidden="true"
              className="tw-absolute tw-bottom-0 tw-left-0 tw-h-px tw-w-full tw-bg-iron-800 lg:tw-right-10 lg:tw-w-auto"
            >
              <span
                key={`${station}-${autoplay}`}
                className={`${styles["progress"] ?? ""} tw-block tw-h-px tw-origin-left tw-bg-primary-300`}
                style={{
                  animationDuration: `${autoplay === "pending" ? OPENING_MS : DWELL_MS}ms`,
                }}
              />
            </span>
          ) : null}
        </div>

        {/* The map of the loop, on wide screens. */}
        <nav
          aria-label={t(locale, "museum.catalogue.home.loop.mapLabel")}
          className="tw-hidden lg:tw-col-start-2 lg:tw-row-start-3 lg:tw-mt-8 lg:tw-flex lg:tw-items-center lg:tw-gap-6 lg:tw-border-x-0 lg:tw-border-y-0 lg:tw-border-l lg:tw-border-solid lg:tw-border-iron-800 lg:tw-pl-10"
        >
          <LoopMap station={station} size={112} />
          <ol className="tw-m-0 tw-flex tw-list-none tw-flex-col tw-p-0">
            {Array.from({ length: STATIONS }, (_, index) => {
              const number = index + 1;
              const current = number === station;
              return (
                <li key={number}>
                  <button
                    type="button"
                    aria-current={current ? "step" : undefined}
                    onClick={() => goTo(number)}
                    className={`tw-flex tw-min-h-7 tw-cursor-pointer tw-items-baseline tw-gap-2 tw-border-0 tw-bg-transparent tw-p-0 tw-text-left tw-text-sm tw-leading-7 ${FOCUS} ${
                      current
                        ? "tw-font-medium tw-text-primary-200"
                        : "tw-text-iron-400 hover:tw-text-iron-100"
                    }`}
                  >
                    <span className="tw-w-3 tw-tabular-nums">{number}</span>
                    {stationName(number)}
                  </button>
                </li>
              );
            })}
          </ol>
        </nav>

        {/* The station's headline and line. */}
        <div className="tw-mt-6 tw-min-h-[12.5rem] tw-min-w-0 sm:tw-min-h-[11rem] lg:tw-col-start-2 lg:tw-min-h-0 lg:tw-row-start-4 lg:tw-mt-0 lg:tw-flex lg:tw-flex-col lg:tw-justify-end lg:tw-border-x-0 lg:tw-border-y-0 lg:tw-border-l lg:tw-border-solid lg:tw-border-iron-800 lg:tw-pl-10">
          <h2
            id={headlineId}
            className="tw-m-0 tw-text-[1.75rem] tw-font-semibold tw-leading-[1.12] tw-tracking-[-0.01em] tw-text-iron-50 sm:tw-text-4xl lg:tw-text-[2.5rem]"
          >
            {headline}
          </h2>
          <p className="tw-m-0 tw-mt-3 tw-max-w-xl tw-text-base tw-leading-7 tw-text-iron-300 sm:tw-text-lg sm:tw-leading-8">
            {line}
          </p>
        </div>

        {/* Proof, and the way round. */}
        <div className="tw-mt-5 lg:tw-col-start-2 lg:tw-row-start-5 lg:tw-mt-0 lg:tw-border-x-0 lg:tw-border-y-0 lg:tw-border-l lg:tw-border-solid lg:tw-border-iron-800 lg:tw-pl-10 lg:tw-pt-7">
          <div className="tw-flex tw-items-center tw-gap-2">
            <button
              type="button"
              aria-expanded={proofOpen}
              aria-controls={proofId}
              onClick={() => setProofOpen((value) => !value)}
              className={LINE_BUTTON}
            >
              {t(locale, "museum.catalogue.home.loop.proof")}
              <ChevronDownIcon
                aria-hidden="true"
                className={`tw-size-4 tw-transition-transform tw-duration-200 motion-reduce:tw-transition-none ${proofOpen ? "tw-rotate-180" : ""}`}
              />
            </button>
            <span className="tw-flex-1" />
            <span className="lg:tw-hidden">
              <LoopMap station={station} size={40} />
            </span>
            <button
              type="button"
              onClick={() => goTo(station - 1)}
              disabled={station === 0}
              aria-label={t(locale, "museum.catalogue.home.loop.previous")}
              className={`${ICON_BUTTON} tw-border-iron-700 tw-bg-transparent tw-text-iron-100 hover:tw-border-iron-400 disabled:tw-cursor-not-allowed disabled:tw-opacity-40`}
            >
              <ChevronLeftIcon aria-hidden="true" className="tw-size-4" />
            </button>
            <button
              type="button"
              onClick={() => goTo(station >= STATIONS ? 0 : station + 1)}
              aria-label={t(
                locale,
                station >= STATIONS
                  ? "museum.catalogue.home.loop.restart"
                  : "museum.catalogue.home.loop.next"
              )}
              className={`${ICON_BUTTON} tw-border-iron-50 tw-bg-iron-50 tw-text-black hover:tw-bg-white`}
            >
              <ChevronRightIcon aria-hidden="true" className="tw-size-4" />
            </button>
          </div>
          <div
            id={proofId}
            hidden={!proofOpen}
            className="tw-mt-4 tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-iron-800 tw-pt-4"
          >
            {proofOpen ? (
              <ProofBody
                station={station}
                story={story}
                safe={safe}
                registry={registry}
              />
            ) : null}
          </div>
        </div>
      </div>
      <p aria-live="polite" className="tw-sr-only">
        {announcement}
      </p>
    </section>
  );
}
