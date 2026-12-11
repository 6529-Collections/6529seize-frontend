"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import type { ReactNode } from "react";
import type { Hex } from "viem";

import { formatFake6529 } from "@/components/chain-identity/chainAmount";
import { shortHex } from "@/components/chain-identity/chainIdentityUi";
import { useSetTitle } from "@/contexts/TitleContext";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useMinuteClock } from "@/hooks/device-signing/useMinuteClock";
import { formatUtcDateTime } from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/transactions";
import { chainGateway, type ChainTxRead } from "@/lib/chain-identity/gateway";
import {
  isSettled,
  refusalWords,
  stateWords,
  txStateOf,
  type TxRecord,
  type TxState,
} from "@/lib/chain-transactions/status";

import { SayLine, TX_CARD, TX_LINK, TX_MONO, TxFact, TxFrame } from "./txUi";
import { txKey, useTxBase, useTxRecords } from "./useTxBase";

const POLL_MS = 5_000;

const codeOf = (code: number | string): string =>
  typeof code === "number" ? `0x${code.toString(16).padStart(4, "0")}` : code;

type Mark = "done" | "now" | "todo";

/** "In a block" and "Final" for each state; "Signed" is always done. */
const MARKS: Readonly<Record<TxState, readonly [Mark, Mark]>> = {
  waiting: ["now", "todo"],
  in_block: ["done", "now"],
  final: ["done", "done"],
  failed: ["done", "todo"],
  dropped: ["todo", "todo"],
  expired: ["todo", "todo"],
  replaced: ["todo", "todo"],
};

const MARK_CLASSES: Readonly<Record<Mark, string>> = {
  done: "tw-border-emerald-400/30 tw-bg-emerald-400/10 tw-text-emerald-200",
  now: "tw-text-primary-200 tw-border-primary-400/40 tw-bg-primary-400/10",
  todo: "tw-border-white/10 tw-text-iron-500",
};

function Steps({
  locale,
  state,
}: {
  readonly locale: SupportedLocale;
  readonly state: TxState;
}) {
  const [inBlock, final] = MARKS[state];
  const steps: readonly (readonly [string, Mark])[] = [
    [t(locale, "transactions.record.stepSigned"), "done"],
    [t(locale, "transactions.record.stepInBlock"), inBlock],
    [t(locale, "transactions.record.stepFinal"), final],
  ];
  return (
    <ol
      className="tw-m-0 tw-flex tw-list-none tw-gap-2 tw-p-0"
      data-steps={state}
    >
      {steps.map(([label, mark]) => (
        <li
          key={label}
          aria-current={mark === "now" ? "step" : undefined}
          className={`tw-flex-1 tw-rounded-lg tw-border tw-border-solid tw-px-3 tw-py-2 tw-text-center tw-text-xs tw-font-semibold ${MARK_CLASSES[mark]}`}
        >
          {label}
        </li>
      ))}
    </ol>
  );
}

function walletWords(
  locale: SupportedLocale,
  wallet: string,
  handle: string | null | undefined
) {
  return handle
    ? t(locale, "transactions.record.walletOf", {
        wallet: shortHex(wallet),
        handle,
      })
    : shortHex(wallet);
}

function recordTitle(
  locale: SupportedLocale,
  record: TxRecord | null | undefined
): string {
  if (record?.kind === "send") {
    return t(locale, "transactions.record.titleSend", {
      amount: formatFake6529(locale, BigInt(record.amount)),
      to: record.toHandle ? `@${record.toHandle}` : shortHex(record.to ?? ""),
    });
  }
  if (record?.kind === "claim") {
    return t(locale, "transactions.record.titleClaim", {
      amount: formatFake6529(locale, BigInt(record.amount)),
    });
  }
  return t(locale, "transactions.page.title");
}

/** The record's state; null until the gateway's read answers. */
function recordState(
  record: TxRecord,
  read: ChainTxRead | undefined,
  now: number
): TxState | null {
  if (record.replaced === true) {
    return "replaced";
  }
  return read === undefined ? null : txStateOf(read, record.expiresAt, now);
}

const isGone = (state: TxState | null): boolean =>
  state === "failed" || state === "expired" || state === "replaced";

/** Where it stands, in steps and a sentence, and where the money goes. */
function RecordStatus({
  locale,
  record,
  state,
  read,
}: {
  readonly locale: SupportedLocale;
  readonly record: TxRecord;
  readonly state: TxState | null;
  readonly read: ChainTxRead | undefined;
}) {
  const result = read?.tx?.result;
  const failedWords =
    state === "failed" && result !== undefined
      ? refusalWords(`${codeOf(result.code)} ${result.name}`, record.kind)
      : null;
  const landed = state === "in_block" || state === "final";
  const heldUntil = record.heldUntil ?? null;
  return (
    <section
      className={`${TX_CARD} tw-flex tw-flex-col tw-gap-3`}
      aria-live="polite"
    >
      {state === null ? (
        <p role="status" className="tw-m-0 tw-text-sm tw-text-iron-400">
          {t(locale, "transactions.record.checking")}
        </p>
      ) : (
        <>
          <Steps locale={locale} state={state} />
          <SayLine
            locale={locale}
            className="!tw-mt-0"
            say={stateWords(state, {
              time: formatUtcDateTime(locale, record.expiresAt),
            })}
          />
          {failedWords !== null && (
            <SayLine locale={locale} say={failedWords} />
          )}
        </>
      )}
      {record.kind === "send" && heldUntil !== null && !isGone(state) && (
        <p
          className="tw-m-0 tw-text-sm tw-leading-6 tw-text-amber-100"
          data-held=""
        >
          {t(locale, "transactions.record.held", {
            date: formatUtcDateTime(locale, heldUntil),
            wallet: shortHex(record.from),
          })}
        </p>
      )}
      {record.kind === "claim" && !isGone(state) && (
        <p
          className="tw-m-0 tw-text-sm tw-leading-6 tw-text-iron-200"
          data-arrived=""
        >
          {t(
            locale,
            landed
              ? "transactions.record.arrived"
              : "transactions.record.arrives",
            { wallet: walletWords(locale, record.from, record.fromHandle) }
          )}
        </p>
      )}
      {record.kind === "send" && (
        <p className="tw-m-0 tw-text-xs tw-text-iron-400">
          {t(locale, "transactions.record.final")}
        </p>
      )}
    </section>
  );
}

/** What was signed: from, to, amount, fee and the id. */
function RecordFacts({
  locale,
  record,
}: {
  readonly locale: SupportedLocale;
  readonly record: TxRecord;
}) {
  return (
    <dl className={`${TX_CARD} tw-m-0`}>
      <TxFact label={t(locale, "transactions.record.from")}>
        {walletWords(locale, record.from, record.fromHandle)}
      </TxFact>
      {record.kind === "send" && record.to !== undefined && (
        <TxFact label={t(locale, "transactions.record.to")}>
          <span className={TX_MONO}>{record.to}</span>
          {record.toHandle ? ` (@${record.toHandle})` : ""}
        </TxFact>
      )}
      <TxFact label={t(locale, "transactions.record.amount")}>
        {t(locale, "transactions.amount", {
          amount: formatFake6529(locale, BigInt(record.amount)),
        })}
      </TxFact>
      {record.kind === "claim" && record.items !== undefined && (
        <TxFact label={t(locale, "transactions.record.items")}>
          {record.items}
        </TxFact>
      )}
      <TxFact label={t(locale, "transactions.record.fee")}>
        {record.sponsor
          ? t(locale, "transactions.record.sponsor", {
              sponsor: shortHex(record.sponsor),
            })
          : t(locale, "transactions.record.feeMost", {
              most: formatFake6529(locale, BigInt(record.feeMost), true),
            })}
      </TxFact>
      <TxFact label={t(locale, "transactions.record.id")}>
        <span className={TX_MONO}>{record.txId}</span>
      </TxFact>
    </dl>
  );
}

/** /transactions/{txId}: one plain record of a transaction this browser signed. */
export default function TxRecordScreen({ txId }: { readonly txId: string }) {
  const locale = useBrowserLocale();
  const { open } = useTxBase();
  const now = useMinuteClock();
  const records = useTxRecords();
  const id = txId.toLowerCase();
  // undefined until this browser's records are read; null for one it lacks.
  const record =
    records === null ? undefined : (records.find((r) => r.txId === id) ?? null);

  const read = useQuery({
    queryKey: txKey("tx", id),
    queryFn: ({ signal }) => chainGateway.readTx(id as Hex, signal),
    enabled:
      open &&
      record !== undefined &&
      record !== null &&
      record.replaced !== true,
    // Until it settles: final, failed, expired or replaced.
    refetchInterval: (query) =>
      record !== undefined &&
      record !== null &&
      query.state.data !== undefined &&
      isSettled(txStateOf(query.state.data, record.expiresAt, now))
        ? false
        : POLL_MS,
  });

  const title = recordTitle(locale, record);
  useSetTitle(title);

  const frame = (body: ReactNode) => (
    <TxFrame locale={locale} title={title}>
      {body}
    </TxFrame>
  );

  if (record === undefined) {
    return frame(null);
  }
  if (record === null) {
    return frame(
      <p className="tw-m-0 tw-text-sm tw-text-iron-300" data-record="unknown">
        {t(locale, "transactions.record.unknown")}{" "}
        <Link href="/transactions" className={TX_LINK}>
          {t(locale, "transactions.page.back")}
        </Link>
      </p>
    );
  }

  return frame(
    <div className="tw-flex tw-flex-col tw-gap-4" data-record={record.kind}>
      <RecordStatus
        locale={locale}
        record={record}
        state={recordState(record, read.data, now)}
        read={read.data}
      />
      <RecordFacts locale={locale} record={record} />
    </div>
  );
}
