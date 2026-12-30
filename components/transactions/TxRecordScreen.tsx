"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import type { Hex } from "viem";

import { formatFake6529 } from "@/components/chain-identity/chainAmount";
import { shortHex } from "@/components/chain-identity/chainIdentityUi";
import { useSetTitle } from "@/contexts/TitleContext";
import { useMinuteClock } from "@/hooks/device-signing/useMinuteClock";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatUtcDateTime } from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";
import { t, type MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/transactions";
import { chainGateway, type ChainTxRead } from "@/lib/chain-identity/gateway";
import type { Say } from "@/lib/chain-transactions/send";
import type { OpRecord } from "@/lib/chain-transactions/opRecords";
import {
  mergeSources,
  rowLacksBody,
  readSource,
  recordModel,
  type RecordModel,
  type RecordSource,
} from "@/lib/chain-transactions/recordModel";
import {
  chainTxFacts,
  failedIsFinal,
  isSettled,
  refusalWords,
  stateWords,
  txStateOf,
  type ChainTxFacts,
  type TxRecord,
  type TxState,
} from "@/lib/chain-transactions/status";

import { type BodyLate, RecordDetails, RecordSentence } from "./TxRecordWhat";
import { SayLine, TX_CARD, TX_MONO, TxFact, TxFrame, TxStatus } from "./txUi";
import { useOpRecords } from "./useOpRecords";
import { txKey, useTxBase, useTxRecords } from "./useTxBase";

const POLL_MS = 5_000;
/** Reads of a settled transaction while the node's row lacks its body. */
const BODY_READS = 6;
// After a minute, follow previously seen IDs at a slower cadence.
const MISSING_READS = 13;
const RECOVERY_MS = 15_000;
type RecordRead = ChainTxRead & {
  readonly misses?: number;
  readonly seen?: boolean;
};

function matchesRecord(data: ChainTxRead, id: string): boolean {
  const tx = data.tx;
  if (tx === null || !("txId" in tx)) return true;
  return typeof tx.txId === "string" && tx.txId.toLowerCase() === id;
}

function withMissCount(
  data: ChainTxRead,
  previous: RecordRead | undefined,
  id: string
): RecordRead {
  if (!matchesRecord(data, id)) {
    throw new Error("The node returned another transaction.");
  }
  if (data.tx !== null) return data;
  return {
    ...data,
    seen: (previous?.tx ?? null) !== null || previous?.seen === true,
    misses: Math.min((previous?.misses ?? 0) + 1, MISSING_READS),
  };
}

// React Query retains the last success on a failed refresh. Preserve a
// confirmed outcome, but never pass an old provisional block to the view.
function visibleRead(
  data: ChainTxRead | undefined,
  failed: boolean,
  id: string
): ChainTxRead | undefined {
  if (data !== undefined && !matchesRecord(data, id)) return undefined;
  if (!failed || data === undefined) return data;
  const state = txStateOf(data, Number.POSITIVE_INFINITY, 0);
  return isSettled(state, data) ? data : undefined;
}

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

const KIND_WORDS: Readonly<Record<"send" | "claim" | "other", MessageKey>> = {
  send: "transactions.record.kindSend",
  claim: "transactions.record.kindClaim",
  other: "transactions.record.kindOther",
};

/** Where it stands: a state, or a txId the chain doesn't have. */
type View = TxState | "notFound";

/** What this browser kept of a transaction that the state reads. */
type Kept = Pick<TxRecord, "expiresAt" | "replaced">;

/** The states whose words differ for a transaction that moves no money. */
const OP_STATE_KEYS: Partial<Readonly<Record<TxState, MessageKey>>> = {
  dropped: "transactions.records.state.dropped",
  expired: "transactions.records.state.expired",
  failed: "transactions.records.state.failed",
};

/**
 * The view from the chain's read; null until it answers. Without this
 * browser's record there is no hour's end, so a transaction the chain
 * doesn't have is only "not found".
 */
function viewOf(
  record: Kept | null,
  read: ChainTxRead | undefined,
  now: number
): View | null {
  if (record?.replaced === true) {
    return "replaced";
  }
  if (read === undefined) {
    return null;
  }
  if (record === null) {
    return read.tx === null
      ? "notFound"
      : txStateOf(read, Number.POSITIVE_INFINITY, now);
  }
  return txStateOf(read, record.expiresAt, now);
}

const settledView = (
  view: View | null,
  read: ChainTxRead | undefined
): boolean =>
  view === "notFound" || (view !== null && isSettled(view, read ?? null));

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

/** The handle of the identity the chain says holds a wallet; null for none. */
function useHandleOf(
  wallet: Hex | null | undefined,
  open = true
): string | null {
  const named = useQuery({
    queryKey: txKey("by-wallet", wallet ?? null),
    queryFn: ({ signal }) =>
      chainGateway.getIdentityByWallet(wallet as Hex, signal),
    enabled: open && typeof wallet === "string",
    staleTime: 60_000,
  });
  return named.data?.handle ?? null;
}

/** "0x12…ab, a wallet of @h" where the chain names the wallet's identity. */
function useWalletWords(locale: SupportedLocale, wallet: Hex): string {
  const handle = useHandleOf(wallet);
  const short = shortHex(wallet);
  return handle === null
    ? short
    : t(locale, "transactions.record.walletOf", { wallet: short, handle });
}

function recordTitle(
  locale: SupportedLocale,
  record: TxRecord | null | undefined,
  kind: ChainTxFacts["kind"],
  toHandle: string | null
): string {
  if (record?.kind === "send") {
    return t(locale, "transactions.record.titleSend", {
      amount: formatFake6529(locale, BigInt(record.amount)),
      to: toHandle === null ? shortHex(record.to ?? "") : `@${toHandle}`,
    });
  }
  if (record?.kind === "claim") {
    return t(locale, "transactions.record.titleClaim", {
      amount: formatFake6529(locale, BigInt(record.amount)),
    });
  }
  return kind === null
    ? t(locale, "transactions.page.title")
    : t(locale, KIND_WORDS[kind]);
}

/** The state from the chain: steps and one sentence, or why there is none. */
function ChainState({
  locale,
  view,
  record,
  read,
  failed,
  model,
  expiresAt,
}: {
  readonly locale: SupportedLocale;
  readonly view: View | null;
  readonly record: TxRecord | null;
  readonly read: ChainTxRead | undefined;
  readonly failed: boolean;
  /** The record of a transaction that moves no money, or of any type the read names. */
  readonly model: RecordModel | null;
  readonly expiresAt: number | null;
}) {
  if (view === null) {
    return (
      <p role="status" className="tw-m-0 tw-text-sm tw-text-iron-400">
        {t(
          locale,
          failed
            ? "transactions.record.unanswered"
            : "transactions.record.checking"
        )}
      </p>
    );
  }
  if (view === "notFound") {
    return (
      <SayLine
        locale={locale}
        className="!tw-mt-0"
        say={{ tone: "dim", key: "transactions.record.notFound" }}
      />
    );
  }
  const result = read?.tx?.result;
  let failedWords: Say | null = null;
  if (model !== null) {
    failedWords =
      model.refusal === null ? null : { tone: "bad", key: model.refusal };
  } else if (view === "failed" && result !== undefined) {
    failedWords = refusalWords(
      `${codeOf(result.code)} ${result.name}`,
      record?.kind ?? "send"
    );
  }
  const state = stateWords(view, {
    time: expiresAt === null ? "" : formatUtcDateTime(locale, expiresAt),
  });
  const opKey = model === null ? undefined : OP_STATE_KEYS[view];
  const refusalText = model?.refusalText ?? null;
  return (
    <>
      <Steps locale={locale} state={view} />
      <SayLine
        locale={locale}
        className="!tw-mt-0"
        say={opKey === undefined ? state : { ...state, key: opKey }}
      />
      {view === "failed" && !failedIsFinal(read ?? null) && (
        <p className="tw-m-0 tw-text-xs tw-text-iron-400" data-final="soon">
          {t(locale, "transactions.state.failedFinalSoon")}
        </p>
      )}
      {failedWords !== null && <SayLine locale={locale} say={failedWords} />}
      {refusalText !== null && (
        <p
          role="alert"
          data-tone="bad"
          className="tw-mb-0 tw-mt-1.5 tw-break-words tw-text-sm tw-leading-6 tw-text-rose-300"
        >
          {refusalText}
        </p>
      )}
    </>
  );
}

/** What the chain says, the same in any browser. */
function ChainPart({
  locale,
  txId,
  view,
  record,
  read,
  failed,
  model,
  expiresAt,
}: {
  readonly locale: SupportedLocale;
  readonly txId: string;
  readonly view: View | null;
  readonly record: TxRecord | null;
  readonly read: ChainTxRead | undefined;
  readonly failed: boolean;
  readonly model: RecordModel | null;
  readonly expiresAt: number | null;
}) {
  const chain = chainTxFacts(read);
  // The read names the kind once a block holds it; until then, the kind
  // this browser signed.
  const kind = chain.kind ?? record?.kind ?? null;
  return (
    <section
      className={`${TX_CARD} tw-flex tw-flex-col tw-gap-3`}
      aria-live="polite"
      data-chain=""
    >
      <ChainState
        locale={locale}
        view={view}
        record={record}
        read={read}
        failed={failed}
        model={model}
        expiresAt={expiresAt}
      />
      {kind === "send" && (view === "waiting" || view === "in_block") && (
        <p className="tw-m-0 tw-text-xs tw-text-iron-400">
          {t(locale, "transactions.record.final")}
        </p>
      )}
      <dl className="tw-m-0">
        {chain.kind !== null && (
          <TxFact label={t(locale, "transactions.record.kind")}>
            {t(locale, model === null ? KIND_WORDS[chain.kind] : model.label)}
          </TxFact>
        )}
        {chain.height !== null && (
          <TxFact label={t(locale, "transactions.record.block")}>
            {chain.height.toLocaleString(locale)}
          </TxFact>
        )}
        {chain.feePaid !== null && (
          <TxFact label={t(locale, "transactions.record.feePaid")}>
            {chain.feePaid === 0n
              ? t(locale, "transactions.records.words.none")
              : t(locale, "transactions.amount", {
                  amount: formatFake6529(locale, chain.feePaid, true),
                })}
          </TxFact>
        )}
        <TxFact label={t(locale, "transactions.record.id")}>
          <span className={TX_MONO}>{txId}</span>
        </TxFact>
      </dl>
    </section>
  );
}

const isGone = (view: View | null): boolean =>
  view === "failed" || view === "expired" || view === "replaced";

/** Where the money goes: held for the recipient, or arrived in the claimer. */
function SignedLine({
  locale,
  record,
  view,
  fromWords,
}: {
  readonly locale: SupportedLocale;
  readonly record: TxRecord;
  readonly view: View | null;
  readonly fromWords: string;
}) {
  const heldUntil = record.heldUntil ?? null;
  if (isGone(view)) {
    return null;
  }
  if (record.kind === "send") {
    return heldUntil === null ? null : (
      <p
        className="tw-m-0 tw-text-sm tw-leading-6 tw-text-amber-100"
        data-held=""
      >
        {t(locale, "transactions.record.held", {
          date: formatUtcDateTime(locale, heldUntil),
          wallet: shortHex(record.from),
        })}
      </p>
    );
  }
  const landed = view === "in_block" || view === "final";
  return (
    <p
      className="tw-m-0 tw-text-sm tw-leading-6 tw-text-iron-200"
      data-arrived=""
    >
      {t(
        locale,
        landed ? "transactions.record.arrived" : "transactions.record.arrives",
        { wallet: fromWords }
      )}
    </p>
  );
}

/**
 * What the wallet signed, as this browser kept it. When the 6529 Network
 * serves a transaction's amount and recipient, its read replaces this
 * part, and the chain's values win wherever the two differ.
 */
function SignedPart({
  locale,
  record,
  view,
}: {
  readonly locale: SupportedLocale;
  readonly record: TxRecord;
  readonly view: View | null;
}) {
  const fromWords = useWalletWords(locale, record.from);
  const toHandle = useHandleOf(record.to);
  return (
    <section
      className={`${TX_CARD} tw-flex tw-flex-col tw-gap-3`}
      aria-labelledby="tx-signed"
      data-signed=""
    >
      <h2
        id="tx-signed"
        className="tw-m-0 tw-text-base tw-font-semibold tw-text-iron-100"
      >
        {t(locale, "transactions.record.signedHead")}
      </h2>
      <SignedLine
        locale={locale}
        record={record}
        view={view}
        fromWords={fromWords}
      />
      <dl className="tw-m-0">
        <TxFact label={t(locale, "transactions.record.from")}>
          {fromWords}
        </TxFact>
        {record.kind === "send" && record.to !== undefined && (
          <TxFact label={t(locale, "transactions.record.to")}>
            <span className={TX_MONO}>{record.to}</span>
            {toHandle === null ? "" : ` (@${toHandle})`}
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
      </dl>
    </section>
  );
}

/** The read's result, with the node's own words where its row gives them. */
function resultOf(
  read: ChainTxRead | undefined
): { code?: unknown; name?: unknown; words?: unknown } | null {
  const tx: unknown = read?.tx ?? null;
  if (typeof tx !== "object" || tx === null) {
    return null;
  }
  const { result, row } = tx as { result?: unknown; row?: unknown };
  const own =
    typeof result === "object" && result !== null
      ? (result as { code?: unknown; name?: unknown })
      : {};
  const rowResult =
    typeof row === "object" && row !== null
      ? (row as { result?: { words?: unknown } | null }).result
      : null;
  return { ...own, words: rowResult?.words };
}

/**
 * Whether what was signed is late: the node gave the row without it, and
 * nothing this browser kept fills it in. Read again a few times, then say
 * it didn't arrive.
 */
function bodyLate(
  read: ChainTxRead | undefined,
  source: RecordSource | null,
  reads: number
): BodyLate {
  if (!rowLacksBody(read?.tx ?? null) || (source?.body ?? null) !== null) {
    return null;
  }
  return reads < BODY_READS ? "reading" : "missing";
}

/** Where a run of reads without the row's body began, for one transaction. */
interface LateFrom {
  readonly id: string;
  readonly from: number;
}

/**
 * How many reads in a row have brought the transaction's row without what
 * was signed, the first of them counting 1; 0 while the row has it or
 * hasn't come. Counted from that first read, not from when the page
 * opened, so a transaction that waited for its block still gets its
 * re-reads. `count` is the query's reads so far; `since` is where the run
 * began as the last render saw it, and a run of another transaction's, or
 * none, makes this read the first.
 */
function readsWithoutBody(
  id: string,
  tx: unknown,
  count: number,
  since: LateFrom | null
): number {
  if (!rowLacksBody(tx)) {
    return 0;
  }
  return count - (since?.id === id ? since.from : count) + 1;
}

/**
 * Where the run of reads without the row's body began, after the read the
 * screen shows: null while the row has its body or no read has come; the
 * last render's start while the run goes on for the same transaction; else
 * this read, as the first of a new run. `count` is the query's reads so far.
 */
function runStart(
  id: string,
  read: {
    readonly dataUpdatedAt: number;
    readonly data: ChainTxRead | undefined;
  },
  count: number,
  last: LateFrom | null
): LateFrom | null {
  if (read.dataUpdatedAt === 0 || !rowLacksBody(read.data?.tx ?? null)) {
    return null;
  }
  return last?.id === id ? last : { id, from: count };
}

/**
 * What this browser kept of transaction `id`: its record of a transfer or
 * claim, its record of any other type, and the one the state reads
 * (`kept`). Each is undefined until the browser's records are read, and
 * null where it has none.
 */
function useKept(id: string): {
  readonly record: TxRecord | null | undefined;
  readonly opRecord: OpRecord | null | undefined;
  readonly kept: Kept | null | undefined;
} {
  const records = useTxRecords();
  const opRecords = useOpRecords();
  const record =
    records === null ? undefined : (records.find((r) => r.txId === id) ?? null);
  const opRecord =
    opRecords === null
      ? undefined
      : (opRecords.find((r) => r.txId === id) ?? null);
  const kept =
    record === undefined || opRecord === undefined
      ? undefined
      : (record ?? opRecord);
  return { record, opRecord, kept };
}

/** What this browser kept of a transaction it signed on another screen. */
const keptSource = (r: OpRecord): RecordSource => ({
  op: r.op,
  opType: r.opType,
  opVersion: r.opVersion,
  body: r.body,
  signer: r.from,
  principal: r.principal,
  variantCase: null,
});

/**
 * /transactions/{txId}: one plain record. Its state, block and fee come
 * from the chain (GET /v1/tx/{id}), the same in any browser. A transfer
 * or claim this browser signed shows what was signed after that. Any
 * other type says what it did in one sentence, from the chain's read of
 * the transaction where the node gives what was signed, else from what
 * this browser kept, and lists each value it was signed with.
 */
export default function TxRecordScreen({ txId }: { readonly txId: string }) {
  const locale = useBrowserLocale();
  const { open, ops } = useTxBase();
  const now = useMinuteClock();
  const id = txId.toLowerCase();
  const { record, opRecord, kept } = useKept(id);

  const client = useQueryClient();
  const [lateFrom, setLateFrom] = useState<LateFrom | null>(null);
  const read = useQuery({
    queryKey: txKey("tx", id),
    retry: false,
    refetchOnMount: "always",
    queryFn: async ({ signal }) =>
      withMissCount(
        await chainGateway.readTx(id as Hex, signal),
        client.getQueryData<RecordRead>(txKey("tx", id)),
        id
      ),
    enabled: open && kept !== undefined && kept?.replaced !== true,
    refetchInterval: (query) => {
      const { data, status } = query.state;
      if (kept === null && data?.tx === null) {
        if ((data.misses ?? 0) < MISSING_READS) return POLL_MS;
        return data.seen === true || status === "error" ? RECOVERY_MS : false;
      }
      const settled =
        kept !== undefined &&
        settledView(viewOf(kept, query.state.data, now), query.state.data);
      const late = readsWithoutBody(
        id,
        query.state.data?.tx ?? null,
        query.state.dataUpdateCount,
        lateFrom
      );
      const rereading = late > 0 && late < BODY_READS;
      return settled && !rereading ? false : POLL_MS;
    },
  });
  const current = visibleRead(
    read.data,
    read.isError || !read.isFetchedAfterMount,
    id
  );
  const view = kept === undefined ? null : viewOf(kept, current, now);
  // Each read counts, even one that brings the same row back: reading
  // dataUpdatedAt renders the screen again after each, so it can say the
  // details didn't arrive once the last re-read is in.
  const count = client.getQueryState(txKey("tx", id))?.dataUpdateCount ?? 0;
  const since = runStart(id, read, count, lateFrom);
  // The run's start changes only when a run begins, ends or turns to
  // another transaction; the render that change causes keeps it.
  if (since !== lateFrom) {
    setLateFrom(since);
  }
  const reads = readsWithoutBody(id, current?.tx ?? null, count, since);
  const facts = chainTxFacts(current);
  const fromChain = readSource(current?.tx ?? null);
  const fromBrowser =
    opRecord === undefined || opRecord === null ? null : keptSource(opRecord);
  const source = mergeSources(fromChain, fromBrowser);
  // The values shown are this browser's copy where the chain gave none.
  const keptBody =
    fromBrowser?.body !== undefined &&
    fromBrowser.body !== null &&
    (fromChain?.body ?? null) === null;
  // A transfer or claim keeps its own record; any other type, or one the
  // chain's read says what it was signed with, has the shared one.
  const shared =
    record === null &&
    (opRecord !== null ||
      facts.kind === "other" ||
      (source !== null && source.body !== null));
  const model = shared
    ? recordModel({
        source: source ?? {
          op: null,
          opType: null,
          opVersion: null,
          body: null,
          signer: null,
          principal: null,
        },
        state: view,
        result: resultOf(current),
        schemas: ops.data?.schemas ?? [],
        locale,
        currency: ops.data?.currencyAsset ?? null,
      })
    : null;
  const toHandle = useHandleOf(record?.to, open);
  const title =
    model === null
      ? recordTitle(locale, record, facts.kind, toHandle)
      : t(locale, model.label);
  useSetTitle(title);

  const frame = (body: ReactNode) => (
    <TxFrame locale={locale} title={title}>
      {body}
    </TxFrame>
  );

  if (record === undefined || opRecord === undefined || kept === undefined) {
    return frame(null);
  }
  if (!open) {
    return frame(<TxStatus locale={locale} kind="closed" />);
  }
  const chainPart = (
    <ChainPart
      locale={locale}
      txId={id}
      view={view}
      record={record ?? null}
      read={current}
      failed={read.isError}
      model={model}
      expiresAt={kept?.expiresAt ?? null}
    />
  );
  if (model !== null) {
    return frame(
      <div
        className="tw-flex tw-flex-col tw-gap-4"
        data-record={model.op ?? "chain"}
      >
        <RecordSentence locale={locale} model={model} open={open} />
        {chainPart}
        <RecordDetails
          locale={locale}
          model={model}
          source={source}
          feeMost={opRecord === null ? null : BigInt(opRecord.feeMost)}
          open={open}
          late={bodyLate(current, source, reads)}
          onRetry={() => void read.refetch()}
          kept={keptBody}
        />
      </div>
    );
  }
  return frame(
    <div
      className="tw-flex tw-flex-col tw-gap-4"
      data-record={record?.kind ?? "chain"}
    >
      {chainPart}
      {record === null ? (
        <p
          className="tw-m-0 tw-text-sm tw-text-iron-400"
          data-signed="elsewhere"
        >
          {t(locale, "transactions.record.elsewhere")}
        </p>
      ) : (
        <SignedPart locale={locale} record={record} view={view} />
      )}
    </div>
  );
}
