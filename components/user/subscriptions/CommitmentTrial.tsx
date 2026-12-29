"use client";

import { useSeizeConnectContext } from "@/components/auth/SeizeConnectContext";
import Button from "@/components/utils/button/Button";
import { useScrollToHashOnMount } from "@/hooks/useScrollToHashOnMount";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatDecimalString, formatInteger } from "@/i18n/format";
import { t } from "@/i18n/messages";
import { trialText } from "./commitmentTrial.en-US";
import { useEffect, useId, useRef, useState } from "react";
import {
  ArrowDownIcon,
  MinusIcon,
  PlusIcon,
} from "@heroicons/react/24/outline";
import { formatEther } from "viem";
import {
  confirmTrial,
  expiresAt,
  previewTrial,
  matchesIntent,
  resetTrial,
  type TrialChoice,
  type TrialPreview,
  type TrialReceipt,
  type TrialQuote,
} from "./commitmentTrialApi";
import { formatSubscriptionCoverageDeadline } from "./coverage/subscriptionCoverage.helpers";
import UserPageSubscriptionsSection from "./UserPageSubscriptionsSection";

const PRIORITY_CARD_COUNT = 39;
const options = [
  [1, "subscriptions.trial.one"],
  [4, "subscriptions.trial.four"],
  [16, "subscriptions.trial.sixteen"],
] as const;
const control =
  "tw-min-h-11 tw-rounded-lg tw-border tw-border-solid tw-border-iron-500 tw-bg-iron-900 tw-px-2.5 tw-text-sm tw-text-white focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-300";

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

function Copies({
  count,
  valid,
  onChange,
}: Readonly<{
  count: string;
  valid: boolean;
  onChange: (value: string) => void;
}>) {
  const id = useId();
  const step = (delta: number) => {
    const next = valid ? Number(count) + delta : 1;
    onChange(String(Math.min(999, Math.max(1, next))));
  };
  const buttonClass =
    control +
    " tw-min-w-11 tw-font-semibold disabled:tw-cursor-not-allowed disabled:tw-opacity-40";
  return (
    <div className="tw-grid tw-gap-2">
      <label htmlFor={id} className="tw-m-0 tw-font-medium tw-text-iron-100">
        {trialText["subscriptions.trial.quantity"]}
      </label>
      <div className="tw-flex tw-gap-1.5">
        <button
          type="button"
          className={buttonClass}
          aria-label={trialText["subscriptions.trial.minus"]}
          disabled={valid && count === "1"}
          onClick={() => step(-1)}
        >
          <MinusIcon className="tw-size-5" aria-hidden="true" />
        </button>
        <input
          id={id}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          className={
            control +
            " tw-w-16 tw-text-center !tw-text-base tw-font-semibold tw-tabular-nums"
          }
          value={count}
          aria-invalid={!valid}
          aria-describedby={!valid ? "commit-trial-count-error" : undefined}
          onChange={(event) => onChange(event.target.value)}
        />
        <button
          type="button"
          className={buttonClass}
          aria-label={trialText["subscriptions.trial.plus"]}
          disabled={valid && count === "999"}
          onClick={() => step(1)}
        >
          <PlusIcon className="tw-size-5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

function Breakdown({
  quote,
  wallet,
  balance,
  saved,
  editing,
}: Readonly<{
  quote: TrialQuote;
  wallet: string;
  balance: bigint;
  saved: boolean;
  editing: boolean;
}>) {
  const locale = useBrowserLocale();
  const money = (n: bigint) => (
    <bdi dir="ltr" lang={locale}>
      {t(locale, "subscriptions.coverage.balanceEth", {
        amount: formatDecimalString(locale, formatEther(n)),
      })}
    </bdi>
  );
  const delta = balance - BigInt(quote.total_wei);
  const date = (d: string) => trialDate(locale, d);
  const count = (n: number) => (
    <bdi lang={locale} dir="auto">
      {formatInteger(locale, n)}
    </bdi>
  );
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
      <div
        role="status"
        aria-atomic="true"
        className="tw-flex tw-flex-wrap tw-items-end tw-justify-between tw-gap-3 tw-rounded-lg tw-bg-iron-900 tw-p-4"
      >
        <div className="tw-grid tw-gap-1">
          <span className="tw-font-medium tw-text-iron-100">
            {
              trialText[
                options.find(([n]) => n === quote.seasons)?.[1] ??
                  "subscriptions.trial.one"
              ]
            }
          </span>
          <span>
            {count(quote.quantity)} × {count(quote.card_count)}{" "}
            {trialText["subscriptions.trial.drops"]} ={" "}
            {count(quote.card_count * quote.quantity)}{" "}
            {trialText["subscriptions.trial.totalCopies"]}
          </span>
        </div>
        <div className="tw-grid tw-gap-1">
          <span>{trialText["subscriptions.trial.cost"]}</span>
          <strong className="tw-text-xl tw-tabular-nums tw-text-white">
            {money(BigInt(quote.total_wei))}
          </strong>
        </div>
        <p className="tw-m-0 tw-w-full tw-text-iron-100">
          {quote.card_count >= PRIORITY_CARD_COUNT
            ? trialText["subscriptions.trial.priority"]
            : trialText["subscriptions.trial.noPriority"]}
        </p>
      </div>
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
              trialDate(locale, quote.expires_at, "expires")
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

function TrialPanel({ wallet }: Readonly<{ wallet: string }>) {
  const locale = useBrowserLocale();
  useScrollToHashOnMount("profile-subscriptions-committed", {
    focusId: "profile-subscriptions-committed-title",
  });
  const [seasons, setSeasons] = useState<TrialChoice["seasons"]>(1);
  const [count, setCount] = useState("1");
  const [nonce, refresh] = useState(0);
  const [view, setView] = useState<View>({ kind: "loading" });
  const [accepted, setAccepted] = useState(false);
  const [busy, setBusy] = useState(false);
  const action = useRef<AbortController | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const intent = useRef<{ preview: TrialPreview; key: string } | null>(null);
  const valid = /^[1-9]\d{0,2}$/u.test(count);
  const restart = () => {
    setView({ kind: "loading" });
    setAccepted(false);
    refresh((x) => x + 1);
  };
  useEffect(() => {
    if (!valid) return;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => {
      controller.abort();
      setView({ kind: "failure" });
    }, 15000);
    const timer = window.setTimeout(() => {
      previewTrial(
        wallet,
        { seasons, quantity: Number(count) },
        controller.signal
      )
        .then((data) => {
          if (!controller.signal.aborted) {
            const receipt = data.commitment;
            if (!receipt) {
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
  }, [wallet, seasons, count, valid, nonce]);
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
    restart();
    heading.current?.focus();
  };
  const confirmChoice = async (choice: TrialPreview, signal: AbortSignal) => {
    if (intent.current?.preview.quote.quote_id !== choice.quote.quote_id) {
      intent.current = { preview: choice, key: crypto.randomUUID() };
    }
    const receipt = await confirmTrial(choice, signal, intent.current.key);
    if (!signal.aborted) changeView({ kind: "saved", receipt });
  };
  const submit = async () => {
    if (action.current || (view.kind !== "review" && view.kind !== "reset"))
      return;
    if (view.kind === "review" && !accepted) return;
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
  const preview = "preview" in view ? view.preview : undefined;
  const receipt = "receipt" in view ? view.receipt : undefined;
  const quote = receipt?.quote ?? preview?.quote;
  const low = preview?.quote.status === "INSUFFICIENT_BALANCE";
  return (
    <UserPageSubscriptionsSection
      id="profile-subscriptions-committed"
      headerClassName="tw-min-h-11"
      title={trialText["subscriptions.trial.title"]}
      action={
        <a
          href="#profile-subscriptions"
          className="tw-inline-flex tw-min-h-11 tw-items-center tw-gap-1 tw-rounded-md tw-text-sm tw-text-primary-300 tw-no-underline focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-300 @[45.5rem]/subscription:tw-hidden"
        >
          {trialText["subscriptions.trial.flexTitle"]}
          <ArrowDownIcon className="tw-size-4" aria-hidden="true" />
        </a>
      }
      titleAside={
        <span className="tw-rounded-full tw-bg-primary-400/10 tw-px-2.5 tw-py-1 tw-text-xs tw-font-semibold tw-text-primary-300">
          {trialText["subscriptions.trial.badge"]}
        </span>
      }
    >
      <div className="tw-flex tw-min-w-0 tw-flex-col tw-gap-4 tw-rounded-xl tw-bg-iron-950 tw-p-4 tw-text-sm tw-leading-6 tw-text-iron-200 sm:tw-p-6">
        <h3
          tabIndex={-1}
          ref={heading}
          className={
            edit
              ? "tw-sr-only focus:tw-not-sr-only"
              : "tw-m-0 tw-scroll-mt-24 tw-text-base tw-font-semibold tw-leading-6 tw-text-iron-50 focus:tw-outline focus:tw-outline-2 focus:tw-outline-offset-2 focus:tw-outline-primary-300"
          }
        >
          {trialText[headings[view.kind]]}
        </h3>
        <p className="tw-text-primary-200 tw-m-0">
          {trialText["subscriptions.trial.notice"]}
        </p>
        {edit && (
          <p className="tw-m-0">{trialText["subscriptions.trial.terms"]}</p>
        )}
        {edit && (
          <>
            <div className="tw-flex tw-flex-wrap tw-items-end tw-gap-4">
              <Copies
                count={count}
                valid={valid}
                onChange={(value) => {
                  setCount(value);
                  restart();
                }}
              />
              <fieldset className="tw-m-0 tw-min-w-0 tw-border-0 tw-p-0">
                <legend className="tw-mb-2 tw-text-sm tw-font-medium tw-text-iron-100">
                  {trialText["subscriptions.trial.term"]}
                </legend>
                <div className="tw-flex tw-flex-wrap tw-gap-1.5">
                  {options.map(([n, label]) => (
                    <button
                      type="button"
                      key={n}
                      aria-pressed={n === seasons}
                      onClick={() => {
                        if (n !== seasons) {
                          setSeasons(n);
                          restart();
                        }
                      }}
                      className={
                        control +
                        " aria-pressed:tw-border-primary-300 aria-pressed:tw-bg-primary-400/10 aria-pressed:tw-font-semibold aria-pressed:tw-text-primary-300"
                      }
                    >
                      {trialText[label]}
                    </button>
                  ))}
                </div>
              </fieldset>
            </div>
            {!valid && (
              <div role="alert" id="commit-trial-count-error">
                {trialText["subscriptions.trial.range"]}
              </div>
            )}
          </>
        )}
        {view.kind === "loading" && valid && (
          <span role="status">{trialText["subscriptions.trial.loading"]}</span>
        )}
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
        {quote && (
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
              saved={!!receipt}
            />
            {!edit && (
              <p className="tw-m-0">
                {trialText["subscriptions.trial.overlap"]}
              </p>
            )}
          </>
        )}
        {low && (
          <div role="status" className="tw-text-amber-300">
            {trialText["subscriptions.trial.low"]}
          </div>
        )}
        {preview && !low && (
          <TrialActions
            key={preview.quote.quote_id}
            deadline={expiresAt(preview.quote)}
            refresh={refreshStatus}
            busy={busy}
          >
            {view.kind === "review" ? (
              <>
                <p className="tw-m-0">
                  {trialText["subscriptions.trial.terms"]}{" "}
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
            ) : (
              <Button
                className="tw-self-start"
                onClick={() => changeView({ kind: "review", preview })}
              >
                {trialText["subscriptions.trial.review"]}
              </Button>
            )}
          </TrialActions>
        )}
        {receipt && (
          <>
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
