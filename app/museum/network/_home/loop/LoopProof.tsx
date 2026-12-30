"use client";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { decisionName } from "@/components/museum/catalogue/decisionName";
import { DEFAULT_LOCALE, type MessageLocale } from "@/i18n/locales";
import "@/i18n/namespaces/museum-catalogue";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import {
  ethereumAddressUrl,
  ethereumTransactionUrl,
  ipfsGatewayUrl,
  registryAddressUrl,
  registryTransactionUrl,
  shortenValue,
} from "@/components/museum/catalogue/explorer";
import { museumDate } from "@/components/museum/catalogue/museumDate";
import { publicEnv } from "@/config/env";
import { formatInteger } from "@/i18n/format";
import { t, type MessageKey } from "@/i18n/messages";
import { getMediaResolverSource } from "@/lib/media/decentralized-media";
import type { LoopRecordCheck, LoopStory, LoopTransaction } from "../loopModel";
import {
  etherText,
  LABEL,
  LINE_BUTTON,
  LINK,
  MONO,
  shortAddress,
} from "./loopParts";

/*
 * The Proof layer of each station of the home page's tour: the records,
 * transactions and files behind what the station shows, each linked to the
 * chain, IPFS or the Museum page that holds it.
 */

/** One proof line: what it is, and the value or link. */
interface ProofLine {
  readonly key: string;
  readonly label: MessageKey;
  readonly value: ReactNode;
}

interface ProofContext {
  readonly story: LoopStory;
  readonly safe: string | null;
  readonly registry: string | null;
}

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

/** A link when there is an address, else the text alone. */
function maybeLink(href: string | null, text: ReactNode): ReactNode {
  return href === null ? text : <ProofLink href={href}>{text}</ProofLink>;
}

function ProofItem({
  label,
  children,
}: Readonly<{ label: string; children: ReactNode }>) {
  return (
    <div className="tw-min-w-0">
      <dt className={LABEL}>{label}</dt>
      <dd className="tw-m-0 tw-mt-0.5 tw-min-w-0 tw-break-words tw-text-sm tw-leading-6 tw-text-iron-100">
        {children}
      </dd>
    </div>
  );
}

type CheckState =
  | { readonly kind: "idle" | "checking" | "unavailable" }
  | { readonly kind: "verified" | "mismatch"; readonly host: string };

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
      fetch(input, {
        ...init,
        credentials: "omit",
        referrerPolicy: "no-referrer",
      })
  );
  const fetched = await fetchCid(check.cid as `0x${string}`, verified);
  if (fetched === null) return { kind: "unavailable" };
  return fetched.accepted
    ? { kind: "verified", host: fetched.host }
    : { kind: "mismatch", host: fetched.host };
}

function checkResult(
  state: CheckState,
  locale: MessageLocale = DEFAULT_LOCALE
): string {
  if (state.kind === "verified") {
    return t(locale, "museum.catalogue.home.loop.check.verified", {
      host: state.host,
    });
  }
  if (state.kind === "mismatch") {
    return t(locale, "museum.catalogue.home.loop.check.mismatch", {
      host: state.host,
    });
  }
  if (state.kind === "unavailable") {
    return t(locale, "museum.catalogue.home.loop.check.unavailable");
  }
  return "";
}

function checkTone(state: CheckState): string {
  if (state.kind === "verified") {
    return "tw-border-x-0 tw-border-y-0 tw-border-l-2 tw-border-solid tw-border-primary-400 tw-pl-3 tw-text-primary-200";
  }
  if (state.kind === "mismatch" || state.kind === "unavailable") {
    return "tw-border-x-0 tw-border-y-0 tw-border-l-2 tw-border-solid tw-border-iron-500 tw-pl-3 tw-text-iron-200";
  }
  return "tw-text-iron-300";
}

function RecordCheck({ check }: Readonly<{ check: LoopRecordCheck }>) {
  const locale = useBrowserLocale();

  const [state, setState] = useState<CheckState>({ kind: "idle" });
  const run = () => {
    setState({ kind: "checking" });
    checkRecord(check)
      .then(setState)
      .catch(() => setState({ kind: "unavailable" }));
  };
  return (
    <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-x-4 tw-gap-y-2">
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
      <p aria-live="polite" className={`tw-m-0 tw-text-sm ${checkTone(state)}`}>
        {checkResult(state, locale)}
      </p>
    </div>
  );
}

function workProof({ story }: ProofContext): ProofLine[] {
  return [
    {
      key: "work",
      label: "museum.catalogue.home.loop.proof.work",
      value: <ProofLink href={story.href}>{story.title}</ProofLink>,
    },
    {
      key: "acquisition",
      label: "museum.catalogue.home.loop.proof.acquisition",
      value: (
        <ProofLink href={story.acquisition.href}>
          {story.acquisition.label}
        </ProofLink>
      ),
    },
  ];
}

function tokenProof(
  { story }: ProofContext,
  locale: MessageLocale = DEFAULT_LOCALE
): ProofLine[] {
  return [
    {
      key: "token",
      label: "museum.catalogue.home.loop.proof.token",
      value: maybeLink(
        story.token.href,
        story.token.href === null
          ? story.token.caip19
          : t(locale, "museum.catalogue.home.loop.proof.tokenLink")
      ),
    },
    {
      key: "caip",
      label: "museum.catalogue.home.loop.proof.caip19",
      value: <span className={MONO}>{story.token.caip19}</span>,
    },
  ];
}

function decisionProof(
  { story }: ProofContext,
  locale: MessageLocale = DEFAULT_LOCALE
): ProofLine[] {
  const { decision } = story.chosen;
  return [
    {
      key: "decision",
      label: "museum.catalogue.home.loop.proof.decision",
      value: (
        <>
          <ProofLink href={decision.href}>
            {decisionName(decision, locale)}
          </ProofLink>
          {decision.wave === null ? null : (
            <>
              {" · "}
              <ProofLink href={decision.wave.href}>
                {t(locale, "museum.catalogue.home.loop.proof.wave")}
              </ProofLink>
            </>
          )}
        </>
      ),
    },
    {
      key: "decisionRecord",
      label: "museum.catalogue.home.loop.proof.recordId",
      value: <Hash value={decision.recordId} />,
    },
  ];
}

/** The day of a date, "" when there is none. */
function dayOf(date: string | null): string {
  return date?.slice(0, 10) ?? "";
}

/** How many of the story's transfers into the Safe fall on each day. */
function transfersByDay(story: LoopStory): Map<string, number> {
  const counts = new Map<string, number>();
  for (const transaction of story.transactions) {
    if (transaction.step !== "received") continue;
    const day = dayOf(transaction.date);
    counts.set(day, (counts.get(day) ?? 0) + 1);
  }
  return counts;
}

/**
 * Several transfers on one day that name no work: the records do not say
 * which is this work's, so one line gives their number and points to the
 * acquisition's page, which counts them too.
 */
function transfersLine(
  story: LoopStory,
  transaction: LoopTransaction,
  count: number,
  locale: MessageLocale = DEFAULT_LOCALE
): ProofLine {
  const date = museumDate(transaction.date, locale);
  return {
    key: `transfers-${dayOf(transaction.date)}`,
    label: "museum.catalogue.home.loop.proof.transfer",
    value: (
      <>
        {date === null ? null : <span className="tw-block">{date}</span>}
        <ProofLink href={`${story.acquisition.href}#steps`}>
          {t(locale, "museum.catalogue.home.loop.proof.transfers", {
            count: formatInteger(locale, count),
          })}
        </ProofLink>
      </>
    ),
  };
}

/** A payment, with its amount in full, or a transfer into the Safe. */
function transactionLine(
  transaction: LoopTransaction,
  locale: MessageLocale = DEFAULT_LOCALE
): ProofLine {
  const date = museumDate(transaction.date, locale);
  const paid = transaction.step === "paid";
  const amount = paid ? etherText(transaction.amountWei, 18, locale) : null;
  return {
    key: transaction.hash,
    label: paid
      ? "museum.catalogue.home.loop.proof.payment"
      : "museum.catalogue.home.loop.proof.transfer",
    value: (
      <>
        {date === null ? null : <span className="tw-block">{date}</span>}
        {amount === null ? null : (
          <span className="tw-block tw-tabular-nums">{amount}</span>
        )}
        <ProofLink href={ethereumTransactionUrl(transaction.hash)}>
          <Hash value={transaction.hash} />
        </ProofLink>
      </>
    ),
  };
}

function fundsProof(
  context: ProofContext,
  locale: MessageLocale = DEFAULT_LOCALE
): ProofLine[] {
  const { story } = context;
  // With no transaction recorded, the acquisition's page holds the facts.
  if (story.transactions.length === 0) {
    return workProof(context).filter((line) => line.key === "acquisition");
  }
  const transfersOn = transfersByDay(story);
  const lines: ProofLine[] = [];
  // Only transfers that name no work are gathered, and only those with a
  // date: when one names this work, the story keeps that one (`received`),
  // and each of several that name it has a row of its own.
  const gather = story.received === null;
  for (const transaction of story.transactions) {
    const day = dayOf(transaction.date);
    const count =
      gather && transaction.step === "received" && day !== ""
        ? (transfersOn.get(day) ?? 1)
        : 1;
    const line =
      count > 1
        ? transfersLine(story, transaction, count, locale)
        : transactionLine(transaction, locale);
    if (!lines.some((item) => item.key === line.key)) lines.push(line);
  }
  return lines;
}

function heldProof({ story, safe }: ProofContext): ProofLine[] {
  const lines: ProofLine[] = [];
  if (story.received !== null) {
    lines.push({
      key: "received",
      label: "museum.catalogue.home.loop.proof.transfer",
      value: (
        <ProofLink href={ethereumTransactionUrl(story.received.hash)}>
          <Hash value={story.received.hash} />
        </ProofLink>
      ),
    });
  }
  if (safe !== null) {
    lines.push({
      key: "safe",
      label: "museum.catalogue.home.loop.proof.safe",
      value: (
        <ProofLink href={ethereumAddressUrl(safe)}>
          <span className={`${MONO} tw-whitespace-nowrap`} title={safe}>
            {shortAddress(safe)}
          </span>
        </ProofLink>
      ),
    });
  }
  return lines;
}

/** A long hash shown short and on one line, with the whole value as its title. */
function Hash({ value }: Readonly<{ value: string }>) {
  return (
    <span className={`${MONO} tw-whitespace-nowrap`} title={value}>
      {shortenValue(value, 10, 8)}
    </span>
  );
}

function recordProof({ story }: ProofContext): ProofLine[] {
  const { record } = story;
  const lines: ProofLine[] = [
    {
      key: "record",
      label: "museum.catalogue.home.loop.record.id",
      value: <Hash value={record.subjectId} />,
    },
  ];
  if (record.releaseId !== null) {
    lines.push({
      key: "release",
      label: "museum.catalogue.home.loop.record.release",
      value: <span className="tw-tabular-nums">{record.releaseId}</span>,
    });
  }
  if (record.digest !== null) {
    lines.push({
      key: "digest",
      label: "museum.catalogue.home.loop.proof.digest",
      value: <Hash value={record.digest} />,
    });
  }
  if (record.cid !== null) {
    lines.push({
      key: "cid",
      label: "museum.catalogue.home.loop.proof.cid",
      value: (
        <ProofLink href={ipfsGatewayUrl(record.cid)}>
          <Hash value={record.cid} />
        </ProofLink>
      ),
    });
  }
  if (story.imageCid !== null) {
    lines.push({
      key: "image",
      label: "museum.catalogue.home.loop.record.files",
      value: (
        <ProofLink href={ipfsGatewayUrl(story.imageCid)}>
          <Hash value={story.imageCid} />
        </ProofLink>
      ),
    });
  }
  if (record.transactionHash !== null) {
    lines.push({
      key: "tx",
      label: "museum.catalogue.home.loop.proof.published",
      value: (
        <ProofLink href={registryTransactionUrl(record.transactionHash)}>
          <Hash value={record.transactionHash} />
        </ProofLink>
      ),
    });
  }
  return lines;
}

function doorsProof(
  { story, registry }: ProofContext,
  locale: MessageLocale = DEFAULT_LOCALE
): ProofLine[] {
  const { record, imageCid } = story;
  return [
    {
      key: "door1",
      label: "museum.catalogue.home.loop.proof.door1",
      value: t(locale, "museum.catalogue.home.loop.proof.door1Text"),
    },
    {
      key: "door2",
      label: "museum.catalogue.home.loop.proof.door2",
      value: maybeLink(
        imageCid === null ? null : ipfsGatewayUrl(imageCid),
        t(locale, "museum.catalogue.home.loop.proof.door2Text")
      ),
    },
    {
      key: "door3",
      label: "museum.catalogue.home.loop.proof.door3",
      value: maybeLink(
        record.cid === null ? null : ipfsGatewayUrl(record.cid),
        t(locale, "museum.catalogue.home.loop.proof.door3Text")
      ),
    },
    {
      key: "door4",
      label: "museum.catalogue.home.loop.proof.door4",
      value: maybeLink(
        registry === null ? null : registryAddressUrl(registry),
        t(locale, "museum.catalogue.home.loop.proof.door4Text")
      ),
    },
  ];
}

function sourcesProof(
  _context: ProofContext,
  locale: MessageLocale
): ProofLine[] {
  return [
    {
      key: "sources",
      label: "museum.catalogue.home.loop.proof.sources",
      value: t(locale, "museum.catalogue.home.loop.proof.sourcesText"),
    },
  ];
}

/** Each station's proof lines, by station number. */
const PROOF_LINES: readonly ((
  context: ProofContext,
  locale: MessageLocale
) => ProofLine[])[] = [
  workProof,
  tokenProof,
  decisionProof,
  fundsProof,
  heldProof,
  recordProof,
  doorsProof,
  sourcesProof,
];

export function ProofBody({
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
  const locale = useBrowserLocale();

  const lines = (PROOF_LINES[station] ?? sourcesProof)(
    {
      story,
      safe,
      registry,
    },
    locale
  );
  return (
    <>
      <dl className="tw-m-0 tw-grid tw-gap-x-8 tw-gap-y-3 sm:tw-grid-cols-2">
        {lines.map((line) => (
          <ProofItem key={line.key} label={t(locale, line.label)}>
            {line.value}
          </ProofItem>
        ))}
      </dl>
      {station === 5 && story.record.check !== null ? (
        <div className="tw-mt-4">
          {/* A new work's record starts unchecked, and a check still running
              for the last one cannot answer for it. */}
          <RecordCheck
            key={`${story.id} ${story.record.check.cid}`}
            check={story.record.check}
          />
        </div>
      ) : null}
    </>
  );
}
