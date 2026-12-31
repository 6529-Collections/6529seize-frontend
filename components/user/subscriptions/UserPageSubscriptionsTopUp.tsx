"use client";

import "@/i18n/namespaces/controls-feedback";
import type { MessageLocale } from "@/i18n/locales";
import { selectCountKey } from "@/i18n/count-key";
import DesktopWalletTransactionGate from "@/components/desktop/DesktopWalletTransactionGate";
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { Tooltip } from "react-tooltip";
import {
  getTopUpOptionClass,
  TOP_UP_RADIO_CLASS,
} from "./subscriptionTopUpStyles";
import MobileWrapperDialog from "@/components/mobile-wrapper-dialog/MobileWrapperDialog";
import {
  BoltIcon,
  ChevronDownIcon,
  WalletIcon,
} from "@heroicons/react/24/outline";
import CardCountOption from "./SubscriptionTopUpOption";
import CoverageTopUpOptions from "./CoverageTopUpOptions";
import { formatEther, parseEther } from "viem";
import { useSendTransaction, useWaitForTransactionReceipt } from "wagmi";
import { useSeizeConnectContext } from "@/components/auth/SeizeConnectContext";
import OnchainTransactionModal, {
  type OnchainTransactionModalStatus,
} from "@/components/common/OnchainTransactionModal";
import Button from "@/components/utils/button/Button";
import {
  displayedEonNumberFromIndex,
  displayedEpochNumberFromIndex,
  displayedEraNumberFromIndex,
  displayedPeriodNumberFromIndex,
  displayedSeasonNumberFromIndex,
  displayedYearNumberFromIndex,
  getCardsRemainingUntilEndOf,
  getSeasonIndexForDate,
  nextMintDateOnOrAfter,
} from "@/components/meme-calendar/meme-calendar.helpers";
import {
  MEMES_MINT_PRICE,
  SUBSCRIPTIONS_ADDRESS,
  SUBSCRIPTIONS_ADDRESS_ENS,
  SUBSCRIPTIONS_CHAIN,
} from "@/constants/constants";
import type { ApiSubscriptionCoverage } from "@/generated/models/ApiSubscriptionCoverage";
import { formatAddress } from "@/helpers/Helpers";
import NftPurchasingGate from "@/components/common/NftPurchasingGate";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatDecimalString, formatInteger } from "@/i18n/format";
import { getMessageLocale, t } from "@/i18n/messages";
import { formatSubscriptionEth } from "./coverage/subscriptionCoverage.helpers";
import {
  getAuthoritativeSubscriptionDeadline,
  subscriptionCoverageTimestamp,
} from "./coverage/subscriptionCoverageSummary.helpers";
import { useSubscriptionCoverageClock } from "./coverage/useSubscriptionCoverageClock";

const MEMES_MINT_PRICE_WEI = parseEther(MEMES_MINT_PRICE.toString());
// Hash target of the notification and header top-up links.
const TOP_UP_SECTION_ID = "profile-subscriptions-top-up";

const REMAINING_MINT_KEYS = {
  szn: "subscriptions.topUp.remainingSeason",
  year: "subscriptions.topUp.remainingYear",
  epoch: "subscriptions.topUp.remainingEpoch",
  period: "subscriptions.topUp.remainingPeriod",
  era: "subscriptions.topUp.remainingEra",
  eon: "subscriptions.topUp.remainingEon",
} as const;

function getEthForCards(count: number): string {
  return formatEther(BigInt(Math.trunc(count)) * MEMES_MINT_PRICE_WEI);
}

function parseEthToWei(amountEth: string): bigint | null {
  try {
    return parseEther(amountEth.trim());
  } catch {
    return null;
  }
}

/**
 * A backend top-up is the exact shortfall for `count` more cards, so it must
 * need exactly `count` cards at the price this page shows:
 * (count - 1) x price < amount <= count x price.
 */
function isTopUpAmountConsistent(amountEth: string, count: number): boolean {
  if (!Number.isSafeInteger(count) || count < 1) {
    return false;
  }
  const amountWei = parseEthToWei(amountEth);
  if (amountWei === null) {
    return false;
  }
  const cards = BigInt(count);
  return (
    amountWei > (cards - 1n) * MEMES_MINT_PRICE_WEI &&
    amountWei <= cards * MEMES_MINT_PRICE_WEI
  );
}

function getTopUpTransactionErrorMessage(
  locale: MessageLocale,
  transactionError: Error | null | undefined
): string {
  const message = transactionError?.message
    .split("Request Arguments")[0]
    ?.trim();
  return message
    ? t(locale, "controlsFeedback.subscription.transactionError", { message })
    : t(locale, "interface.txFailed");
}

interface TopUpTransactionModalInput {
  readonly locale: MessageLocale;
  readonly localError: string;
  readonly sendIsPending: boolean;
  readonly sendErrorMessage: string | undefined;
  readonly receiptIsLoading: boolean;
  readonly receiptIsSuccess: boolean;
  readonly receiptHasError: boolean;
  readonly receiptErrorMessage: string | undefined;
}

interface TopUpTransactionModalState {
  readonly closable: boolean;
  readonly message: string | undefined;
  readonly status: OnchainTransactionModalStatus | null;
}

function getTopUpTransactionModalStatus(
  input: TopUpTransactionModalInput
): OnchainTransactionModalStatus | null {
  if (input.localError || input.sendErrorMessage || input.receiptHasError) {
    return "error";
  }
  if (input.sendIsPending) {
    return "confirm_wallet";
  }
  if (input.receiptIsLoading) {
    return "submitted";
  }
  if (input.receiptIsSuccess) {
    return "success";
  }
  return null;
}

function getTopUpTransactionModalMessage(
  status: OnchainTransactionModalStatus | null,
  input: TopUpTransactionModalInput
): string | undefined {
  if (status === "success") {
    return t(input.locale, "controlsFeedback.subscription.success");
  }
  if (status !== "error") {
    return undefined;
  }
  if (input.localError) {
    return input.localError;
  }
  return input.sendErrorMessage ?? input.receiptErrorMessage;
}

function getTopUpTransactionModalState(
  input: TopUpTransactionModalInput
): TopUpTransactionModalState {
  const status = getTopUpTransactionModalStatus(input);
  return {
    closable:
      input.receiptIsSuccess ||
      Boolean(input.localError) ||
      input.sendErrorMessage !== undefined ||
      input.receiptHasError,
    message: getTopUpTransactionModalMessage(status, input),
    status,
  };
}

interface TopUpSelection {
  readonly amountEth: string;
  readonly count: number;
}

interface TopUpSelectionInput {
  readonly coverage: ApiSubscriptionCoverage | undefined;
  readonly customCount: string;
  readonly option: string | null;
  readonly optionCounts: Readonly<Record<string, number>>;
}

function hasCurrentCoverageProjections(
  coverage: ApiSubscriptionCoverage | undefined,
  isStale: boolean,
  now: number
): boolean {
  if (isStale) return false;
  const deadline = getAuthoritativeSubscriptionDeadline(coverage);
  if (deadline === undefined) return true;
  return now > 0 && now < deadline;
}

function isCoverageChoice(
  option: string | null
): option is "minimum" | "recommended" {
  return option === "minimum" || option === "recommended";
}

function getProjectionFingerprint(
  coverage: ApiSubscriptionCoverage | undefined,
  option: string | null
): string | null {
  if (!isCoverageChoice(option)) return null;
  const projection =
    option === "minimum"
      ? coverage?.minimum_top_up
      : coverage?.recommended_top_up;
  if (!projection) return null;
  return JSON.stringify([
    option,
    projection.amount_eth,
    projection.additional_mints,
    projection.projected_through.token_id,
    subscriptionCoverageTimestamp(projection.projected_through.mint_at),
    "target_fully_funded_drops" in projection
      ? projection.target_fully_funded_drops
      : projection.resulting_fully_funded_drops,
  ]);
}

function getTopUpSelection({
  coverage,
  customCount,
  option,
  optionCounts,
}: TopUpSelectionInput): TopUpSelection | null {
  if (option === "recommended" && coverage?.recommended_top_up) {
    return {
      amountEth: coverage.recommended_top_up.amount_eth,
      count: coverage.recommended_top_up.additional_mints,
    };
  }
  if (option === "minimum" && coverage?.minimum_top_up) {
    return {
      amountEth: coverage.minimum_top_up.amount_eth,
      count: coverage.minimum_top_up.additional_mints,
    };
  }
  if (option === "other") {
    const count = Number.parseInt(customCount, 10);
    return Number.isNaN(count) || count < 1
      ? null
      : { amountEth: getEthForCards(count), count };
  }
  if (option === null) {
    return null;
  }
  const count = optionCounts[option];
  return count === undefined || count < 1
    ? null
    : { amountEth: getEthForCards(count), count };
}

type TopUpProps = Readonly<{
  coverage?: ApiSubscriptionCoverage | undefined;
  isCoverageStale?: boolean;
  onTransactionConfirmed?: (() => void) | undefined;
  onCancel?: (() => void) | undefined;
  expanded?: boolean;
}>;

export default function UserPageSubscriptionsTopUp(props: TopUpProps) {
  return (
    <NftPurchasingGate>
      <SubscriptionTopUpForm {...props} />
    </NftPurchasingGate>
  );
}

function SubscriptionTopUpForm({
  coverage: sourceCoverage,
  isCoverageStale = false,
  onTransactionConfirmed,
  onCancel,
  expanded = true,
}: TopUpProps) {
  const locale = useBrowserLocale();
  const suppliedDeadline = getAuthoritativeSubscriptionDeadline(sourceCoverage);
  const now = useSubscriptionCoverageClock(
    !isCoverageStale && suppliedDeadline !== undefined,
    suppliedDeadline
  );
  const coverage =
    sourceCoverage &&
    !hasCurrentCoverageProjections(sourceCoverage, isCoverageStale, now)
      ? { ...sourceCoverage, minimum_top_up: null, recommended_top_up: null }
      : sourceCoverage;
  const selectionDescriptionId = useId();
  const [memeCount, setMemeCount] = useState<string>("");
  const sendTransaction = useSendTransaction();

  const nextMintDate = nextMintDateOnOrAfter();
  const idx = getSeasonIndexForDate(nextMintDate);
  const szn = displayedSeasonNumberFromIndex(idx);
  const year = displayedYearNumberFromIndex(idx);
  const epoch = displayedEpochNumberFromIndex(idx);
  const period = displayedPeriodNumberFromIndex(idx);
  const era = displayedEraNumberFromIndex(idx);
  const eon = displayedEonNumberFromIndex(idx);

  const {
    isConnected,
    isWalletConnectionPending,
    seizeConnectFresh,
    seizeConnectOpen,
  } = useSeizeConnectContext();
  const [walletLaunch, setWalletLaunch] = useState<
    "idle" | "opening" | "opened" | "failed"
  >("idle");

  if (
    (!expanded && walletLaunch !== "idle") ||
    (walletLaunch === "failed" && (isConnected || seizeConnectOpen))
  ) {
    setWalletLaunch("idle");
  }

  // Keep the actions separate so a press on Connect cannot finish on Top up.
  const nextStepId = useId();
  const actionButtonRef = useRef<HTMLButtonElement>(null);
  const amountPromptRef = useRef<HTMLParagraphElement>(null);
  const restoreActionFocus = useRef(false);
  const actionRef = useCallback((button: HTMLButtonElement | null) => {
    actionButtonRef.current = button;
    if (!button) return;
    if (
      restoreActionFocus.current &&
      document.activeElement === document.body
    ) {
      const target = button.disabled ? amountPromptRef.current : button;
      target?.focus({ preventScroll: true });
    }
    return () => {
      actionButtonRef.current = null;
      restoreActionFocus.current = document.activeElement === button;
      globalThis.queueMicrotask(() => {
        restoreActionFocus.current = false;
      });
    };
  }, []);

  async function connectWallet() {
    setWalletLaunch("opening");
    try {
      await seizeConnectFresh();
      setWalletLaunch("opened");
    } catch {
      setWalletLaunch("failed");
    }
  }

  const remainingMintsForSeason = getCardsRemainingUntilEndOf("szn");
  const remainingMintsForYear = getCardsRemainingUntilEndOf("year");
  const remainingMintsForEpoch = getCardsRemainingUntilEndOf("epoch");
  const remainingMintsForPeriod = getCardsRemainingUntilEndOf("period");
  const remainingMintsForEra = getCardsRemainingUntilEndOf("era");
  const remainingMintsForEon = getCardsRemainingUntilEndOf("eon");

  const waitSendTransaction = useWaitForTransactionReceipt({
    chainId: SUBSCRIPTIONS_CHAIN.id,
    confirmations: 1,
    hash: sendTransaction.data,
  });

  const [error, setError] = useState<string>("");
  const [showDeep, setShowDeep] = useState(false);
  const [topUpAmount, setTopUpAmount] = useState<string | null>(null);
  const [topUpCardCount, setTopUpCardCount] = useState<number | null>(null);
  const [selection, setSelection] = useState<{
    option: string | null;
    fingerprint: string | null;
  }>({ option: null, fingerprint: null });
  const selectedOption = selection.option;
  const setSelectedOption = useCallback((option: string | null) => {
    setSelection({ option, fingerprint: null });
  }, []);
  const otherInputRef = useRef<HTMLInputElement | null>(null);
  const handleSelectOther = useCallback(() => {
    setSelectedOption("other");
    setError("");
    otherInputRef.current?.focus();
  }, [setSelectedOption]);
  const confirmedHashRef = useRef<string | undefined>(undefined);
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );

  useEffect(() => {
    if (
      !waitSendTransaction.isSuccess ||
      !sendTransaction.data ||
      confirmedHashRef.current === sendTransaction.data
    ) {
      return;
    }
    confirmedHashRef.current = sendTransaction.data;
    onTransactionConfirmed?.();
  }, [
    onTransactionConfirmed,
    sendTransaction.data,
    waitSendTransaction.isSuccess,
  ]);

  const optionCounts = {
    "1": 1,
    szn: remainingMintsForSeason,
    year: remainingMintsForYear,
    epoch: remainingMintsForEpoch,
    period: remainingMintsForPeriod,
    era: remainingMintsForEra,
    eon: remainingMintsForEon,
  };
  const currentFingerprint = getProjectionFingerprint(coverage, selectedOption);
  const currentChoice =
    !isCoverageChoice(selectedOption) ||
    (currentFingerprint !== null &&
      currentFingerprint === selection.fingerprint);
  const selectedTopUp = getTopUpSelection({
    coverage,
    customCount: memeCount,
    option: currentChoice ? selectedOption : null,
    optionCounts,
  });

  function handleTopUp(submittedAt: number): void {
    if (!isConnected) {
      void connectWallet();
      return;
    }
    setError("");
    if (
      isCoverageChoice(selectedOption) &&
      !hasCurrentCoverageProjections(
        sourceCoverage,
        isCoverageStale,
        submittedAt
      )
    ) {
      setSelectedOption(null);
      setError(t(locale, "subscriptions.topUp.validation.selectOption"));
      return;
    }
    if (selectedTopUp === null) {
      setError(t(locale, "subscriptions.topUp.validation.selectOption"));
      return;
    }
    // The server price is never used for the amount check below; it only
    // has to agree with the price this page shows.
    const serverPriceEth = coverage?.mint_price_eth;
    if (
      serverPriceEth !== undefined &&
      parseEthToWei(serverPriceEth) !== MEMES_MINT_PRICE_WEI
    ) {
      setError(
        t(locale, "subscriptions.topUp.validation.priceMismatch", {
          serverPrice: formatDecimalString(locale, serverPriceEth),
          localPrice: formatDecimalString(
            locale,
            formatEther(MEMES_MINT_PRICE_WEI)
          ),
        })
      );
      return;
    }
    const value = parseEthToWei(selectedTopUp.amountEth);
    if (
      value === null ||
      !isTopUpAmountConsistent(selectedTopUp.amountEth, selectedTopUp.count)
    ) {
      setError(t(locale, "subscriptions.topUp.validation.amountMismatch"));
      return;
    }
    setTopUpAmount(selectedTopUp.amountEth);
    setTopUpCardCount(selectedTopUp.count);
    sendTransaction.reset();
    sendTransaction.sendTransaction({
      chainId: SUBSCRIPTIONS_CHAIN.id,
      to: SUBSCRIPTIONS_ADDRESS,
      value,
    });
  }

  const sendTransactionErrorMessage = sendTransaction.error
    ? getTopUpTransactionErrorMessage(locale, sendTransaction.error)
    : undefined;
  const receiptErrorMessage = waitSendTransaction.error
    ? getTopUpTransactionErrorMessage(locale, waitSendTransaction.error)
    : undefined;
  const transactionModal = getTopUpTransactionModalState({
    locale,
    localError: error,
    sendIsPending: sendTransaction.isPending,
    sendErrorMessage: sendTransactionErrorMessage,
    receiptIsLoading: waitSendTransaction.isLoading,
    receiptIsSuccess: waitSendTransaction.isSuccess,
    receiptHasError:
      waitSendTransaction.isError || receiptErrorMessage !== undefined,
    receiptErrorMessage,
  });

  const closeModal = useCallback(() => {
    if (transactionModal.closable) {
      sendTransaction.reset();
      setError("");
      setTopUpAmount(null);
      setTopUpCardCount(null);
      setSelectedOption(null);
      setMemeCount("");
    }
  }, [transactionModal.closable, sendTransaction, setSelectedOption]);

  let modalSubtitle: string | undefined;
  if (topUpAmount !== null && topUpCardCount !== null) {
    const modalSubtitleKey = selectCountKey(locale, topUpCardCount, {
      one: "subscriptions.topUp.modalSubtitle.one",
      other: "subscriptions.topUp.modalSubtitle.many",
    });
    modalSubtitle = t(locale, modalSubtitleKey, {
      amount: formatSubscriptionEth(locale, topUpAmount),
      count: formatInteger(locale, topUpCardCount),
    });
  }

  const isSending = sendTransaction.isPending || waitSendTransaction.isLoading;
  if (
    isCoverageChoice(selectedOption) &&
    !currentChoice &&
    !isSending &&
    transactionModal.status === null
  ) {
    setSelectedOption(null);
  }
  const selectedAmount = selectedTopUp?.amountEth ?? null;
  const connecting = walletLaunch === "opening" || isWalletConnectionPending;
  const connectKey = connecting
    ? "appSidebar.openingAccountConnection"
    : "appSidebar.connectWallet";
  const submitLabel =
    selectedAmount === null
      ? t(locale, "subscriptions.topUp.chooseAmount")
      : t(locale, "subscriptions.topUp.submit", {
          amount: formatSubscriptionEth(locale, selectedAmount),
        });
  const selectCoverageTopUp = (option: "minimum" | "recommended"): void => {
    setSelection({
      option,
      fingerprint: getProjectionFingerprint(coverage, option),
    });
    setMemeCount("");
    setError("");
  };

  const printRemainingMints = (
    optionId: keyof typeof REMAINING_MINT_KEYS,
    value: number
  ) => {
    const count = optionCounts[optionId];
    if (count > 0) {
      return (
        <CardCountOption
          id={`subscription-top-up-${optionId}`}
          count={count}
          amountEth={getEthForCards(count)}
          display={t(locale, REMAINING_MINT_KEYS[optionId], {
            number: formatInteger(locale, value),
          })}
          selected={selectedOption === optionId}
          onSelect={() => {
            setSelectedOption(optionId);
            setMemeCount("");
            setError("");
          }}
        />
      );
    }
    return null;
  };
  const topUpContent = (
    <>
      <div className="tw-grid tw-grid-cols-1 tw-gap-2">
        <CoverageTopUpOptions
          coverage={coverage}
          selectedOption={currentChoice ? selectedOption : null}
          onSelect={selectCoverageTopUp}
        />
        <CardCountOption
          id="subscription-top-up-1"
          count={1}
          amountEth={getEthForCards(1)}
          selected={selectedOption === "1"}
          onSelect={() => {
            setSelectedOption("1");
            setMemeCount("");
            setError("");
          }}
        />
        {printRemainingMints("szn", szn)}
        {printRemainingMints("year", year)}
        {printRemainingMints("epoch", epoch)}
        <div className={getTopUpOptionClass(selectedOption === "other")}>
          <label
            htmlFor="subscription-top-up-other"
            className="tw-absolute tw-inset-0 tw-cursor-pointer tw-rounded-xl"
          >
            <span className="tw-sr-only">
              {t(locale, "subscriptions.topUp.customLabel")}
            </span>
          </label>
          <span className="tw-col-start-1 tw-row-span-2 tw-row-start-1 tw-flex">
            <input
              id="subscription-top-up-other"
              type="radio"
              name="subscription-top-up-card-count"
              value="other"
              checked={selectedOption === "other"}
              onChange={handleSelectOther}
              aria-label={t(locale, "subscriptions.topUp.other")}
              className={TOP_UP_RADIO_CLASS}
            />
          </span>
          <div className="tw-pointer-events-none tw-contents">
            <span className="tw-col-start-2 tw-row-start-1 tw-self-end tw-text-[15px] tw-font-medium tw-text-iron-100">
              {t(locale, "subscriptions.topUp.other")}
            </span>
            <input
              ref={otherInputRef}
              type="number"
              min={1}
              inputMode="numeric"
              placeholder={t(locale, "subscriptions.topUp.countPlaceholder")}
              aria-label={t(locale, "subscriptions.topUp.customLabel")}
              aria-describedby={selectionDescriptionId}
              value={memeCount}
              className="tw-pointer-events-auto tw-relative tw-col-start-3 tw-row-span-2 tw-row-start-1 tw-min-h-11 tw-w-24 tw-min-w-0 tw-rounded-lg tw-border tw-border-solid tw-border-iron-600 tw-bg-iron-900 tw-px-3 tw-py-2 tw-text-[15px] tw-font-medium tw-tabular-nums tw-text-iron-100 [color-scheme:dark] placeholder:tw-text-iron-500 focus:tw-border-primary-400 focus:tw-outline-none focus:tw-ring-2 focus:tw-ring-primary-400/25 sm:tw-w-28"
              onFocus={() => setSelectedOption("other")}
              onChange={(event) => {
                setError("");
                setMemeCount(event.target.value);
                setSelectedOption("other");
              }}
            />
            <span
              id={selectionDescriptionId}
              role="status"
              aria-live="polite"
              aria-atomic="true"
              className="tw-col-start-2 tw-row-start-2 tw-min-w-0 tw-self-start tw-break-words tw-text-left tw-text-sm tw-font-normal tw-tabular-nums tw-leading-5 tw-text-primary-300"
            >
              {selectedOption === "other" &&
                selectedTopUp !== null &&
                t(locale, "subscriptions.coverage.balanceEth", {
                  amount: formatSubscriptionEth(
                    locale,
                    selectedTopUp.amountEth
                  ),
                })}
            </span>
          </div>
        </div>
      </div>
      <button
        type="button"
        aria-expanded={showDeep}
        aria-controls="subscription-top-up-deep-time"
        onClick={() => setShowDeep(!showDeep)}
        className="tw-mt-3 tw-inline-flex tw-min-h-11 tw-items-center tw-gap-2 tw-rounded-lg tw-border-0 tw-bg-transparent tw-px-0 tw-text-left tw-text-meta tw-font-normal tw-text-iron-300 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-400"
      >
        {t(
          locale,
          showDeep
            ? "subscriptions.topUp.hideDeepTime"
            : "subscriptions.topUp.showDeepTime"
        )}
        <ChevronDownIcon
          aria-hidden="true"
          className={`tw-size-4 tw-shrink-0 ${showDeep ? "tw-rotate-180" : ""}`}
        />
      </button>
      <div id="subscription-top-up-deep-time" hidden={!showDeep}>
        <div className="tw-mt-2 tw-grid tw-grid-cols-1 tw-gap-2">
          {printRemainingMints("period", period)}
          {printRemainingMints("era", era)}
          {printRemainingMints("eon", eon)}
        </div>
      </div>
    </>
  );

  const walletReturnTarget =
    isConnected && selectedTopUp === null ? amountPromptRef : actionButtonRef;
  const form = (
    <div className="tw-px-5 md:tw-px-6">
      <p
        ref={amountPromptRef}
        tabIndex={-1}
        className="tw-mb-4 tw-mt-2 tw-text-sm tw-leading-6 tw-text-iron-400"
      >
        {t(locale, "subscriptions.topUp.chooseAmount")}
      </p>
      {topUpContent}
      <div className="tw-mt-5">
        <DesktopWalletTransactionGate forwardable>
          <Button
            type="button"
            variant="primary"
            size="lg"
            key={isConnected ? "send" : "connect"}
            ref={actionRef}
            loading={isConnected ? isSending : connecting}
            disabled={isConnected && selectedTopUp === null}
            onClick={() => handleTopUp(Date.now())}
            aria-haspopup={isConnected ? undefined : "dialog"}
            aria-describedby={isConnected ? undefined : nextStepId}
            fullWidth
            className="!tw-text-[15px] md:!tw-text-sm"
          >
            {isConnected ? (
              <>
                <BoltIcon className="tw-size-4" aria-hidden="true" />
                {submitLabel}
              </>
            ) : (
              <>
                {!connecting && (
                  <WalletIcon
                    className="tw-size-4 tw-shrink-0"
                    aria-hidden="true"
                  />
                )}
                <span
                  className="tw-min-w-0 tw-whitespace-normal [overflow-wrap:anywhere]"
                  lang={getMessageLocale(locale, connectKey)}
                >
                  {t(locale, connectKey)}
                </span>
              </>
            )}
          </Button>
        </DesktopWalletTransactionGate>
        {!isConnected && walletLaunch === "failed" && (
          <p
            role="alert"
            lang={getMessageLocale(
              locale,
              "home.mintSubscriptions.connectFailed"
            )}
            className="tw-mb-0 tw-mt-2 tw-text-sm tw-text-red"
          >
            {t(locale, "home.mintSubscriptions.connectFailed")}
          </p>
        )}
      </div>
      {isConnected ? (
        <div className="tw-mb-0 tw-mt-3 tw-flex tw-flex-wrap tw-items-center tw-justify-center tw-gap-1 tw-text-meta tw-font-normal tw-leading-5 tw-text-iron-500">
          {t(locale, "subscriptions.topUp.sendingTo")}{" "}
          <span className="tw-font-semibold tw-text-iron-300">
            {SUBSCRIPTIONS_ADDRESS_ENS}
          </span>
          <button
            type="button"
            data-tooltip-id="subscription-address"
            aria-describedby="subscription-address"
            className="tw-min-h-8 tw-rounded-md tw-border-0 tw-bg-transparent tw-px-1 tw-text-meta tw-font-normal tw-text-iron-400 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-400"
          >
            {formatAddress(SUBSCRIPTIONS_ADDRESS)}
          </button>
          <Tooltip
            id="subscription-address"
            openEvents={{ mouseover: true, focus: true, click: true }}
          >
            <span className="tw-text-meta tw-font-normal">
              {SUBSCRIPTIONS_ADDRESS}
            </span>
          </Tooltip>
        </div>
      ) : (
        <p
          id={nextStepId}
          className="tw-mb-0 tw-mt-3 tw-flex tw-flex-wrap tw-items-center tw-justify-center tw-gap-2 tw-text-center tw-text-sm tw-leading-5 tw-text-iron-400 [overflow-wrap:anywhere]"
        >
          <span lang={getMessageLocale(locale, "common.nextStep")}>
            {t(locale, "common.nextStep")}
          </span>
          <ChevronDownIcon
            aria-hidden="true"
            className="tw-size-3 tw-shrink-0 -tw-rotate-90 rtl:tw-rotate-90"
          />
          <span
            className="tw-tabular-nums tw-text-iron-300"
            lang={getMessageLocale(
              locale,
              selectedAmount === null
                ? "subscriptions.topUp.chooseAmount"
                : "subscriptions.topUp.submit"
            )}
          >
            {submitLabel}
          </span>
        </p>
      )}
    </div>
  );

  return (
    <>
      <MobileWrapperDialog
        id={TOP_UP_SECTION_ID}
        title={t(locale, "subscriptions.page.topUpTitle")}
        isOpen={
          expanded && !seizeConnectOpen && transactionModal.status === null
        }
        onClose={() => onCancel?.()}
        dismissible={Boolean(onCancel)}
        tabletModal
        tall
        fitVisualViewport
        focusTitleOnOpen
        initialFocusRef={
          walletLaunch === "opened" ? walletReturnTarget : undefined
        }
        maxWidthClass="md:tw-max-w-lg"
        headerClassName="!tw-px-5 md:!tw-px-6"
        titleClassName="!tw-text-lg !tw-font-semibold"
      >
        {form}
      </MobileWrapperDialog>
      {mounted && transactionModal.status ? (
        <OnchainTransactionModal
          status={transactionModal.status}
          title={t(locale, "subscriptions.page.topUpTitle")}
          subtitle={modalSubtitle}
          message={transactionModal.message}
          transactionHash={sendTransaction.data}
          chain={SUBSCRIPTIONS_CHAIN}
          onClose={closeModal}
        />
      ) : null}
    </>
  );
}
