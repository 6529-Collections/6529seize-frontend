import "@/i18n/namespaces/nextgen-gallery";
import "@/i18n/namespaces/nextgen-actions";
import { getDropdownTriggerClasses } from "@/components/utils/select/dropdown/dropdownTriggerStyles";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { useId } from "react";
import { Tooltip } from "react-tooltip";
import { useEnsName } from "wagmi";
import { useSeizeConnectContext } from "@/components/auth/SeizeConnectContext";
import { faInfoCircle } from "@fortawesome/free-solid-svg-icons";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useIdentityMovePhase } from "@/hooks/useIdentityMovePhase";
import { t } from "@/i18n/messages";

export const MINT_INPUT_CLASSNAME =
  "tw-min-h-11 tw-w-full tw-rounded-lg tw-border tw-border-solid tw-border-white/10 tw-bg-black/20 tw-px-3 tw-py-2 tw-text-base tw-text-white tw-[color-scheme:dark] placeholder:tw-text-iron-500 focus:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400 disabled:tw-cursor-not-allowed disabled:tw-bg-black/10 disabled:tw-text-iron-500";

export const MINT_SELECT_CLASSNAME = `${getDropdownTriggerClasses({ variant: "form", metrics: { minHeight: 44, x: 12, y: 8, text: "base" } })} tw-w-full tw-[color-scheme:dark]`;

export function MintInfoTooltip(
  props: Readonly<{ id: string; label: string; content: string }>
) {
  return (
    <>
      <button
        type="button"
        aria-label={props.label}
        data-tooltip-id={props.id}
        className="tw-inline-flex tw-h-8 tw-w-8 tw-cursor-help tw-items-center tw-justify-center tw-rounded-md tw-border-0 tw-bg-transparent tw-p-0 tw-text-iron-400 tw-transition hover:tw-text-white focus:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400"
      >
        <FontAwesomeIcon
          className="tw-h-4 tw-w-4"
          icon={faInfoCircle}
          aria-hidden="true"
        />
      </button>
      <Tooltip
        id={props.id}
        content={props.content}
        place="top"
        className="!tw-bg-iron-800 !tw-px-2 !tw-py-1 !tw-text-white"
      />
    </>
  );
}

function NextGenMintAddressOption(props: Readonly<{ address: string }>) {
  const ens = useEnsName({
    address: props.address as `0x${string}`,
    chainId: 1,
  });

  return (
    <option value={props.address}>
      {ens.data ? `${ens.data} - ${props.address}` : props.address}
    </option>
  );
}

export function NextGenMintingFor(
  props: Readonly<{
    title: string;
    delegators: string[];
    mintForAddress: string | undefined;
    setMintForAddress: (address: string) => void;
  }>
) {
  const account = useSeizeConnectContext();
  const locale = useBrowserLocale();
  const fieldId = useId();

  return (
    <div className="tw-grid tw-gap-2">
      <div className="tw-flex tw-items-center">
        <label
          htmlFor={fieldId}
          className="tw-text-sm tw-font-medium tw-text-iron-300"
        >
          {props.title}
        </label>
        <MintInfoTooltip
          id="mint-for-address-info"
          label={t(locale, "nextgenActions.mintForHelp", {
            title: props.title,
          })}
          content={t(locale, "nextgenActions.mintForHint")}
        />
      </div>
      <select
        id={fieldId}
        className={MINT_SELECT_CLASSNAME}
        value={props.mintForAddress}
        onChange={(e) => {
          props.setMintForAddress(e.currentTarget.value);
        }}
      >
        <option value="" disabled>
          {t(locale, "nextgenActions.selectAddress", { title: props.title })}
        </option>
        {account.address && (
          <NextGenMintAddressOption address={account.address} />
        )}
        {props.delegators.map((delegator) => (
          <NextGenMintAddressOption
            address={delegator}
            key={`delegator-${delegator}`}
          />
        ))}
      </select>
      <NextGenMintDelegationSource />
    </div>
  );
}

/**
 * The NextGen Minter contract reads NFTDelegation. Delegations moved to the
 * 6529 Network do not change who can mint for whom here.
 */
function NextGenMintDelegationSource() {
  const locale = useBrowserLocale();
  const phase = useIdentityMovePhase();
  if (phase === "none") {
    return null;
  }
  return (
    <p className="tw-m-0 tw-text-xs tw-leading-5 tw-text-iron-400">
      {t(locale, "identityMove.nextGenMint")}
    </p>
  );
}

export function NextGenMintErrors({
  errors,
  className = "tw-py-2",
}: Readonly<{
  errors: string[];
  className?: string;
}>) {
  const uiLocale = useBrowserLocale();

  return (
    <div
      role="alert"
      className={`${className} tw-rounded-lg tw-border tw-border-solid tw-border-error/40 tw-bg-error/10 tw-px-3 tw-text-sm`}
    >
      <p className="tw-mb-1 tw-font-semibold tw-text-white">
        {t(uiLocale, "nextgenGallery.errorUnableToMint")}
      </p>
      <div className="tw-flex tw-items-center">
        <ul className="tw-mb-0 tw-pl-5 tw-text-iron-200">
          {errors.map((error) => (
            <li key={`mint-error-${error.replaceAll(" ", "-")}`}>{error}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}
