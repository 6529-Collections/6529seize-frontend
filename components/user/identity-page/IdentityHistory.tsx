"use client";

import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useEffect, useRef } from "react";
import type { Hex } from "viem";
import { useAuth } from "@/components/auth/Auth";
import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import { RecordSentence } from "@/components/transactions/TxRecordWhat";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { isOwnIdentity } from "@/helpers/ProfileHelpers";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useHasHydrated } from "@/hooks/useHasHydrated";
import { formatInteger, formatUtcDate, formatUtcDateTime } from "@/i18n/format";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/identity-page";
import { getChainGatewayUrl } from "@/lib/chain-identity/config";
import { ChainGatewayError } from "@/lib/chain-identity/gateway";
import { expectedNetworkId } from "@/lib/chain-identity/operation";
import { recordModel } from "@/lib/chain-transactions/recordModel";
import { readBlockTime } from "@/lib/identity-page/chainReads";
import {
  historyId,
  historyView,
  readHistory,
  type HistoryRow,
  type HistoryCursor,
} from "@/lib/identity-page/history";
import { isTransactionsPageOn } from "@/lib/identity-page/switches";
import { ChainReadState, IdentitySection } from "./identityPageUi";

const KEY = [QueryKey.CHAIN_IDENTITY, "identity-page", "history"] as const;
const TEXT = "tw-m-0 tw-py-4 tw-text-sm tw-leading-6 tw-text-iron-300";
const UNAVAILABLE_TEXT =
  "tw-m-0 tw-py-4 tw-text-meta/5 tw-font-normal tw-italic tw-text-iron-500";
const HISTORY_CARD =
  "tw-min-w-0 tw-break-words tw-rounded-xl tw-bg-iron-950 tw-px-4 tw-py-1 sm:tw-px-5";

function MissingRatings({
  height,
  own,
}: {
  readonly height: number;
  readonly own: boolean;
}) {
  const locale = useBrowserLocale();
  const { data: time } = useQuery({
    queryKey: [...KEY, "block", expectedNetworkId(), height],
    queryFn: ({ signal }) => readBlockTime(height, signal),
    staleTime: Infinity,
    retry: false,
  });
  const dayKey = own
    ? "identityPage.history.ownDate"
    : "identityPage.history.otherDate";
  const blockKey = own
    ? "identityPage.history.ownBlock"
    : "identityPage.history.otherBlock";
  const knownDay =
    typeof time === "number" && time > 0 && time <= 8640000000000000;
  return (
    <p className="tw-m-0">
      {knownDay
        ? t(locale, dayKey, { date: formatUtcDate(locale, time) })
        : t(locale, blockKey, { block: formatInteger(locale, height) })}
    </p>
  );
}

function HistoryEntry({
  row,
  summaryOnly,
}: {
  readonly row: HistoryRow;
  readonly summaryOnly: boolean;
}) {
  const locale = useBrowserLocale();
  const model = recordModel({
    source: row.source,
    state: row.state === "refused" ? "failed" : row.state,
    locale,
    schemas: [],
    currency: row.currency,
  });
  const date = formatUtcDateTime(locale, row.time);
  const label = t(locale, model.label);
  return (
    <li
      id={`history-${row.id}`}
      tabIndex={-1}
      className="tw-scroll-mt-24 tw-space-y-1 tw-border-0 tw-py-4 focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400"
    >
      <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-x-3 tw-gap-y-1 tw-text-sm">
        <span className="tw-font-semibold tw-text-iron-100">{label}</span>
        {row.direction &&
        (row.state === "final" || row.state === "in_block") ? (
          <span className="tw-rounded-md tw-bg-white/[0.06] tw-px-2 tw-py-0.5 tw-text-xs tw-font-medium tw-text-iron-400">
            {t(locale, `identityPage.history.${row.direction}`)}
          </span>
        ) : null}
        {isTransactionsPageOn() ? (
          <Link
            prefetch={false}
            href={`/transactions/${row.id}`}
            aria-label={t(locale, "identityPage.history.recordLabel", {
              label,
              date,
              id: row.id.slice(0, 10),
            })}
            className="tw-relative tw-ml-auto tw-inline-flex tw-min-h-6 tw-items-center tw-rounded tw-font-medium tw-text-primary-300 tw-underline tw-decoration-primary-300/40 tw-underline-offset-4 after:tw-absolute after:-tw-inset-2 after:tw-content-[''] focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400"
          >
            {t(locale, "identityPage.history.record")}
          </Link>
        ) : null}
      </div>
      {!summaryOnly && row.state !== "unknown" && row.source.body !== null ? (
        <RecordSentence model={model} locale={locale} open compact />
      ) : null}
      <div className="tw-overflow-hidden">
        <div className="-tw-ms-[15px] tw-flex tw-flex-wrap tw-text-meta tw-leading-5 tw-text-iron-400">
          <span className="tw-inline-flex tw-whitespace-nowrap">
            <span
              aria-hidden="true"
              className="tw-w-[15px] tw-shrink-0 tw-text-center"
            >
              ·
            </span>
            <time dateTime={new Date(row.time).toISOString()}>{date}</time>
          </span>
          <span className="tw-inline-flex tw-min-w-0 tw-max-w-full">
            <span
              aria-hidden="true"
              className="tw-w-[15px] tw-shrink-0 tw-text-center"
            >
              ·
            </span>
            <span
              className={
                row.state === "failed" || row.state === "refused"
                  ? "tw-text-red-300"
                  : undefined
              }
            >
              {t(locale, `identityPage.history.${row.state}`)}
            </span>
          </span>
        </div>
      </div>
    </li>
  );
}

export function HistoryList({
  principal,
  own,
  snapshot,
}: {
  readonly principal: Hex;
  readonly own: boolean;
  readonly snapshot?: Pick<HistoryCursor, "network" | "height" | "root">;
}) {
  const locale = useBrowserLocale();
  const query = useInfiniteQuery({
    queryKey: [
      ...KEY,
      getChainGatewayUrl(),
      expectedNetworkId(),
      principal,
      ...(snapshot ? [snapshot] : []),
    ],
    queryFn: async ({ pageParam, signal }) => {
      try {
        return await readHistory(principal, pageParam, signal, snapshot);
      } catch (error) {
        // A first-page disappearance must replace cached rows as well as
        // the visible list. A missing cursor cannot invalidate earlier pages.
        if (
          !pageParam &&
          error instanceof ChainGatewayError &&
          error.status === 404 &&
          (error.code === "not_found" || error.code === "no_identity")
        )
          return {
            missing: true,
            rows: [],
            next: null,
            from: null,
            partial: true,
          };
        throw error;
      }
    },
    initialPageParam: null as HistoryCursor | null,
    getNextPageParam: (_, pages) => historyView(pages).next,
    staleTime: 0,
    refetchOnWindowFocus: true,
    retry: false,
  });
  const focusAfterRetry = useRef(false);
  const retryRead = () => {
    const active = document.activeElement;
    focusAfterRetry.current =
      active instanceof HTMLButtonElement && active.matches(":focus-visible");
    void query.refetch();
  };
  useEffect(() => {
    if (!focusAfterRetry.current || query.isFetching) return;
    focusAfterRetry.current = false;
    if (query.isSuccess && document.activeElement === document.body) {
      document.getElementById("identity-history-scope")?.focus();
    }
  }, [query.isFetching, query.isSuccess]);
  if (query.data?.pages[0]?.missing) {
    return (
      <div className={HISTORY_CARD}>
        <p className={UNAVAILABLE_TEXT}>
          {t(locale, "identityPage.history.unavailable")}
        </p>
      </div>
    );
  }
  if (!query.data || (snapshot && query.isRefetchError)) {
    return (
      <div className={HISTORY_CARD}>
        <div className="tw-py-4">
          <ChainReadState
            state={query.isError ? "error" : "reading"}
            onRetry={retryRead}
          />
        </div>
      </div>
    );
  }
  const { rows, partial, from, next } = historyView(query.data.pages);
  const empty =
    rows.length === 0 && !partial && !from && !next && !query.isError;
  const showCard =
    empty || rows.length > 0 || query.hasNextPage || query.isError;
  return (
    <>
      <div className="!tw-mt-1 tw-max-w-[80ch] tw-text-pretty tw-text-sm tw-leading-6 tw-text-iron-400">
        <p
          id="identity-history-scope"
          tabIndex={-1}
          className="tw-m-0 tw-scroll-mt-24 tw-rounded focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400"
        >
          {t(locale, "identityPage.history.scope")}
        </p>
        {partial ? (
          <p className="tw-m-0">{t(locale, "identityPage.history.partial")}</p>
        ) : null}
        {from ? <MissingRatings height={from} own={own} /> : null}
      </div>
      <div className={showCard ? HISTORY_CARD : undefined}>
        {empty ? (
          <p className={TEXT}>{t(locale, "identityPage.history.empty")}</p>
        ) : null}
        {rows.length ? (
          <ol
            role="list"
            className="tw-m-0 tw-list-none tw-divide-x-0 tw-divide-y tw-divide-solid tw-divide-white/[0.06] tw-p-0"
          >
            {rows.map((row) => (
              <HistoryEntry key={row.id} row={row} summaryOnly={!!snapshot} />
            ))}
          </ol>
        ) : null}
        <HistoryControls
          rows={rows}
          pages={query.data.pages.length}
          pending={query.isFetchingNextPage}
          more={query.hasNextPage}
          error={query.isError}
          nextError={query.isFetchNextPageError}
          next={() => void query.fetchNextPage()}
          refresh={retryRead}
        />
      </div>
    </>
  );
}

function HistoryControls({
  rows,
  pages,
  pending,
  more,
  error,
  nextError,
  next,
  refresh,
}: {
  readonly rows: readonly HistoryRow[];
  readonly pages: number;
  readonly pending: boolean;
  readonly more: boolean;
  readonly error: boolean;
  readonly nextError: boolean;
  readonly next: () => void;
  readonly refresh: () => void;
}) {
  const locale = useBrowserLocale();
  const request = useRef<{
    button: HTMLButtonElement;
    index: number;
    pages: number;
  } | null>(null);
  useEffect(() => {
    const previous = request.current;
    if (!previous || pending) return;
    if (error) {
      request.current = null;
      return;
    }
    if (pages <= previous.pages) return;
    request.current = null;
    const active = document.activeElement;
    if (active !== previous.button && active !== document.body) return;
    const first = rows[previous.index] ?? rows.at(-1);
    const id = first ? `history-${first.id}` : "history-status";
    document.getElementById(id)?.focus();
  }, [error, pages, pending, rows]);
  const normal = pending
    ? "identityPage.history.loadingMore"
    : "identityPage.history.more";
  const message = nextError
    ? "identityPage.history.loadError"
    : "identityPage.common.readError";
  return (
    <>
      <p role="status" id="history-status" tabIndex={-1} className="tw-sr-only">
        {pages > 1
          ? t(locale, "identityPage.history.shown", {
              count: formatInteger(locale, rows.length),
            })
          : null}
      </p>
      {error ? (
        <p className={TEXT} role="alert">
          {t(locale, message)}
        </p>
      ) : null}
      {more || error ? (
        <button
          type="button"
          aria-disabled={pending}
          onClick={(event) => {
            if (pending) return;
            if (error && !nextError) {
              refresh();
              return;
            }
            const button = event.currentTarget;
            if (document.activeElement === button)
              request.current = { button, index: rows.length, pages };
            next();
          }}
          className="tw-mb-4 tw-mt-1 tw-min-h-11 tw-w-full tw-rounded-lg tw-border tw-border-solid tw-border-iron-700 tw-bg-iron-900 tw-px-3 tw-text-sm tw-font-medium tw-text-iron-100 aria-disabled:tw-opacity-60 desktop-hover:hover:tw-bg-iron-800"
        >
          {t(locale, error ? "identityPage.common.retry" : normal)}
        </button>
      ) : null}
    </>
  );
}

export default function IdentityHistory({
  profile,
}: {
  readonly profile: ApiIdentity;
}) {
  const locale = useBrowserLocale();
  const hydrated = useHasHydrated();
  const { connectedProfile } = useAuth();
  const principal = historyId(profile.chain_id);
  let content;
  if (!hydrated) content = <ChainReadState state="reading" />;
  else if (!getChainGatewayUrl())
    content = <ChainReadState state="no-gateway" />;
  else if (!principal)
    content = (
      <p className={UNAVAILABLE_TEXT}>
        {t(locale, "identityPage.history.unavailable")}
      </p>
    );
  else
    content = (
      <HistoryList
        key={principal}
        principal={principal}
        own={isOwnIdentity(connectedProfile, profile)}
      />
    );
  return (
    <IdentitySection
      id="identity-history"
      heading={t(locale, "identityPage.history.chainTransactions")}
      headingClassName="tw-min-h-11 tw-leading-7 tw-tracking-tight"
    >
      {content}
    </IdentitySection>
  );
}
