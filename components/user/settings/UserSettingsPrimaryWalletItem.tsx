"use client";

import {
  DROPDOWN_CHECKMARK_CLASSES,
  DROPDOWN_SELECTED_OPTION_CLASSES,
  DROPDOWN_OPTION_ACTIVE_CLASSES,
} from "@/components/utils/select/dropdown/dropdownTriggerStyles";
import { formatNumber } from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/profile-setup";
import { areEqualAddresses } from "@/helpers/Helpers";
import type { ApiWallet } from "@/generated/models/ApiWallet";

export default function UserSettingsPrimaryWalletItem({
  locale,
  wallet,
  selected,
  onSelect,
}: {
  readonly locale: SupportedLocale;
  readonly wallet: ApiWallet;
  readonly selected: string;
  readonly onSelect: (wallet: string) => void;
}) {
  const isActive = areEqualAddresses(wallet.wallet, selected);
  return (
    <li>
      <button
        type="button"
        aria-pressed={isActive}
        onClick={() => onSelect(wallet.wallet)}
        className={`tw-flex tw-min-h-11 tw-w-full tw-cursor-pointer tw-select-none tw-items-center tw-justify-between tw-rounded-lg tw-border-0 tw-p-2.5 tw-text-left tw-transition-colors tw-duration-150 focus:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-inset focus-visible:tw-ring-primary-400 ${DROPDOWN_OPTION_ACTIVE_CLASSES} ${isActive ? DROPDOWN_SELECTED_OPTION_CLASSES : "tw-bg-transparent tw-text-iron-200"}`}
      >
        <span className="tw-min-w-0 tw-break-all tw-text-sm tw-font-medium">
          {t(locale, "profileSetup.walletOption", {
            wallet: wallet.display || wallet.wallet,
            tdh: formatNumber(
              locale,
              wallet.tdh > 0 ? Math.floor(wallet.tdh) : 0
            ),
          })}
        </span>
        {isActive && (
          <svg
            className={`tw-ml-2 tw-h-5 tw-w-5 tw-shrink-0 ${DROPDOWN_CHECKMARK_CLASSES} tw-transition tw-duration-300 tw-ease-out`}
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <path
              d="M20 6L9 17L4 12"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        )}
      </button>
    </li>
  );
}
