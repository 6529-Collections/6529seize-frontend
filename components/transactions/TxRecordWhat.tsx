"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import type { Hex } from "viem";

import { formatFake6529 } from "@/components/chain-identity/chainAmount";
import { shortHex } from "@/components/chain-identity/chainIdentityUi";
import type { SupportedLocale } from "@/i18n/locales";
import { t, tRich } from "@/i18n/messages";
import "@/i18n/namespaces/transactions";
import { chainGateway } from "@/lib/chain-identity/gateway";
import type {
  RecordModel,
  RecordSource,
} from "@/lib/chain-transactions/recordModel";
import type { RecordPart } from "@/lib/chain-transactions/records/types";

import { TX_CARD, TX_LINK, TX_MONO, TxFact } from "./txUi";
import { txKey } from "./useTxBase";

/**
 * A transaction's record in words, for any type: the sentence of what it
 * did, and what it was signed with, each value under a plain name. The
 * words come from recordModel; accounts show by their identity's handle
 * where the chain names one.
 */

const ADDRESS = /^0x[0-9a-f]{40}$/;

/** The identity behind an account: an identity's id, or a wallet's. */
function useIdentityOf(account: Hex, open: boolean) {
  const wallet = ADDRESS.test(account);
  return useQuery({
    queryKey: txKey(wallet ? "by-wallet" : "by-id", account),
    queryFn: ({ signal }) =>
      wallet
        ? chainGateway.getIdentityByWallet(account, signal)
        : chainGateway.getIdentity(account, signal),
    enabled: open,
    staleTime: 60_000,
  });
}

/**
 * An account: an identity by its @handle, linked to its page (plain text
 * inside another link); a wallet by its short address, and in the details
 * with its identity's handle.
 */
function Account({
  locale,
  account,
  open,
  long = false,
  links = true,
  compact = false,
}: {
  readonly locale: SupportedLocale;
  readonly account: Hex;
  readonly open: boolean;
  readonly long?: boolean;
  readonly links?: boolean;
  readonly compact?: boolean;
}) {
  const identity = useIdentityOf(account, open);
  const handle = identity.data?.handle ?? null;
  const wallet = ADDRESS.test(account);
  if (!wallet && handle !== null) {
    return links ? (
      <Link href={`/${encodeURIComponent(handle)}`} className={TX_LINK}>
        @{handle}
      </Link>
    ) : (
      <>@{handle}</>
    );
  }
  const short = (
    <span
      className={
        compact
          ? "tw-font-medium tw-tabular-nums tw-text-iron-100"
          : "tw-font-mono"
      }
      title={account}
    >
      {shortHex(account)}
    </span>
  );
  if (!wallet || !long || handle === null) {
    return short;
  }
  return (
    <>
      {tRich(locale, "transactions.records.walletOf", {
        wallet: short,
        handle,
      }).map((part, i) => (
        <Fragment key={i}>{part}</Fragment>
      ))}
    </>
  );
}

/**
 * One part of a sentence or detail, in words. `links` false names
 * identities without links, for a part shown inside a link of its own.
 */
export function Part({
  locale,
  part,
  open,
  long = false,
  links = true,
  compact = false,
}: {
  readonly locale: SupportedLocale;
  readonly part: RecordPart;
  readonly open: boolean;
  readonly long?: boolean;
  readonly links?: boolean;
  readonly compact?: boolean;
}): ReactNode {
  if (typeof part === "string") {
    return part;
  }
  if ("account" in part) {
    return (
      <Account
        locale={locale}
        account={part.account}
        open={open}
        long={long}
        links={links}
        compact={compact}
      />
    );
  }
  const values = part.values ?? {};
  return (
    <>
      {tRich<ReactNode>(
        locale,
        part.words,
        Object.fromEntries(
          Object.entries(values).map(([name, value]) => [
            name,
            <Part
              key={name}
              locale={locale}
              part={value}
              open={open}
              links={links}
              compact={compact}
            />,
          ])
        )
      ).map((p, i) => (
        <Fragment key={i}>{p}</Fragment>
      ))}
    </>
  );
}

const SENTENCE = {
  done: "transactions.records.sentence.done",
  asked: "transactions.records.sentence.asked",
  tried: "transactions.records.sentence.tried",
} as const;

/** "@alice claimed the handle @alice2.", or asked to, or tried to. */
export function RecordSentence({
  locale,
  model,
  open,
  compact = false,
}: {
  readonly locale: SupportedLocale;
  readonly model: RecordModel;
  readonly open: boolean;
  readonly compact?: boolean;
}) {
  const nobody = model.byValidators
    ? "transactions.records.sentence.validator"
    : "transactions.records.sentence.someone";
  const who =
    model.who === null ? (
      t(locale, nobody)
    ) : (
      <Part locale={locale} part={model.who} open={open} compact={compact} />
    );
  const what = (
    <Part
      locale={locale}
      part={{ words: model.what.key, values: model.what.values }}
      open={open}
      compact={compact}
    />
  );
  return (
    <p
      className={
        compact
          ? "tw-m-0 tw-break-words tw-text-sm tw-leading-6 tw-text-iron-300"
          : "tw-m-0 tw-break-words tw-text-base tw-leading-7 tw-text-iron-100"
      }
      data-sentence={model.outcome}
    >
      {tRich<ReactNode>(locale, SENTENCE[model.outcome], { who, what }).map(
        (p, i) => (
          <Fragment key={i}>{p}</Fragment>
        )
      )}
    </p>
  );
}

/**
 * "Sent by validators": a transaction no one signs on a screen; or, for
 * one any wallet may send, "Usually sent by validators' software".
 */
function ByValidators({
  locale,
  usually = false,
}: {
  readonly locale: SupportedLocale;
  readonly usually?: boolean;
}) {
  return (
    <p className="tw-m-0 tw-flex tw-flex-wrap tw-items-center tw-gap-2 tw-text-sm tw-text-iron-300">
      <span
        className="tw-rounded-full tw-border tw-border-solid tw-border-white/10 tw-px-2.5 tw-py-0.5 tw-text-xs tw-font-semibold tw-text-iron-200"
        data-by-validators={usually ? "usually" : "only"}
      >
        {t(
          locale,
          usually
            ? "transactions.records.usuallyValidators"
            : "transactions.records.byValidators"
        )}
      </span>
      {!usually && t(locale, "transactions.records.byValidatorsNote")}
    </p>
  );
}

/**
 * Where the node gave the transaction's row without what was signed: still
 * reading it again, or read again without it.
 */
export type BodyLate = "reading" | "missing" | null;

function LateBody({
  locale,
  late,
  onRetry,
}: {
  readonly locale: SupportedLocale;
  readonly late: Exclude<BodyLate, null>;
  readonly onRetry: () => void;
}) {
  if (late === "reading") {
    return (
      <p className="tw-m-0 tw-text-sm tw-text-iron-400" data-signed="reading">
        {t(locale, "transactions.records.reading")}
      </p>
    );
  }
  return (
    <div className="tw-flex tw-flex-col tw-items-start" data-signed="missing">
      <p className="tw-m-0 tw-text-sm tw-text-iron-300" role="status">
        {t(locale, "transactions.records.missing")}
      </p>
      <button
        type="button"
        onClick={onRetry}
        className={`${TX_LINK} tw-mt-2 tw-border-0 tw-bg-transparent tw-p-0 tw-text-sm`}
      >
        {t(locale, "transactions.records.retry")}
      </button>
    </div>
  );
}

/**
 * What it was signed with: the signer, the identity it acted for, each
 * value of its body, and the fee limit where this browser kept it. Says
 * so where the values are this browser's own copy. Nothing where none of
 * that is known.
 */
export function RecordDetails({
  locale,
  model,
  source,
  feeMost,
  open,
  late = null,
  onRetry,
  kept = false,
}: {
  readonly locale: SupportedLocale;
  readonly model: RecordModel;
  readonly source: RecordSource | null;
  /** The most it could pay, as this browser kept it; null where it didn't. */
  readonly feeMost: bigint | null;
  readonly open: boolean;
  readonly late?: BodyLate;
  readonly onRetry?: () => void;
  /** Whether the values shown are what this browser kept when it signed. */
  readonly kept?: boolean;
}) {
  const signer = source?.signer ?? null;
  const principal = source?.principal ?? null;
  const known =
    signer !== null ||
    principal !== null ||
    model.details.length > 0 ||
    feeMost !== null;
  const badge = model.byValidators || model.usuallyValidators;
  const waiting = late !== null && onRetry !== undefined;
  if (!known && !badge && !waiting) {
    return null;
  }
  return (
    <section
      className={`${TX_CARD} tw-flex tw-flex-col tw-gap-3`}
      aria-labelledby="tx-what"
      data-what={model.op ?? ""}
    >
      <h2
        id="tx-what"
        className="tw-m-0 tw-text-base tw-font-semibold tw-text-iron-100"
      >
        {t(locale, "transactions.records.head")}
      </h2>
      {badge && <ByValidators locale={locale} usually={!model.byValidators} />}
      {known && (
        <dl className="tw-m-0">
          {signer !== null && (
            <TxFact label={t(locale, "transactions.records.signedBy")}>
              <Account locale={locale} account={signer} open={open} long />
            </TxFact>
          )}
          {principal !== null && (
            <TxFact label={t(locale, "transactions.records.forIdentity")}>
              <Account locale={locale} account={principal} open={open} />
            </TxFact>
          )}
          {model.details.map((d) => (
            <TxFact key={d.name} label={t(locale, d.label)}>
              {d.value.kind === "id" ? (
                <span className={TX_MONO} title={d.value.id}>
                  {shortHex(d.value.id)}
                </span>
              ) : (
                <Part locale={locale} part={d.value.part} open={open} long />
              )}
            </TxFact>
          ))}
          {feeMost !== null && (
            <TxFact label={t(locale, "transactions.record.fee")}>
              {t(locale, "transactions.record.feeMost", {
                most: formatFake6529(locale, feeMost, true),
              })}
            </TxFact>
          )}
        </dl>
      )}
      {waiting && <LateBody locale={locale} late={late} onRetry={onRetry} />}
      {kept && !waiting && (
        <p className="tw-m-0 tw-text-sm tw-text-iron-400" data-signed="kept">
          {t(locale, "transactions.records.kept")}
        </p>
      )}
    </section>
  );
}
