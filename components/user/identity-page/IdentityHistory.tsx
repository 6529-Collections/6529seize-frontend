"use client";

import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { Hex } from "viem";
import { useAuth } from "@/components/auth/Auth";
import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import {
  RecordSentence,
  useRecordAccount,
} from "@/components/transactions/TxRecordWhat";
import { DISCLOSURE_ROW_BUTTON_CLASS } from "@/components/utils/button/disclosureRowStyles";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { getAppWalletAvatarHue } from "@/helpers/app-wallet-avatar.helpers";
import { isGifImageUrl } from "@/helpers/gif-preview.helpers";
import { getScaledImageUri, ImageScale } from "@/helpers/image.helpers";
import { isOwnIdentity } from "@/helpers/ProfileHelpers";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useHasHydrated } from "@/hooks/useHasHydrated";
import { useIdentity } from "@/hooks/useIdentity";
import { formatInteger, formatUtcDate, formatUtcDateTime } from "@/i18n/format";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/identity-page";
import { getChainGatewayUrl } from "@/lib/chain-identity/config";
import { ChainGatewayError } from "@/lib/chain-identity/gateway";
import { expectedNetworkId } from "@/lib/chain-identity/operation";
import {
  recordModel,
  type RecordModel,
} from "@/lib/chain-transactions/recordModel";
import { bodyReader } from "@/lib/chain-transactions/records/types";
import { readBlockTime } from "@/lib/identity-page/chainReads";
import {
  historyId,
  historyView,
  readHistory,
  type HistoryRow,
  type HistoryCursor,
} from "@/lib/identity-page/history";
import { isTransactionsPageOn } from "@/lib/identity-page/switches";
import { parseDecentralizedMediaRef } from "@/lib/media/decentralized-media";
import { ChainReadState, IdentitySection } from "./identityPageUi";

const KEY = [QueryKey.CHAIN_IDENTITY, "identity-page", "history"] as const;
const TEXT = "tw-m-0 tw-py-4 tw-text-sm tw-leading-6 tw-text-iron-300";
const UNAVAILABLE_TEXT =
  "tw-m-0 tw-py-4 tw-text-meta/5 tw-font-normal tw-italic tw-text-iron-500";
const HISTORY_CARD =
  "tw-@container/history !tw-mt-6 tw-min-w-0 tw-break-words tw-rounded-xl tw-bg-iron-950 tw-px-4 tw-py-1 sm:tw-px-5";
const HISTORY_GRID =
  "tw-grid tw-items-center tw-gap-y-2.5 @3xl/history:tw-gap-y-1";
const WITH_SIDES =
  "tw-grid-cols-[auto_minmax(0,1fr)_auto] tw-gap-x-3 @3xl/history:tw-grid-cols-[80px_minmax(0,1fr)_auto] @3xl/history:tw-gap-x-6";
const WITHOUT_SIDES = "tw-grid-cols-[0_minmax(0,1fr)_auto] tw-gap-x-0";
const CIRCLE =
  "tw-size-6 tw-shrink-0 tw-rounded-full tw-outline tw-outline-1 tw-outline-offset-[-1px] tw-outline-white/10";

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

function HistoryCircle({ account }: { readonly account: Hex }) {
  const { wallet, handle } = useRecordAccount(account, true);
  const { profile } = useIdentity({
    handleOrWallet: wallet ? null : handle,
    initialProfile: null,
  });
  const pfp = profile?.pfp;
  const src = pfp ? getScaledImageUri(pfp, ImageScale.W_AUTO_H_50) : null;
  const [failed, setFailed] = useState<{ src: string; direct: boolean } | null>(
    null
  );
  if (src && !(failed?.src === src && failed.direct)) {
    const unoptimized =
      !parseDecentralizedMediaRef(pfp) ||
      isGifImageUrl(src) ||
      failed?.src === src;
    return (
      <Image
        key={`${src}:${unoptimized}`}
        src={src}
        alt=""
        width={24}
        height={24}
        sizes="24px"
        unoptimized={unoptimized}
        onError={() => setFailed({ src, direct: unoptimized })}
        className={`${CIRCLE} tw-object-cover`}
      />
    );
  }
  const hue = getAppWalletAvatarHue(account);
  return (
    <span
      className={CIRCLE}
      style={{
        backgroundImage: `linear-gradient(145deg, hsl(${hue} 20% 54%), hsl(${(hue + 30) % 360} 22% 17%))`,
      }}
    />
  );
}

function otherAccount(
  values: RecordModel["what"]["values"],
  from: Hex | null
): Hex | null {
  for (const part of Object.values(values)) {
    if (typeof part === "string") continue;
    if ("account" in part) {
      if (part.account !== from) return part.account;
    } else if (part.values) {
      const account = otherAccount(part.values, from);
      if (account) return account;
    }
  }
  return null;
}

function HistorySides({ model }: { readonly model: RecordModel }) {
  const { who } = model;
  const from =
    who !== null && typeof who !== "string" && "account" in who
      ? who.account
      : null;
  const to = otherAccount(model.what.values, from);
  return (
    <div
      aria-hidden="true"
      className="tw-flex tw-w-20 tw-items-center @3xl/history:tw-row-span-2"
    >
      {from ? (
        <HistoryCircle account={from} />
      ) : (
        <span className={`${CIRCLE} tw-bg-iron-800`} />
      )}
      <span
        className={`tw-mx-1.5 tw-h-px tw-flex-1 tw-bg-gradient-to-r tw-opacity-80 tw-transition-opacity tw-duration-300 tw-ease-out group-hover/history-row:tw-opacity-100 motion-reduce:tw-transition-none rtl:tw-bg-gradient-to-l ${
          to
            ? "tw-from-white/[0.06] tw-to-white/[0.42]"
            : "tw-from-white/[0.34] tw-to-transparent"
        }`}
      />
      {to ? <HistoryCircle account={to} /> : null}
    </div>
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
  const hasSentence =
    !summaryOnly && row.state !== "unknown" && row.source.body !== null;
  const showDirection = row.state === "final" || row.state === "in_block";
  const failed = row.state === "failed" || row.state === "refused";
  const negativeRating =
    (model.op === "RATING_SET" || model.op === "PTDH_RATE") &&
    (bodyReader(row.source.body).int("value") ?? 0n) < 0n;
  return (
    <li
      id={`history-${row.id}`}
      tabIndex={-1}
      className="tw-group/history-row tw-scroll-mt-24 tw-border-0 tw-py-[18px] focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400"
    >
      <div
        className={`${HISTORY_GRID} ${summaryOnly ? WITHOUT_SIDES : WITH_SIDES}`}
      >
        {hasSentence ? <HistorySides model={model} /> : null}

        <div
          className={`tw-flex tw-min-w-0 tw-flex-wrap tw-items-baseline tw-justify-between tw-gap-x-3 tw-gap-y-0.5 @3xl/history:tw-col-span-1 @3xl/history:tw-col-start-2 @3xl/history:tw-row-start-1 @3xl/history:tw-justify-start ${
            hasSentence ? "tw-col-span-2" : "tw-col-span-3"
          }`}
        >
          <span className="tw-min-w-0 tw-text-sm tw-font-semibold tw-leading-5 tw-text-iron-100">
            {label}
          </span>
          <span className="tw-min-w-0 tw-text-meta tw-leading-5 tw-text-iron-500">
            {showDirection && row.direction ? (
              <>
                <span>
                  {t(locale, `identityPage.history.${row.direction}`)}
                </span>
                <span aria-hidden="true"> · </span>
              </>
            ) : null}
            <span className={failed ? "tw-text-rose-300" : undefined}>
              {t(locale, `identityPage.history.${row.state}`)}
            </span>
          </span>
        </div>

        {hasSentence ? (
          <RecordSentence
            model={model}
            locale={locale}
            open
            compact
            negativeRating={negativeRating}
          />
        ) : null}
        <time
          dateTime={new Date(row.time).toISOString()}
          className="tw-col-span-2 tw-text-pretty tw-text-meta tw-tabular-nums tw-leading-5 tw-text-iron-500 @3xl/history:tw-col-span-1 @3xl/history:tw-col-start-3 @3xl/history:tw-row-start-1 @3xl/history:tw-justify-self-end @3xl/history:tw-whitespace-nowrap"
        >
          {date}
        </time>
        {isTransactionsPageOn() ? (
          <Link
            prefetch={false}
            href={`/transactions/${row.id}`}
            aria-label={t(locale, "identityPage.history.recordLabel", {
              label,
              date,
              id: row.id.slice(0, 10),
            })}
            className="tw-relative tw-justify-self-end tw-rounded tw-text-meta tw-font-normal tw-leading-5 tw-text-iron-300 tw-underline tw-underline-offset-4 after:tw-absolute after:-tw-inset-2 after:tw-content-[''] hover:tw-text-iron-100 hover:tw-underline focus-visible:tw-text-iron-100 focus-visible:tw-underline focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400 @3xl/history:tw-col-start-3 @3xl/history:tw-row-start-2 @3xl/history:tw-no-underline"
          >
            {t(locale, "identityPage.history.record")}
          </Link>
        ) : null}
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
      <div className="!tw-mt-1 tw-max-w-[80ch] tw-text-pretty tw-text-sm tw-leading-[22px] tw-text-iron-400">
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
          className={`${DISCLOSURE_ROW_BUTTON_CLASS} !tw-h-auto tw-min-h-11 !tw-justify-center !tw-border-t tw-border-solid tw-border-white/[0.06] tw-py-3 aria-disabled:tw-opacity-60 md:tw-min-h-[60px] md:tw-text-meta md:tw-font-normal md:tw-text-iron-400`}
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
      headingClassName="tw-leading-7 tw-tracking-tight"
    >
      {content}
    </IdentitySection>
  );
}
