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
import { BoltIcon, ChevronDownIcon } from "@heroicons/react/24/outline";
import CardCountOption from "./SubscriptionTopUpOption";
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
import { t } from "@/i18n/messages";
import { formatSubscriptionEth } from "./coverage/subscriptionCoverage.helpers";
import {
  getAuthoritativeSubscriptionDeadline,
  subscriptionCoverageTimestamp,
} from "./coverage/subscriptionCoverageSummary.helpers";
import { useSubscriptionCoverageClock } from "./coverage/useSubscriptionCoverageClock";

const MEMES_MINT_PRICE_WEI = parseEther(MEMES_MINT_PRICE.toString());
// Hash target of the notification and header top-up links.
const TOP_UP_SECTION_ID = "profile-subscriptions-top-up";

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
  transactionError: Error | null | undefined
): string {
  const message = transactionError?.message
    .split("Request Arguments")[0]
    ?.trim();
  return message ? `Error - ${message}` : "Transaction failed";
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

function getCoverageTopUpDescription(
  locale: ReturnType<typeof useBrowserLocale>,
  fundedDrops: number,
  tokenId: number
): string {
  const messageKey = selectCountKey(locale, fundedDrops, {
    one: "subscriptions.topUp.coversDrops.one",
    other: "subscriptions.topUp.coversDrops.many",
    few: "subscriptions.topUp.coversDrops.few",
  });
  return t(locale, messageKey, {
    count: formatInteger(locale, fundedDrops),
    token: formatInteger(locale, tokenId),
  });
}

function CoverageTopUpOptions({
  coverage,
  onSelect,
  selectedOption,
}: Readonly<{
  coverage: ApiSubscriptionCoverage | undefined;
  onSelect: (option: "minimum" | "recommended") => void;
  selectedOption: string | null;
}>) {
  const locale = useBrowserLocale();
  const recommendedTopUp = coverage?.recommended_top_up ?? null;
  const minimumTopUp = coverage?.minimum_top_up ?? null;
  const showMinimumTopUp =
    minimumTopUp !== null &&
    minimumTopUp.amount_eth !== recommendedTopUp?.amount_eth;

  if (recommendedTopUp === null && !showMinimumTopUp) {
    return null;
  }

  return (
    <>
      {recommendedTopUp !== null ? (
        <CardCountOption
          id="subscription-top-up-recommended"
          count={recommendedTopUp.additional_mints}
          amountEth={recommendedTopUp.amount_eth}
          badge={t(locale, "subscriptions.topUp.recommended")}
          description={getCoverageTopUpDescription(
            locale,
            recommendedTopUp.target_fully_funded_drops,
            recommendedTopUp.projected_through.token_id
          )}
          selected={selectedOption === "recommended"}
          onSelect={() => {
            onSelect("recommended");
          }}
        />
      ) : null}
      {showMinimumTopUp ? (
        <CardCountOption
          id="subscription-top-up-minimum"
          count={minimumTopUp.additional_mints}
          amountEth={minimumTopUp.amount_eth}
          badge={t(locale, "subscriptions.topUp.minimum")}
          description={getCoverageTopUpDescription(
            locale,
            minimumTopUp.resulting_fully_funded_drops,
            minimumTopUp.projected_through.token_id
          )}
          selected={selectedOption === "minimum"}
          onSelect={() => {
            onSelect("minimum");
          }}
        />
      ) : null}
    </>
  );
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

  const { isConnected } = useSeizeConnectContext();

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

  const optionCounts: Readonly<Record<string, number>> = {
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

  function handleSend(submittedAt: number): void {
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
    if (!isConnected) {
      setError(t(locale, "subscriptions.topUp.validation.wallet"));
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
    ? getTopUpTransactionErrorMessage(sendTransaction.error)
    : undefined;
  const receiptErrorMessage = waitSendTransaction.error
    ? getTopUpTransactionErrorMessage(waitSendTransaction.error)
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
  const isSendDisabled = selectedTopUp === null;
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
    count: number,
    label: string,
    value: number,
    optionId: string
  ) => {
    if (count > 0) {
      return (
        <CardCountOption
          id={`subscription-top-up-${optionId}`}
          count={count}
          amountEth={getEthForCards(count)}
          display={t(locale, "subscriptions.topUp.remaining", {
            period: label,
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
        {printRemainingMints(remainingMintsForSeason, "SZN", szn, "szn")}
        {printRemainingMints(remainingMintsForYear, "Year", year, "year")}
        {printRemainingMints(remainingMintsForEpoch, "Epoch", epoch, "epoch")}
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
          {printRemainingMints(
            remainingMintsForPeriod,
            "Period",
            period,
            "period"
          )}
          {printRemainingMints(remainingMintsForEra, "Era", era, "era")}
          {printRemainingMints(remainingMintsForEon, "Eon", eon, "eon")}
        </div>
      </div>
    </>
  );

  const form = (
    <div className="tw-px-5 md:tw-px-6">
      <p className="tw-mb-4 tw-mt-2 tw-text-sm tw-leading-6 tw-text-iron-400">
        {t(locale, "subscriptions.topUp.chooseAmount")}
      </p>
      {topUpContent}
      <div className="tw-mt-5">
        <DesktopWalletTransactionGate forwardable>
          <Button
            type="button"
            variant="primary"
            size="lg"
            loading={isSending}
            disabled={isSendDisabled}
            onClick={() => handleSend(Date.now())}
            aria-label={submitLabel}
            fullWidth
            className="!tw-text-[15px] md:!tw-text-sm"
          >
            <BoltIcon className="tw-size-4" aria-hidden="true" />
            {submitLabel}
          </Button>
        </DesktopWalletTransactionGate>
      </div>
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
    </div>
  );

  return (
    <>
      <MobileWrapperDialog
        id={TOP_UP_SECTION_ID}
        title={t(locale, "subscriptions.page.topUpTitle")}
        isOpen={expanded && transactionModal.status === null}
        onClose={() => onCancel?.()}
        dismissible={Boolean(onCancel)}
        tabletModal
        tall
        fitVisualViewport
        focusTitleOnOpen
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
