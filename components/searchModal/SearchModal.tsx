"use client";

import { selectCountKey } from "@/i18n/count-key";
import { faSearch, faTimesCircle } from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { Description } from "@headlessui/react";
import { XMarkIcon } from "@heroicons/react/24/outline";
import { useId, useRef, useState } from "react";
import { Tooltip } from "react-tooltip";
import MobileWrapperDialog from "@/components/mobile-wrapper-dialog/MobileWrapperDialog";
import Button from "@/components/utils/button/Button";
import IconButton from "@/components/utils/button/IconButton";
import CommonInput from "@/components/utils/input/CommonInput";
import DropActionTooltip from "@/components/waves/drops/DropActionTooltip";
import { formatAddress, isValidEthAddress } from "@/helpers/addressFormatting";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatInteger } from "@/i18n/format";
import { t } from "@/i18n/messages";

interface Props {
  show: boolean;
  setShow(show: boolean): void;
  searchWallets: string[];
  addSearchWallet(wallet: string): void;
  removeSearchWallet(wallet: string): void;
  clearSearchWallets(): void;
}

function getEmptySearchButtonClass(isDark: boolean): string {
  if (isDark) {
    return "tw-border-white/10 tw-bg-white/[0.04] tw-text-iron-300 hover:tw-border-white/20 hover:tw-bg-white/[0.08] hover:tw-text-white";
  }

  return "tw-border-iron-800 tw-bg-iron-900 tw-text-iron-400 hover:tw-border-iron-700 hover:tw-bg-iron-800 hover:tw-text-iron-100";
}

function SearchModal(props: Readonly<Props>) {
  const [invalidWalletAdded, setInvalidWalletAdded] = useState(false);
  const [announceDuplicate, setAnnounceDuplicate] = useState(false);
  const [searchValue, setSearchValue] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const inputId = useId();
  const errorId = `${inputId}-error`;
  const locale = useBrowserLocale();
  const normalizedSearchValue = searchValue.trim();
  const searchIdentity = normalizedSearchValue.toLocaleLowerCase(locale);
  const isAlreadySelected = props.searchWallets.some(
    (wallet) => wallet.toLocaleLowerCase(locale) === searchIdentity
  );
  const showDuplicateFeedback = announceDuplicate && isAlreadySelected;
  const showDuplicateCue = invalidWalletAdded && showDuplicateFeedback;

  const closeModal = () => {
    props.setShow(false);
  };

  function addSearchWallet(): void {
    if (!normalizedSearchValue) return;
    if (!isAlreadySelected) {
      props.addSearchWallet(normalizedSearchValue);
      setSearchValue("");
      setAnnounceDuplicate(false);
    } else {
      setAnnounceDuplicate(true);
      setInvalidWalletAdded(true);
      setTimeout(() => {
        setInvalidWalletAdded(false);
      }, 200);
    }
  }

  return (
    <MobileWrapperDialog
      isOpen={props.show}
      onClose={closeModal}
      title={t(locale, "identityFilter.title")}
      headerVariant="minimal"
      titleClassName="tw-leading-6"
      initialFocusRef={inputRef}
      tabletModal
      fitVisualViewport
      closeOnBackdropClick
      showCloseButton={false}
      enableDragToClose={false}
      zIndexClassName="tw-z-[1055]"
    >
      <div className="tw-flex tw-flex-col tw-gap-[21px] tw-px-4 tw-pt-2 sm:tw-px-6">
        <Description className="tw-m-0 tw-text-sm tw-leading-5 tw-text-iron-400">
          {t(locale, "identityFilter.description")}
        </Description>
        <div className="tw-flex tw-flex-col tw-gap-2">
          <form
            className={`tw-flex tw-flex-wrap tw-items-center tw-justify-end tw-gap-2 ${
              showDuplicateCue
                ? "motion-safe:tw-animate-[shake_200ms_ease-in-out]"
                : ""
            }`}
            onSubmit={(event) => {
              event.preventDefault();
              addSearchWallet();
            }}
          >
            <div className="tw-min-w-0 tw-grow tw-basis-64">
              <label className="tw-sr-only" htmlFor={inputId}>
                {t(locale, "identityFilter.inputLabel")}
              </label>
              <CommonInput
                id={inputId}
                dir="auto"
                ref={inputRef}
                size="sm"
                value={searchValue}
                onChange={(value) => {
                  setSearchValue(value ?? "");
                  setAnnounceDuplicate(false);
                }}
                placeholder={t(locale, "identityFilter.placeholder")}
                aria-invalid={showDuplicateCue || undefined}
                aria-describedby={showDuplicateFeedback ? errorId : undefined}
              />
            </div>
            <Button
              variant={showDuplicateCue ? "destructiveOutline" : "secondary"}
              type="submit"
              aria-label={t(locale, "identityFilter.addAriaLabel")}
              disabled={!normalizedSearchValue}
            >
              {t(locale, "identityFilter.add")}
            </Button>
          </form>
          {showDuplicateFeedback && (
            <p
              id={errorId}
              role="alert"
              className={
                showDuplicateCue
                  ? "tw-m-0 tw-text-sm tw-text-error"
                  : "tw-sr-only"
              }
            >
              {t(locale, "identityFilter.duplicate")}
            </p>
          )}
        </div>
        {props.searchWallets.length > 0 ? (
          <div className="tw-flex tw-flex-col tw-gap-[13px]">
            <p className="tw-m-0 tw-text-xs tw-font-medium tw-uppercase tw-tracking-wide tw-text-iron-400">
              {t(
                locale,
                selectCountKey(locale, props.searchWallets.length, {
                  one: "identityFilter.selected.one",
                  other: "identityFilter.selected.other",
                }),
                { count: formatInteger(locale, props.searchWallets.length) }
              )}
            </p>
            <ul role="list" className="tw-m-0 tw-list-none tw-space-y-2 tw-p-0">
              {props.searchWallets.map((w) => (
                <li
                  key={w}
                  className="tw-flex tw-items-center tw-gap-2 tw-rounded-lg tw-bg-iron-900 tw-py-1 tw-pe-1 tw-ps-3 tw-text-sm tw-text-iron-100"
                >
                  <bdi
                    dir={isValidEthAddress(w) ? "ltr" : "auto"}
                    className="tw-min-w-0 tw-flex-1 tw-break-all"
                  >
                    {w}
                  </bdi>
                  <DropActionTooltip
                    content={t(locale, "identityFilter.removeTooltip")}
                  >
                    <IconButton
                      size={32}
                      aria-label={t(locale, "identityFilter.remove", {
                        identity: w,
                      })}
                      onClick={() => props.removeSearchWallet(w)}
                    >
                      <XMarkIcon className="tw-size-4" aria-hidden="true" />
                    </IconButton>
                  </DropActionTooltip>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <div className="tw-text-sm tw-text-iron-400">
            {t(locale, "identityFilter.empty")}
          </div>
        )}
        <div className="tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-[13px]">
          <Button
            variant="secondary"
            disabled={props.searchWallets.length === 0}
            onClick={props.clearSearchWallets}
          >
            {t(locale, "identityFilter.clearAll")}
          </Button>
          <Button onClick={closeModal}>
            {t(locale, "identityFilter.apply")}
          </Button>
        </div>
      </div>
    </MobileWrapperDialog>
  );
}

export function SearchWalletsDisplay(
  props: Readonly<{
    searchWallets: string[];
    setSearchWallets(wallets: string[]): void;
    setShowSearchModal(show: boolean): void;
    variant?: "default" | "dark";
  }>
) {
  const { searchWallets, setSearchWallets, setShowSearchModal, variant } =
    props;
  const locale = useBrowserLocale();
  const isDark = variant === "dark";
  const hasSearchWallets = searchWallets.length > 0;
  const searchButtonClass = hasSearchWallets
    ? "hover:tw-text-primary-200 tw-border-primary-500/30 tw-bg-primary-500/10 tw-text-primary-300 hover:tw-border-primary-500/50 hover:tw-bg-primary-500/20"
    : getEmptySearchButtonClass(isDark);

  return (
    <span
      className={`tailwind-scope tw-inline-flex tw-flex-wrap tw-items-center tw-justify-end ${
        isDark ? "tw-gap-2" : "tw-gap-0"
      }`}
    >
      {hasSearchWallets &&
        searchWallets.map((sw) => (
          <span
            className={`tw-inline-flex tw-max-w-full tw-items-stretch tw-py-1 ${
              isDark ? "tw-me-0" : "tw-me-2"
            }`}
            key={sw}
          >
            <>
              <button
                className={`tw-inline-flex tw-w-[30px] tw-shrink-0 tw-items-center tw-justify-center tw-rounded-s-[5px] tw-border-0 tw-border-e tw-border-solid tw-border-[#999] tw-bg-[#333] tw-px-[5px] tw-py-[3px] tw-text-inherit tw-no-underline tw-transition hover:tw-bg-iron-500 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-400 ${
                  isDark
                    ? "tw-border-white/15 tw-bg-white/[0.08] tw-text-iron-300 hover:tw-bg-white/[0.14] hover:tw-text-white"
                    : ""
                }`}
                aria-label={t(locale, "identityFilter.removeFromSearch", {
                  identity: sw,
                })}
                onClick={() =>
                  setSearchWallets(searchWallets.filter((s) => s !== sw))
                }
                data-tooltip-id={`clear-wallet-display-${sw}`}
                type="button"
              >
                x
              </button>
              <Tooltip
                id={`clear-wallet-display-${sw}`}
                place="top"
                delayShow={250}
                style={{
                  backgroundColor: "#f8f9fa",
                  color: "#212529",
                  padding: "4px 8px",
                }}
              >
                {t(locale, "identityFilter.removeTooltip")}
              </Tooltip>
            </>
            <span
              className={`tw-me-2 tw-inline-flex tw-min-w-0 tw-items-center tw-break-all tw-rounded-e-[5px] tw-bg-[#333] tw-px-2.5 tw-py-[5px] ${
                isDark ? "tw-me-0 tw-bg-white/[0.08] tw-text-iron-100" : ""
              }`}
            >
              <bdi dir={isValidEthAddress(sw) ? "ltr" : "auto"}>
                {formatAddress(sw)}
              </bdi>
            </span>
          </span>
        ))}
      {hasSearchWallets && (
        <>
          <button
            aria-label={t(locale, "identityFilter.clearSearch")}
            onClick={() => setSearchWallets([])}
            className={`tw-me-2.5 tw-inline-flex tw-size-9 tw-items-center tw-justify-center tw-border-0 tw-bg-transparent tw-p-0 tw-text-inherit tw-transition hover:tw-text-iron-200 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-400 ${
              isDark ? "tw-me-0 tw-rounded-full" : ""
            }`}
            data-tooltip-id="clear-all-display"
            type="button"
          >
            <FontAwesomeIcon icon={faTimesCircle} />
          </button>
          <Tooltip
            id="clear-all-display"
            place="top"
            delayShow={250}
            style={{
              backgroundColor: "#f8f9fa",
              color: "#212529",
              padding: "4px 8px",
            }}
          >
            {t(locale, "identityFilter.clearAllTooltip")}
          </Tooltip>
        </>
      )}
      <button
        aria-label={t(locale, "identityFilter.open")}
        onClick={() => setShowSearchModal(true)}
        className={`tw-inline-flex tw-size-9 tw-items-center tw-justify-center tw-rounded-full tw-border tw-border-solid tw-p-0 tw-transition-colors focus:tw-outline-none focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-400 ${
          searchButtonClass
        }`}
        type="button"
      >
        <FontAwesomeIcon
          className={isDark ? "tw-size-3.5" : "tw-size-4"}
          style={{
            color: "currentColor",
          }}
          icon={faSearch}
        ></FontAwesomeIcon>
      </button>
    </span>
  );
}

export function SearchModalDisplay(
  props: Readonly<{
    show: boolean;
    setShow(show: boolean): void;
    searchWallets: string[];
    setSearchWallets(wallets: string[]): void;
  }>
) {
  const { show, setShow, searchWallets, setSearchWallets } = props;

  return (
    <SearchModal
      show={show}
      searchWallets={searchWallets}
      setShow={setShow}
      addSearchWallet={function (newW: string) {
        setSearchWallets([...searchWallets, newW]);
      }}
      removeSearchWallet={function (removeW: string) {
        setSearchWallets([...searchWallets].filter((sw) => sw !== removeW));
      }}
      clearSearchWallets={function () {
        setSearchWallets([]);
      }}
    />
  );
}
