"use client";

import { ChevronRightIcon } from "@heroicons/react/20/solid";
import Link from "next/link";
import type { ReactNode } from "react";
import type { Hex } from "viem";

import { formatFake6529 } from "@/components/chain-identity/chainAmount";
import { shortHex } from "@/components/chain-identity/chainIdentityUi";
import { useSetTitle } from "@/contexts/TitleContext";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import type { SupportedLocale } from "@/i18n/locales";
import { t, tRich } from "@/i18n/messages";
import "@/i18n/namespaces/transactions";
import type { OpSchema } from "@/lib/chain-transactions/opSchema";
import type { OpRecord } from "@/lib/chain-transactions/opRecords";
import { recordModel } from "@/lib/chain-transactions/recordModel";
import { offeredGroups, type TxRow } from "@/lib/chain-transactions/rows";
import type { TxRecord } from "@/lib/chain-transactions/status";
import { NETWORK_FEE_ASSET } from "@/lib/desktop/wallet-network/table";

import { Part } from "./TxRecordWhat";
import { TX_CARD, TX_LINK, TxFrame, TxSignIn, TxStatus } from "./txUi";
import { useOpRecords } from "./useOpRecords";
import { useHeld, useTxBase, useTxRecords } from "./useTxBase";

const ROW =
  "tw-flex tw-items-start tw-gap-3 tw-rounded-lg tw-px-3 tw-py-3 tw-no-underline";
/** A row with a tag: the tag under the line on a phone, beside it wider. */
const TAGGED_ROW =
  "tw-flex tw-flex-col tw-items-start tw-gap-2 tw-rounded-lg tw-px-3 tw-py-3 sm:tw-flex-row sm:tw-gap-3";
const TAG_SHAPE =
  "tw-shrink-0 tw-whitespace-nowrap tw-rounded-full tw-border tw-border-solid tw-px-2.5 tw-py-0.5 tw-text-xs";
const TAG = `${TAG_SHAPE} tw-border-white/10 tw-text-iron-300`;
const TAG_LINK = `${TAG_SHAPE} tw-border-primary-300/40 tw-text-primary-300 tw-no-underline hover:tw-border-primary-300 hover:tw-text-primary-200 focus-visible:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400`;
const VALIDATOR_PAGE = "/validator";

function RowBody({
  locale,
  row,
}: {
  readonly locale: SupportedLocale;
  readonly row: TxRow;
}) {
  return (
    <span className="tw-min-w-0 tw-flex-1">
      <span className="tw-block tw-text-[15px] tw-font-semibold tw-leading-6 tw-text-iron-50">
        {t(locale, row.name, row.values ?? {})}
      </span>
      <span className="tw-mt-0.5 tw-block tw-text-sm tw-leading-6 tw-text-iron-400">
        {t(locale, row.line)}
      </span>
    </span>
  );
}

function Row({
  locale,
  row,
}: {
  readonly locale: SupportedLocale;
  readonly row: TxRow;
}) {
  const { where } = row;
  if (where.kind === "screen" || where.kind === "link") {
    return (
      <Link
        href={where.href}
        data-row={row.id}
        data-op={row.op}
        className={`${ROW} hover:tw-bg-white/[0.04] focus-visible:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400`}
      >
        <RowBody locale={locale} row={row} />
        <ChevronRightIcon
          aria-hidden
          className="tw-mt-1 tw-size-5 tw-shrink-0 tw-text-iron-400"
        />
      </Link>
    );
  }
  const tag = t(locale, `transactions.where.${where.kind}`);
  return (
    <div
      data-row={row.id}
      data-op={row.op}
      data-other={row.values === undefined ? undefined : ""}
      className={TAGGED_ROW}
    >
      <RowBody locale={locale} row={row} />
      {where.kind === "validatorApp" ? (
        <Link href={VALIDATOR_PAGE} className={TAG_LINK}>
          {tag}
        </Link>
      ) : (
        <span className={TAG}>{tag}</span>
      )}
    </div>
  );
}

/**
 * A kept transaction of any other type: its label, and who asked to do
 * what. It sits inside the line's link, so it names identities without
 * links of their own.
 */
function OpLine({
  locale,
  record,
  schemas,
  currency,
  open,
}: {
  readonly locale: SupportedLocale;
  readonly record: OpRecord;
  readonly schemas: readonly OpSchema[];
  readonly currency: Hex | null;
  readonly open: boolean;
}) {
  const model = recordModel({
    source: {
      op: record.op,
      opType: record.opType,
      opVersion: record.opVersion,
      body: record.body,
      signer: record.from,
      principal: record.principal,
    },
    state: null,
    schemas,
    locale,
    currency,
  });
  return (
    <Part
      locale={locale}
      part={{
        words: "transactions.recent.op",
        values: {
          label: { words: model.label },
          sentence: {
            words: "transactions.records.sentence.asked",
            values: {
              who: model.who ?? {
                words: "transactions.records.sentence.someone",
              },
              what: { words: model.what.key, values: model.what.values },
            },
          },
        },
      }}
      open={open}
      links={false}
    />
  );
}

const recentWords = (locale: SupportedLocale, r: TxRecord): string =>
  r.kind === "send"
    ? t(locale, "transactions.recent.send", {
        amount: formatFake6529(locale, BigInt(r.amount)),
        to: shortHex(r.to ?? ""),
      })
    : t(locale, "transactions.recent.claim", {
        amount: formatFake6529(locale, BigInt(r.amount)),
      });

function Recent({
  locale,
  records,
  opRecords,
  schemas,
  currency,
  open,
}: {
  readonly locale: SupportedLocale;
  readonly records: readonly TxRecord[];
  readonly opRecords: readonly OpRecord[];
  readonly schemas: readonly OpSchema[];
  readonly currency: Hex | null;
  readonly open: boolean;
}) {
  const all: readonly (TxRecord | OpRecord)[] = [...records, ...opRecords]
    .sort((a, b) => b.signedAt - a.signedAt)
    .slice(0, 5);
  if (all.length === 0) {
    return null;
  }
  return (
    <section aria-labelledby="tx-recent" className={`${TX_CARD} tw-mb-6`}>
      <h2
        id="tx-recent"
        className="tw-m-0 tw-text-base tw-font-semibold tw-text-iron-100"
      >
        {t(locale, "transactions.recent.heading")}
      </h2>
      <ul className="tw-m-0 tw-mt-2 tw-list-none tw-p-0">
        {all.map((r) => (
          <li key={r.txId} className="tw-py-1 tw-text-sm">
            <Link href={`/transactions/${r.txId}`} className={TX_LINK}>
              {r.kind === "op" ? (
                <OpLine
                  locale={locale}
                  record={r}
                  schemas={schemas}
                  currency={currency}
                  open={open}
                />
              ) : (
                recentWords(locale, r)
              )}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** /transactions: every operation the chain runs, one line each. */
export default function TransactionsPage() {
  const locale = useBrowserLocale();
  useSetTitle(t(locale, "transactions.page.title"));
  const { ready, open, wallet, connected, ops } = useTxBase();
  const held = useHeld(wallet, open);
  const records = useTxRecords();
  const opRecords = useOpRecords();

  const frame = (body: ReactNode) => (
    <TxFrame
      locale={locale}
      back={false}
      title={t(locale, "transactions.page.title")}
      lede={t(locale, "transactions.page.lede")}
    >
      {body}
    </TxFrame>
  );

  if (!ready) {
    return frame(<TxStatus locale={locale} kind="loading" />);
  }
  if (!open) {
    return frame(<TxStatus locale={locale} kind="closed" />);
  }
  if (ops.isError || (ops.isSuccess && ops.data === null)) {
    return frame(
      <TxStatus
        locale={locale}
        kind="error"
        onRetry={() => void ops.refetch()}
      />
    );
  }
  if (!ops.isSuccess || ops.data === null) {
    return frame(<TxStatus locale={locale} kind="loading" />);
  }

  const showFaucet =
    wallet !== null &&
    (connected === null || connected === wallet) &&
    ops.data.currencyAsset === NETWORK_FEE_ASSET;
  const facts = held.data;
  const heldKnown = typeof facts === "object" && facts !== null;
  const groups = offeredGroups(
    ops.data.names,
    heldKnown ? facts.holdsNow : null
  );
  const waiting = heldKnown && facts.holdsNow ? facts.waitingForYou.length : 0;

  return frame(
    <>
      {wallet === null && (
        <div className="tw-mb-6">
          <TxSignIn locale={locale} />
        </div>
      )}
      {waiting > 0 && wallet !== null && (
        <div
          data-waiting=""
          className={`${TX_CARD} tw-mb-6 tw-flex tw-flex-wrap tw-items-center tw-gap-3 tw-border-amber-300/30`}
        >
          <p className="tw-m-0 tw-flex-1 tw-text-sm tw-leading-6 tw-text-iron-100">
            {waiting === 1
              ? t(locale, "transactions.waiting.one", {
                  wallet: shortHex(wallet),
                })
              : t(locale, "transactions.waiting.many", {
                  count: waiting,
                  wallet: shortHex(wallet),
                })}
          </p>
          <Link
            href="/transactions/claim"
            className="tw-rounded-lg tw-bg-primary-500 tw-px-4 tw-py-2 tw-text-sm tw-font-semibold tw-text-white tw-no-underline hover:tw-bg-primary-600 focus-visible:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-300"
          >
            {t(locale, "transactions.waiting.action")}
          </Link>
        </div>
      )}
      {showFaucet && (
        <p className="tw-mb-6 tw-mt-0 tw-text-sm tw-leading-6 tw-text-iron-300">
          {tRich(locale, "transactions.page.faucetHelp", {
            link: (
              <Link
                key="link"
                href="/network/identity#chain-identity-fees"
                prefetch={false}
                className={TX_LINK}
              >
                {t(locale, "transactions.page.faucet")}
              </Link>
            ),
            askAction: t(locale, "transactions.rows.money.ask.name"),
          })}
        </p>
      )}
      <Recent
        locale={locale}
        records={records ?? []}
        opRecords={opRecords ?? []}
        schemas={ops.data.schemas}
        currency={ops.data.currencyAsset}
        open={open}
      />
      <p className="tw-mb-6 tw-mt-0 tw-text-sm tw-leading-6 tw-text-iron-300">
        {tRich(locale, "transactions.page.validatorApp", {
          link: (
            <Link key="link" href={VALIDATOR_PAGE} className={TX_LINK}>
              {t(locale, "transactions.page.validatorAppLink")}
            </Link>
          ),
        })}
      </p>
      <div className="tw-flex tw-flex-col tw-gap-6">
        {groups.map((g) => (
          <section
            key={g.id}
            aria-labelledby={`tx-group-${g.id}`}
            data-group={g.id}
            className={TX_CARD}
          >
            <h2
              id={`tx-group-${g.id}`}
              className="tw-m-0 tw-px-3 tw-text-lg tw-font-semibold tw-text-iron-100"
            >
              {t(locale, g.label)}
            </h2>
            <ul className="tw-m-0 tw-mt-2 tw-list-none tw-p-0">
              {g.rows.map((row) => (
                <li key={row.id}>
                  <Row locale={locale} row={row} />
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </>
  );
}
