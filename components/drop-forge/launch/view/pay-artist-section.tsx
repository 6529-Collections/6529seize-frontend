import { useId } from "react";
import DropForgeFieldBox from "@/components/drop-forge/DropForgeFieldBox";
import {
  BTN_SUBSCRIPTIONS_AIRDROP,
  DropForgeSectionTitleWithToggle,
} from "@/components/drop-forge/launch/view/common";
import VerifiedEnsAddressInput from "@/components/utils/input/ens-address/VerifiedEnsAddressInput";
import type { ApiMemesMintStat } from "@/generated/models/ApiMemesMintStat";
import type { ApiMintingClaimAction } from "@/generated/models/ApiMintingClaimAction";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatInteger, formatNumber } from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/drop-forge";

const PAY_ARTIST_INPUT_CLASS_NAME =
  "tw-block tw-h-auto tw-w-full !tw-rounded-none !tw-border-0 !tw-bg-transparent !tw-p-0 !tw-text-base !tw-font-normal !tw-leading-6 !tw-text-white !tw-shadow-none [color-scheme:dark] placeholder:!tw-text-iron-500 focus:!tw-border-0 focus:!tw-bg-transparent focus:!tw-text-white focus:!tw-shadow-none focus:!tw-outline-none focus:!tw-ring-0 focus-visible:!tw-rounded-sm focus-visible:!tw-ring-2 focus-visible:!tw-ring-primary-400";

function getPayArtistSalesLabel(
  locale: SupportedLocale,
  mintStat: ApiMemesMintStat | null
): string {
  if (!mintStat) {
    return "—";
  }

  return `${formatInteger(locale, mintStat.total_count)} (${formatInteger(locale, mintStat.subscriptions_count)} / ${formatInteger(locale, mintStat.mint_count)})`;
}

function formatMintStatEth(
  locale: SupportedLocale,
  value: number | null | undefined
): string {
  if (value == null) {
    return "—";
  }
  const normalized = Number(value);
  if (!Number.isFinite(normalized)) {
    return "—";
  }
  return formatNumber(locale, normalized, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 6,
  });
}

interface PayArtistDisplayState {
  isMintStatPending: boolean;
  amountClassName: string;
  amountLabelClassName: string;
  addressClassName: string;
  addressLabelClassName: string;
  mintStatLoadingClassName: string;
}

function getPayArtistDisplayState({
  mintStat,
  mintStatLoading,
  mintStatError,
  payArtistAmountEth,
  payArtistAddressMissing,
}: Readonly<{
  mintStat: ApiMemesMintStat | null;
  mintStatLoading: boolean;
  mintStatError: string | null;
  payArtistAmountEth: string;
  payArtistAddressMissing: boolean;
}>): PayArtistDisplayState {
  const isMintStatResolved = mintStat !== null || mintStatError !== null;
  const isMintStatPending = !isMintStatResolved || mintStatLoading;
  const amountInvalid = !isMintStatPending && payArtistAmountEth.trim() === "";
  const addressInvalid = !isMintStatPending && payArtistAddressMissing;
  return {
    isMintStatPending,
    amountClassName: amountInvalid ? "tw-ring-rose-500/70" : "",
    amountLabelClassName: amountInvalid
      ? "tw-text-rose-300 tw-ring-rose-500/70"
      : "",
    addressClassName: addressInvalid ? "tw-ring-rose-500/70" : "",
    addressLabelClassName: addressInvalid
      ? "tw-text-rose-300 tw-ring-rose-500/70"
      : "",
    mintStatLoadingClassName: isMintStatPending ? "!tw-text-iron-500" : "",
  };
}

function DropForgePayArtistDesignatedPayeeNote({
  paymentDetails,
}: Readonly<{
  paymentDetails: ApiMemesMintStat["payment_details"] | null;
}>) {
  const uiLocale = useBrowserLocale();

  if (
    !paymentDetails?.has_designated_payee ||
    !paymentDetails.designated_payee_name
  ) {
    return null;
  }
  return (
    <p className="tw-mb-0 tw-text-sm tw-text-iron-400">
      {t(uiLocale, "dropForge.designatedPayeeLabel")}{" "}
      <span className="tw-text-iron-200">
        {paymentDetails.designated_payee_name}
      </span>
    </p>
  );
}

function DropForgePayArtistSalesField({
  label,
  isMintStatPending,
  loadingLabel,
  mintStatLoadingClassName,
  children,
}: Readonly<{
  label: string;
  isMintStatPending: boolean;
  loadingLabel: string;
  mintStatLoadingClassName: string;
  children: React.ReactNode;
}>) {
  return (
    <DropForgeFieldBox
      label={label}
      contentClassName={mintStatLoadingClassName}
    >
      {isMintStatPending ? loadingLabel : children}
    </DropForgeFieldBox>
  );
}

function DropForgePayArtistSalesRow({
  mintStat,
  isMintStatPending,
  loadingLabel,
  mintStatLoadingClassName,
}: Readonly<{
  mintStat: ApiMemesMintStat | null;
  isMintStatPending: boolean;
  loadingLabel: string;
  mintStatLoadingClassName: string;
}>) {
  const locale = useBrowserLocale();
  return (
    <div className="tw-grid tw-grid-cols-1 tw-gap-4 lg:tw-grid-cols-3 lg:tw-gap-x-5">
      <DropForgePayArtistSalesField
        label={t(locale, "dropForge.totalSalesLabel")}
        isMintStatPending={isMintStatPending}
        loadingLabel={loadingLabel}
        mintStatLoadingClassName={mintStatLoadingClassName}
      >
        {getPayArtistSalesLabel(locale, mintStat)}
      </DropForgePayArtistSalesField>
      <DropForgePayArtistSalesField
        label={t(locale, "dropForge.proceedsEthLabel")}
        isMintStatPending={isMintStatPending}
        loadingLabel={loadingLabel}
        mintStatLoadingClassName={mintStatLoadingClassName}
      >
        {formatMintStatEth(locale, mintStat?.proceeds_eth)}
      </DropForgePayArtistSalesField>
      <DropForgePayArtistSalesField
        label={t(locale, "dropForge.artistSplitEthLabel")}
        isMintStatPending={isMintStatPending}
        loadingLabel={loadingLabel}
        mintStatLoadingClassName={mintStatLoadingClassName}
      >
        {formatMintStatEth(locale, mintStat?.artist_split_eth)}
      </DropForgePayArtistSalesField>
    </div>
  );
}

function DropForgePayArtistAmountField({
  locale,
  loadingLabel,
  payArtistAmountEth,
  onPayArtistAmountChange,
  isMintStatPending,
  displayState,
}: Readonly<{
  locale: SupportedLocale;
  loadingLabel: string;
  payArtistAmountEth: string;
  onPayArtistAmountChange: (value: string) => void;
  isMintStatPending: boolean;
  displayState: PayArtistDisplayState;
}>) {
  const label = t(locale, "dropForge.payArtist.amountLabel");
  return (
    <DropForgeFieldBox
      label={label}
      className={displayState.amountClassName}
      labelClassName={displayState.amountLabelClassName}
      contentClassName={displayState.mintStatLoadingClassName}
    >
      {isMintStatPending ? (
        loadingLabel
      ) : (
        <input
          type="number"
          inputMode="decimal"
          min="0"
          step="0.0001"
          value={payArtistAmountEth}
          onChange={(e) => onPayArtistAmountChange(e.target.value)}
          aria-label={label}
          placeholder="0.00"
          className={PAY_ARTIST_INPUT_CLASS_NAME}
        />
      )}
    </DropForgeFieldBox>
  );
}

function DropForgePayArtistAddressField({
  locale,
  loadingLabel,
  payArtistAddressInput,
  payArtistAddressLoading,
  payArtistAddressError,
  onPayArtistResolvedAddressChange,
  onPayArtistAddressLoadingChange,
  onPayArtistAddressEnsErrorChange,
  isMintStatPending,
  displayState,
}: Readonly<{
  locale: SupportedLocale;
  loadingLabel: string;
  payArtistAddressInput: string;
  payArtistAddressLoading: boolean;
  payArtistAddressError: string | null;
  onPayArtistResolvedAddressChange: (value: string) => void;
  onPayArtistAddressLoadingChange: (isLoading: boolean) => void;
  onPayArtistAddressEnsErrorChange: (hasError: boolean) => void;
  isMintStatPending: boolean;
  displayState: PayArtistDisplayState;
}>) {
  const label = t(locale, "dropForge.payArtist.addressLabel");
  const statusId = useId();
  const status =
    payArtistAddressError ??
    (payArtistAddressLoading
      ? t(locale, "dropForge.payArtist.resolvingAddress")
      : null);
  const statusTone = payArtistAddressError
    ? "tw-text-rose-300"
    : "tw-text-iron-400";
  const renderField = (field: React.ReactNode) => (
    <DropForgeFieldBox
      label={label}
      className={displayState.addressClassName}
      labelClassName={displayState.addressLabelClassName}
      contentClassName={displayState.mintStatLoadingClassName}
    >
      {field}
    </DropForgeFieldBox>
  );
  return (
    <div className="tw-flex tw-flex-col tw-gap-1.5">
      {isMintStatPending ? (
        renderField(loadingLabel)
      ) : (
        <VerifiedEnsAddressInput
          value={payArtistAddressInput}
          ariaLabel={label}
          ariaDescribedBy={status ? statusId : undefined}
          ariaInvalid={Boolean(payArtistAddressError)}
          placeholder={t(locale, "dropForge.payArtist.addressPlaceholder")}
          recipientOnly
          renderField={renderField}
          onAddressChange={onPayArtistResolvedAddressChange}
          onLoadingChange={onPayArtistAddressLoadingChange}
          onError={onPayArtistAddressEnsErrorChange}
          className={PAY_ARTIST_INPUT_CLASS_NAME}
        />
      )}
      <output
        id={statusId}
        className={status ? `tw-px-1 tw-text-xs ${statusTone}` : "tw-sr-only"}
      >
        {status}
      </output>
    </div>
  );
}

function DropForgePayArtistActionButton({
  disabled,
  pending,
  onClick,
}: Readonly<{
  disabled: boolean;
  pending: boolean;
  onClick: () => void;
}>) {
  const uiLocale2 = useBrowserLocale();

  return (
    <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-4 lg:tw-self-start">
      <button
        type="button"
        disabled={disabled}
        onClick={onClick}
        className={BTN_SUBSCRIPTIONS_AIRDROP}
      >
        {pending
          ? t(uiLocale2, "dropForge.processingStatus")
          : t(uiLocale2, "dropForge.payArtistAction")}
      </button>
    </div>
  );
}

export function DropForgePayArtistSection({
  mintStat,
  mintStatLoading,
  mintStatError,
  payArtistAmountEth,
  onPayArtistAmountChange,
  payArtistAddressInput,
  payArtistAddressLoading,
  payArtistAddressMissing,
  payArtistAddressError,
  onPayArtistResolvedAddressChange,
  onPayArtistAddressLoadingChange,
  onPayArtistAddressEnsErrorChange,
  payArtistActionDisabled,
  payArtistWritePending,
  runPayArtistWrite,
  payArtistAction,
  mintingClaimActionPending,
  onMintingClaimActionToggle,
}: Readonly<{
  mintStat: ApiMemesMintStat | null;
  mintStatLoading: boolean;
  mintStatError: string | null;
  payArtistAmountEth: string;
  onPayArtistAmountChange: (value: string) => void;
  payArtistAddressInput: string;
  payArtistAddressLoading: boolean;
  payArtistAddressMissing: boolean;
  payArtistAddressError: string | null;
  onPayArtistResolvedAddressChange: (value: string) => void;
  onPayArtistAddressLoadingChange: (isLoading: boolean) => void;
  onPayArtistAddressEnsErrorChange: (hasError: boolean) => void;
  payArtistActionDisabled: boolean;
  payArtistWritePending: boolean;
  runPayArtistWrite: (mintingClaimAction: string | null) => void;
  payArtistAction?: ApiMintingClaimAction | null;
  mintingClaimActionPending: string | null;
  onMintingClaimActionToggle: (
    action: string,
    completed: boolean
  ) => Promise<void>;
}>) {
  const locale = useBrowserLocale();
  const loadingLabel = t(locale, "dropForge.payArtist.loadingMintStats");
  const isCompleted = payArtistAction?.completed ?? false;
  const isActionToggleDisabled =
    payArtistWritePending || mintingClaimActionPending !== null;
  const payArtistActionName = payArtistAction?.action ?? null;
  const paymentDetails = mintStat?.payment_details ?? null;
  const displayState = getPayArtistDisplayState({
    mintStat,
    mintStatLoading,
    mintStatError,
    payArtistAmountEth,
    payArtistAddressMissing,
  });
  const { isMintStatPending, mintStatLoadingClassName } = displayState;
  const isButtonDisabled =
    payArtistActionDisabled ||
    isCompleted ||
    mintingClaimActionPending !== null;

  return (
    <div className="tw-space-y-5 tw-pt-4">
      <DropForgeSectionTitleWithToggle
        title={t(locale, "dropForge.payArtistAction")}
        action={payArtistAction}
        toggleDisabled={isActionToggleDisabled}
        toggleAriaLabel={t(locale, "dropForge.payArtistCompletedStatus")}
        onActionToggle={onMintingClaimActionToggle}
      />

      {mintStatError ? (
        <p className="tw-mb-0 tw-text-sm tw-text-rose-300">{mintStatError}</p>
      ) : null}

      <DropForgePayArtistDesignatedPayeeNote paymentDetails={paymentDetails} />

      <DropForgePayArtistSalesRow
        mintStat={mintStat}
        isMintStatPending={isMintStatPending}
        loadingLabel={loadingLabel}
        mintStatLoadingClassName={mintStatLoadingClassName}
      />

      <div className="tw-grid tw-grid-cols-1 tw-gap-4 lg:tw-grid-cols-[minmax(0,0.6fr)_minmax(0,2.4fr)_auto] lg:tw-items-start lg:tw-gap-x-5">
        <DropForgePayArtistAmountField
          locale={locale}
          loadingLabel={loadingLabel}
          payArtistAmountEth={payArtistAmountEth}
          onPayArtistAmountChange={onPayArtistAmountChange}
          isMintStatPending={isMintStatPending}
          displayState={displayState}
        />
        <DropForgePayArtistAddressField
          locale={locale}
          loadingLabel={loadingLabel}
          payArtistAddressInput={payArtistAddressInput}
          payArtistAddressLoading={payArtistAddressLoading}
          payArtistAddressError={payArtistAddressError}
          onPayArtistResolvedAddressChange={onPayArtistResolvedAddressChange}
          onPayArtistAddressLoadingChange={onPayArtistAddressLoadingChange}
          onPayArtistAddressEnsErrorChange={onPayArtistAddressEnsErrorChange}
          isMintStatPending={isMintStatPending}
          displayState={displayState}
        />
        <DropForgePayArtistActionButton
          disabled={isButtonDisabled}
          pending={payArtistWritePending}
          onClick={() => runPayArtistWrite(payArtistActionName)}
        />
      </div>
    </div>
  );
}
