"use client";

import { useSeizeConnectContext } from "@/components/auth/SeizeConnectContext";
import Button from "@/components/utils/button/Button";
import { useScrollToHashOnMount } from "@/hooks/useScrollToHashOnMount";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatDecimalString, formatInteger } from "@/i18n/format";
import { t } from "@/i18n/messages";
import { trialText } from "./commitmentTrial.en-US";
import { useEffect, useRef, useState } from "react";
import { ArrowDownIcon } from "@heroicons/react/24/outline";
import TrialPicker, {
  initialSelection,
  trialChoice,
  type TrialLimits,
} from "./TrialPicker";
import { formatEther } from "viem";
import {
  confirmTrial,
  previewDeadline,
  PRIORITY_CARD_COUNT,
  loadTrial,
  matchesIntent,
  resetTrial,
  type TrialPreview,
  type TrialReceipt,
  type TrialQuote,
} from "./commitmentTrialApi";
import { formatSubscriptionCoverageDeadline } from "./coverage/subscriptionCoverage.helpers";
import UserPageSubscriptionsSection from "./UserPageSubscriptionsSection";

function trialDate(
  locale: ReturnType<typeof useBrowserLocale>,
  value: string,
  key = "date"
) {
  return (
    <time key={key} lang={locale} dateTime={value} dir="auto">
      {formatSubscriptionCoverageDeadline(locale, value)}
    </time>
  );
}

function useTrialMoney() {
  const locale = useBrowserLocale();
  return function renderMoney(n: bigint) {
    return (
      <bdi
        className="tw-inline-block tw-max-w-full tw-break-words"
        dir="ltr"
        lang={locale}
      >
        {t(locale, "subscriptions.coverage.balanceEth", {
          amount: formatDecimalString(locale, formatEther(n)),
        })}
      </bdi>
    );
  };
}

function QuoteSummary({
  quote,
  loading,
}: Readonly<{ quote: TrialQuote | undefined; loading: boolean }>) {
  const locale = useBrowserLocale();
  const money = useTrialMoney();
  const count = (n: number) => (
    <bdi lang={locale} dir="auto">
      {formatInteger(locale, n)}
    </bdi>
  );

  const inactiveClass = loading ? "tw-text-iron-100" : "tw-sr-only";
  return (
    <div
      role="status"
      aria-atomic="true"
      className={
        quote
          ? "tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-2 tw-rounded-lg tw-bg-iron-900 tw-p-4"
          : inactiveClass
      }
    >
      {loading && <span>{trialText["subscriptions.trial.loading"]}</span>}
      {quote && (
        <>
          <span>
            {count(quote.quantity)} × {count(quote.card_count)}{" "}
            {
              trialText[
                quote.card_count === 1
                  ? "subscriptions.trial.oneCard"
                  : "subscriptions.trial.drops"
              ]
            }{" "}
            = {count(quote.card_count * quote.quantity)}{" "}
            {
              trialText[
                quote.card_count * quote.quantity === 1
                  ? "subscriptions.trial.oneCopy"
                  : "subscriptions.trial.totalCopies"
              ]
            }
          </span>
          <span>
            {trialText["subscriptions.trial.priceTotal"]}{" "}
            <strong className="tw-tabular-nums tw-text-white">
              {money(BigInt(quote.total_wei))}
            </strong>
          </span>
        </>
      )}
    </div>
  );
}

function SeriesTerms({
  quote,
  onExtend,
}: Readonly<{ quote: TrialQuote; onExtend?: () => void }>) {
  const money = useTrialMoney();
  const locale = useBrowserLocale();
  const extra = PRIORITY_CARD_COUNT - quote.card_count;
  return (
    <>
      <p className="tw-m-0">{trialText["subscriptions.trial.terms"]}</p>
      <p className="tw-m-0">
        {
          trialText[
            extra <= 0
              ? "subscriptions.trial.priority"
              : "subscriptions.trial.noPriority"
          ]
        }
      </p>
      {onExtend && extra > 0 && (
        <>
          <p className="tw-m-0">
            {trialText["subscriptions.trial.extra"]} ·{" "}
            {formatInteger(locale, extra)} (+
            {money(BigInt(quote.price_wei) * BigInt(extra * quote.quantity))})
          </p>
          <Button
            variant="secondary"
            className="tw-self-start"
            onClick={onExtend}
          >
            {trialText["subscriptions.trial.extend"]}
          </Button>
        </>
      )}
    </>
  );
}

function PlanCard({
  title,
  price,
  total,
  recommended = false,
  targetId,
  children,
}: Readonly<{
  title: string;
  price: string;
  total: bigint;
  recommended?: boolean;
  targetId?: string;
  children: React.ReactNode;
}>) {
  const money = useTrialMoney();
  return (
    <div className="tw-flex tw-min-w-0 tw-flex-col tw-gap-3 tw-rounded-xl tw-bg-iron-900 tw-p-4">
      <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-2">
        <h4
          id={targetId}
          tabIndex={-1}
          className="tw-m-0 tw-scroll-mt-24 tw-text-lg tw-font-semibold tw-text-iron-50 focus:tw-outline focus:tw-outline-2 focus:tw-outline-primary-300"
        >
          {title}
        </h4>
        {recommended && (
          <span className="tw-rounded-full tw-bg-primary-400/10 tw-px-2.5 tw-py-1 tw-text-xs tw-font-semibold tw-text-primary-300">
            {trialText["subscriptions.trial.badge"]}
          </span>
        )}
      </div>
      <p className="tw-m-0">
        {price}{" "}
        <strong className="tw-block tw-break-words tw-text-xl tw-tabular-nums tw-text-white">
          {money(total)}
        </strong>
      </p>
      {children}
    </div>
  );
}

function Breakdown({
  quote,
  wallet,
  balance,
  saved,
  editing,
  deadline,
}: Readonly<{
  quote: TrialQuote;
  wallet: string;
  balance: bigint;
  saved: boolean;
  editing: boolean;
  deadline: number;
}>) {
  const locale = useBrowserLocale();
  const money = useTrialMoney();
  const delta = balance - BigInt(quote.total_wei);
  const date = (d: string) => trialDate(locale, d);
  const details = [
    [trialText["subscriptions.trial.first"], date(quote.first_mint_at)],
    [trialText["subscriptions.trial.last"], date(quote.last_mint_at)],
    [trialText["subscriptions.trial.price"], money(BigInt(quote.price_wei))],
    [trialText["subscriptions.trial.balance"], money(balance)],
    [
      trialText[
        delta < 0n ? "subscriptions.trial.short" : "subscriptions.trial.left"
      ],
      money(delta < 0n ? -delta : delta),
    ],
  ] as const;
  return (
    <>
      <dl className="tw-m-0 tw-grid tw-content-start tw-gap-1.5">
        {details.map(([label, value]) => (
          <div
            key={label}
            className="tw-flex tw-flex-wrap tw-items-baseline tw-justify-between tw-gap-x-3"
          >
            <dt className="tw-font-normal tw-text-iron-300">{label}</dt>
            <dd className="tw-m-0 tw-break-words tw-font-medium tw-tabular-nums tw-text-iron-50">
              {value}
            </dd>
          </div>
        ))}
      </dl>
      <div className="tw-grid tw-min-w-0 tw-gap-1">
        <dl
          className={
            editing ? "tw-sr-only" : "tw-m-0 tw-flex tw-flex-wrap tw-gap-x-2"
          }
        >
          <dt className="tw-font-normal">
            {trialText["subscriptions.trial.wallet"]}
          </dt>
          <dd className="tw-m-0 tw-min-w-0">
            <bdi
              dir="ltr"
              className="tw-break-all tw-font-mono tw-text-iron-100"
            >
              {wallet}
            </bdi>
          </dd>
        </dl>
        {!saved && (
          <span>
            {trialText["subscriptions.trial.deadlines"](
              date(quote.cutoff_at),
              trialDate(locale, new Date(deadline).toISOString(), "expires")
            )}
          </span>
        )}
      </div>
    </>
  );
}

type View =
  | { kind: "loading" | "failure" | "uncertain" }
  | { kind: "quote"; preview: TrialPreview }
  | { kind: "review"; preview: TrialPreview }
  | { kind: "saved" | "restored"; receipt: TrialReceipt }
  | { kind: "reset"; receipt: TrialReceipt };

const choicesHeading = "subscriptions.trial.choices";
const headings = {
  reset: "subscriptions.trial.resetHeading",
  uncertain: "subscriptions.trial.unknownHeading",
  saved: "subscriptions.trial.receipt",
  restored: "subscriptions.trial.restored",
  review: "subscriptions.trial.reviewing",
  quote: choicesHeading,
  loading: choicesHeading,
  failure: choicesHeading,
} as const;

function useExpired(deadline: number) {
  const container = useRef<HTMLDivElement>(null);
  const moveFocus = useRef(false);
  const [expired, setExpired] = useState<number>();
  useEffect(() => {
    const timer = window.setTimeout(
      () => {
        moveFocus.current =
          container.current?.contains(document.activeElement) ?? false;
        setExpired(deadline);
      },
      Math.max(0, deadline - Date.now())
    );
    return () => window.clearTimeout(timer);
  }, [deadline]);
  const retry = (button: HTMLButtonElement | null) => {
    if (button && moveFocus.current) {
      button.focus();
      moveFocus.current = false;
    }
  };
  return { container, retry, expired: expired === deadline };
}

function viewData(view: View) {
  return {
    preview: "preview" in view ? view.preview : undefined,
    receipt: "receipt" in view ? view.receipt : undefined,
  };
}

function TrialPanel({ wallet }: Readonly<{ wallet: string }>) {
  const locale = useBrowserLocale();
  useScrollToHashOnMount("profile-subscriptions-committed", {
    focusId: "profile-subscriptions-committed-title",
  });
  const [limits, setLimits] = useState<TrialLimits>({});
  // Freeze the request when the collector edits. A refreshed epoch maximum
  // must not start another request after the displayed quote is in review.
  const [{ selection, choice }, setInput] = useState(() => ({
    selection: initialSelection,
    choice: trialChoice(initialSelection, {}),
  }));
  const valid = choice !== undefined;
  const [nonce, refresh] = useState(0);
  const [view, setView] = useState<View>({ kind: "loading" });
  const [accepted, setAccepted] = useState(false);
  const [busy, setBusy] = useState(false);
  const action = useRef<AbortController | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const reconcile = useRef(false);
  const intent = useRef<{ preview: TrialPreview; key: string } | null>(null);
  const restart = () => {
    setView({ kind: "loading" });
    setAccepted(false);
    refresh((x) => x + 1);
  };
  useEffect(() => {
    if (!choice) return;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => {
      controller.abort();
      setView({ kind: "failure" });
    }, 15000);
    const timer = window.setTimeout(() => {
      loadTrial(wallet, choice, controller.signal, reconcile.current)
        .then(({ data, closed }) => {
          if (!controller.signal.aborted) {
            reconcile.current = false;
            if (closed) {
              setLimits(closed);
              setInput(({ selection: previous }) => ({
                selection: { ...previous, season: undefined },
                choice: undefined,
              }));
              setView({ kind: "loading" });
              return;
            }
            const receipt = data.commitment;
            if (!receipt) {
              setLimits(data.quote);
              setView({ kind: "quote", preview: data });
              return;
            }
            const matched =
              intent.current && matchesIntent(intent.current.preview, receipt);
            setView({ kind: matched ? "saved" : "restored", receipt });
          }
        })
        .catch(() => {
          if (!controller.signal.aborted) setView({ kind: "failure" });
        })
        .finally(() => window.clearTimeout(timeout));
    }, 250);
    return () => {
      window.clearTimeout(timer);
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [wallet, choice, nonce]);
  useEffect(
    () => () => {
      action.current?.abort();
    },
    []
  );
  const edit =
    view.kind === "quote" || view.kind === "loading" || view.kind === "failure";
  const changeView = (next: View) => {
    setAccepted(false);
    setView(next);
    heading.current?.focus();
  };
  const refreshStatus = () => {
    if (view.kind === "uncertain") reconcile.current = true;
    if (
      action.current ||
      view.kind === "reset" ||
      view.kind === "saved" ||
      view.kind === "restored"
    ) {
      setInput({
        selection: initialSelection,
        choice: trialChoice(initialSelection, {}),
      });
    }
    restart();
    heading.current?.focus();
  };
  const confirmChoice = async (order: TrialPreview, signal: AbortSignal) => {
    if (intent.current?.preview.quote.quote_id !== order.quote.quote_id) {
      intent.current = { preview: order, key: crypto.randomUUID() };
    }
    const receipt = await confirmTrial(order, signal, intent.current.key);
    if (!signal.aborted) changeView({ kind: "saved", receipt });
  };
  const submit = async () => {
    if (action.current || (view.kind !== "review" && view.kind !== "reset"))
      return;
    if (
      view.kind === "review" &&
      (!accepted || view.preview.quote.status !== "AVAILABLE")
    )
      return;
    const controller = new AbortController();
    action.current = controller;
    const timer = window.setTimeout(() => {
      if (controller.signal.aborted) return;
      controller.abort();
      changeView({ kind: "uncertain" });
      setBusy(false);
      action.current = null;
    }, 20000);
    setBusy(true);
    try {
      if (view.kind === "reset") {
        intent.current = null;
        await resetTrial(view.receipt, controller.signal);
        if (!controller.signal.aborted) {
          refreshStatus();
        }
      } else {
        await confirmChoice(view.preview, controller.signal);
      }
    } catch {
      if (!controller.signal.aborted) changeView({ kind: "uncertain" });
    } finally {
      window.clearTimeout(timer);
      if (action.current === controller) action.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  };
  const { preview, receipt } = viewData(view);
  const quote = receipt?.quote ?? preview?.quote;
  const low = preview?.quote.status === "INSUFFICIENT_BALANCE";
  const deadline = preview ? previewDeadline(preview) : 0;
  const breakdown = quote && (
    <>
      <Breakdown
        quote={quote}
        wallet={wallet}
        balance={
          receipt
            ? BigInt(receipt.remaining_wei) + BigInt(quote.total_wei)
            : BigInt(preview?.available_wei ?? "0")
        }
        editing={edit}
        deadline={deadline}
        saved={!!receipt}
      />
      {!edit && (
        <p className="tw-m-0">{trialText["subscriptions.trial.overlap"]}</p>
      )}
    </>
  );
  const select = (next: typeof selection) => {
    setInput({ selection: next, choice: trialChoice(next, limits) });
    restart();
  };
  return (
    <UserPageSubscriptionsSection
      id="profile-subscriptions-committed"
      headerClassName="tw-min-h-11"
      title={trialText["subscriptions.trial.title"]}
      action={
        <a
          href="#profile-subscriptions"
          className="tw-inline-flex tw-min-h-11 tw-items-center tw-gap-1 tw-rounded-md tw-text-sm tw-text-primary-300 tw-no-underline focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-300"
        >
          {trialText["subscriptions.trial.jump"]}
          <ArrowDownIcon className="tw-size-4" aria-hidden="true" />
        </a>
      }
    >
      <div className="tw-flex tw-min-w-0 tw-flex-col tw-gap-4 tw-rounded-xl tw-bg-iron-950 tw-p-4 tw-text-sm tw-leading-6 tw-text-iron-200 sm:tw-p-6">
        <h3
          tabIndex={-1}
          ref={heading}
          className={
            "tw-m-0 tw-scroll-mt-24 tw-text-base tw-font-semibold tw-leading-6 tw-text-iron-50 focus:tw-outline focus:tw-outline-2 focus:tw-outline-offset-2 focus:tw-outline-primary-300" +
            (edit ? " tw-sr-only focus:tw-not-sr-only" : "")
          }
        >
          {trialText[headings[view.kind]]}
        </h3>
        <p className="tw-text-primary-200 tw-m-0">
          {trialText["subscriptions.trial.notice"]}
        </p>
        {edit && (
          <TrialPicker
            selection={selection}
            limits={limits}
            onChange={select}
          />
        )}
        <QuoteSummary
          quote={quote}
          loading={view.kind === "loading" && valid}
        />
        {(view.kind === "failure" || view.kind === "uncertain") && (
          <>
            <div role="alert">
              {
                trialText[
                  view.kind === "failure"
                    ? "subscriptions.trial.failure"
                    : "subscriptions.trial.uncertain"
                ]
              }
            </div>
            <Button className="tw-self-start" onClick={refreshStatus}>
              {trialText["subscriptions.trial.retry"]}
            </Button>
          </>
        )}
        {!edit && breakdown}
        {preview?.flexible && (
          <TrialActions
            key={preview.quote.quote_id}
            deadline={deadline}
            refresh={refreshStatus}
            busy={busy}
          >
            {view.kind === "review" ? (
              <>
                <SeriesTerms quote={preview.quote} />
                {low ? (
                  <>
                    <p className="tw-m-0 tw-text-amber-300">
                      {trialText["subscriptions.trial.unfunded"]}
                    </p>
                    <Button
                      variant="secondary"
                      className="tw-self-start"
                      onClick={() => changeView({ kind: "quote", preview })}
                    >
                      {trialText["subscriptions.trial.back"]}
                    </Button>
                  </>
                ) : (
                  <>
                    <p className="tw-m-0">
                      {trialText["subscriptions.trial.refund"]}
                    </p>
                    <label className="tw-flex tw-min-h-11 tw-items-center tw-gap-3 tw-text-iron-50">
                      <input
                        type="checkbox"
                        className="tw-size-5 tw-shrink-0"
                        checked={accepted}
                        disabled={busy}
                        onChange={(e) => setAccepted(e.target.checked)}
                      />
                      {trialText["subscriptions.trial.accept"]}
                    </label>
                    <div className="tw-flex tw-flex-wrap tw-gap-3">
                      <Button
                        variant="secondary"
                        disabled={busy}
                        onClick={() => changeView({ kind: "quote", preview })}
                      >
                        {trialText["subscriptions.trial.back"]}
                      </Button>
                      <Button
                        disabled={!accepted}
                        loading={busy}
                        onClick={() => void submit()}
                      >
                        {trialText["subscriptions.trial.submit"]}
                      </Button>
                    </div>
                  </>
                )}
              </>
            ) : (
              <div className="tw-grid tw-grid-cols-[repeat(auto-fit,minmax(min(100%,19rem),1fr))] tw-gap-4 tw-@container/plans">
                <PlanCard
                  title={trialText["subscriptions.trial.series"]}
                  price={trialText["subscriptions.trial.upfront"]}
                  total={BigInt(preview.quote.total_wei)}
                  recommended={!low && !!preview.quote.priority}
                >
                  <a
                    href="#profile-subscriptions-auto-mint"
                    className="tw-inline-flex tw-min-h-11 tw-items-center tw-gap-1 tw-self-start tw-rounded-md tw-text-primary-300 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-300 @[39rem]/plans:tw-hidden"
                  >
                    {trialText["subscriptions.trial.automatic"]}
                    <ArrowDownIcon className="tw-size-4" aria-hidden="true" />
                  </a>
                  <SeriesTerms
                    quote={preview.quote}
                    onExtend={() => {
                      select({
                        ...initialSelection,
                        quantity: selection.quantity,
                      });
                      heading.current?.focus();
                    }}
                  />
                  {low && (
                    <div className="tw-text-amber-300">
                      {trialText["subscriptions.trial.low"]}
                    </div>
                  )}
                  <Button
                    className="tw-mt-auto tw-self-start"
                    onClick={() => changeView({ kind: "review", preview })}
                  >
                    {
                      trialText[
                        low
                          ? "subscriptions.trial.shortReview"
                          : "subscriptions.trial.review"
                      ]
                    }
                  </Button>
                </PlanCard>
                <PlanCard
                  targetId="profile-subscriptions-auto-mint"
                  title={trialText["subscriptions.trial.automatic"]}
                  price={trialText["subscriptions.trial.upTo"]}
                  total={BigInt(preview.flexible.total_wei)}
                >
                  <p className="tw-m-0">
                    {trialText["subscriptions.trial.automaticInfo"]}
                  </p>
                  <p className="tw-m-0 tw-text-iron-300">
                    {trialText["subscriptions.trial.previewOnly"]}
                  </p>
                </PlanCard>
              </div>
            )}
          </TrialActions>
        )}
        {edit && breakdown}
        {receipt && (
          <>
            <SeriesTerms quote={receipt.quote} />
            <span>
              {trialText["subscriptions.trial.receiptDates"](
                trialDate(locale, receipt.confirmed_at),
                trialDate(locale, receipt.expires_at, "expires")
              )}
            </span>
            <p className="tw-m-0">
              {trialText["subscriptions.trial.retention"]}
            </p>
            <TrialActions
              key={receipt.id}
              deadline={Date.parse(receipt.expires_at)}
              saved
              refresh={refreshStatus}
              busy={busy}
            >
              {view.kind === "reset" ? (
                <>
                  <span role="status">
                    {trialText["subscriptions.trial.resetReview"]}
                  </span>
                  <div className="tw-flex tw-flex-wrap tw-gap-3">
                    <Button
                      variant="secondary"
                      disabled={busy}
                      onClick={() => changeView({ kind: "restored", receipt })}
                    >
                      {trialText["subscriptions.trial.keep"]}
                    </Button>
                    <Button loading={busy} onClick={() => void submit()}>
                      {trialText["subscriptions.trial.clear"]}
                    </Button>
                  </div>
                </>
              ) : (
                <Button
                  variant="secondary"
                  className="tw-self-start"
                  onClick={() => changeView({ kind: "reset", receipt })}
                >
                  {trialText["subscriptions.trial.reset"]}
                </Button>
              )}
            </TrialActions>
          </>
        )}
      </div>
    </UserPageSubscriptionsSection>
  );
}

function TrialActions({
  deadline,
  saved,
  refresh,
  busy,
  children,
}: Readonly<{
  deadline: number;
  saved?: boolean;
  refresh: () => void;
  busy: boolean;
  children: React.ReactNode;
}>) {
  const { container, retry, expired } = useExpired(deadline);
  return expired && !busy ? (
    <>
      <span role="status">
        {
          trialText[
            saved
              ? "subscriptions.trial.expiredReceipt"
              : "subscriptions.trial.expired"
          ]
        }
      </span>
      <Button ref={retry} className="tw-self-start" onClick={refresh}>
        {trialText["subscriptions.trial.retry"]}
      </Button>
    </>
  ) : (
    <div className="tw-contents" ref={container}>
      {children}
    </div>
  );
}

export default function CommitmentTrial() {
  const { address, hasValidWalletAuth } = useSeizeConnectContext();
  return address && hasValidWalletAuth ? (
    <div lang="en-US" dir="ltr" className="tw-min-w-0">
      <TrialPanel key={address} wallet={address} />
    </div>
  ) : null;
}
