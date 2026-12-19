"use client";

import { AnimatePresence, motion, useAnimate } from "framer-motion";
import { useEffect, useRef } from "react";
import { areEqualAddresses } from "@/helpers/Helpers";
import { useDropdownDisclosure } from "@/components/utils/select/dropdown/useDropdownDisclosure";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/profile-setup";
import UserSettingsPrimaryWalletItem from "./UserSettingsPrimaryWalletItem";
import type { ApiWallet } from "@/generated/models/ApiWallet";

export default function UserSettingsPrimaryWallet({
  wallets,
  selected,
  onSelect,
}: {
  readonly wallets: ApiWallet[];
  readonly selected: string;
  readonly onSelect: (wallet: string) => void;
}) {
  const optionsRef = useRef<HTMLUListElement>(null);
  const {
    isOpen,
    setIsOpen,
    closeAndFocus,
    labelId,
    valueId,
    rootProps,
    triggerProps,
    optionsProps,
  } = useDropdownDisclosure(optionsRef);
  const [iconScope, animateIcon] = useAnimate();
  const toggleOpen = () => setIsOpen((open) => !open);
  useEffect(() => {
    if (isOpen) {
      animateIcon(iconScope.current, { rotate: 0 });
    } else {
      animateIcon(iconScope.current, { rotate: -90 });
    }
  });
  const locale = useBrowserLocale();
  const selectedWallet = wallets.find((w) =>
    areEqualAddresses(w.wallet, selected)
  );
  const title = selectedWallet
    ? selectedWallet.display || selectedWallet.wallet
    : t(locale, "profileSetup.selectWallet");
  const selectWallet = (wallet: string) => {
    onSelect(wallet);
    closeAndFocus();
  };

  return (
    <div className="tw-relative tw-mt-6 tw-max-w-full" {...rootProps}>
      <span
        id={labelId}
        className="tw-block tw-text-sm tw-font-semibold tw-leading-5 tw-text-iron-300"
      >
        {t(locale, "profileSetup.primaryWallet")}
      </span>
      <div className="tw-relative tw-mt-2">
        <button
          type="button"
          {...triggerProps}
          onClick={toggleOpen}
          className="tw-form-input tw-block tw-w-full tw-rounded-lg tw-border-0 tw-bg-iron-900 tw-px-3 tw-py-3 tw-text-left tw-text-base tw-font-normal tw-text-iron-50 tw-caret-primary-400 tw-shadow-sm tw-ring-1 tw-ring-inset tw-ring-iron-700 tw-transition tw-duration-300 tw-ease-out placeholder:tw-text-iron-400 hover:tw-ring-iron-600 focus:tw-outline-none focus:tw-ring-1 focus:tw-ring-inset focus:tw-ring-primary-400 sm:tw-leading-6"
        >
          <span
            id={valueId}
            className="tw-block tw-break-all tw-pr-6 tw-text-iron-50"
          >
            {title}
          </span>
        </button>
        <div className="tw-pointer-events-none tw-absolute tw-inset-y-0 tw-right-0 tw-flex tw-items-center tw-pr-3">
          <svg
            aria-hidden="true"
            ref={iconScope}
            className="tw-h-5 tw-w-5 tw-text-white"
            viewBox="0 0 24 24"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <path
              d="M6 9L12 15L18 9"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>
      </div>

      <div inert={!isOpen}>
        <AnimatePresence mode="wait" initial={false}>
          {isOpen && (
            <motion.div
              className="tw-absolute tw-right-0 tw-z-10 tw-mt-1 tw-w-full tw-origin-top-right tw-rounded-lg tw-bg-iron-800 tw-shadow-xl tw-ring-1 tw-ring-black tw-ring-opacity-5"
              initial={{ opacity: 0, y: -20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              transition={{ duration: 0.2 }}
            >
              <div className="tw-absolute tw-z-10 tw-mt-1 tw-w-full tw-max-w-full tw-overflow-hidden tw-rounded-md tw-bg-iron-800 tw-shadow-2xl tw-ring-1 tw-ring-white/10">
                <div className="tw-flow-root tw-max-h-[calc(240px+_-5vh)] tw-overflow-y-auto tw-overflow-x-hidden tw-py-1">
                  <ul
                    ref={optionsRef}
                    {...optionsProps}
                    className="tw-mx-0 tw-mb-0 tw-flex tw-list-none tw-flex-col tw-px-2"
                  >
                    {wallets.map((wallet) => (
                      <UserSettingsPrimaryWalletItem
                        key={wallet.wallet}
                        locale={locale}
                        wallet={wallet}
                        selected={selected}
                        onSelect={selectWallet}
                      />
                    ))}
                  </ul>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
