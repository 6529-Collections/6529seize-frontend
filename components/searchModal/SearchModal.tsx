"use client";

import {
  faSearch,
  faSquareXmark,
  faTimesCircle,
} from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { Description } from "@headlessui/react";
import { useId, useRef, useState } from "react";
import { Tooltip } from "react-tooltip";
import MobileWrapperDialog from "@/components/mobile-wrapper-dialog/MobileWrapperDialog";
import Button from "@/components/utils/button/Button";
import CommonInput from "@/components/utils/input/CommonInput";
import { formatAddress } from "@/helpers/Helpers";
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

  const closeModal = () => {
    props.setShow(false);
  };

  function addSearchWallet(): void {
    const normalizedSearchValue = searchValue.trim();
    if (!normalizedSearchValue) return;
    if (
      !props.searchWallets.some(
        (wallet) =>
          wallet.toLocaleLowerCase(locale) ===
          normalizedSearchValue.toLocaleLowerCase(locale)
      )
    ) {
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
      <div className="tw-px-4 sm:tw-px-6">
        <Description className="tw-mb-4 tw-mt-1 tw-text-sm tw-leading-5 tw-text-iron-400">
          {t(locale, "identityFilter.description")}
        </Description>
        <form
          className={`tw-mb-3 tw-flex tw-flex-wrap tw-items-center tw-justify-end tw-gap-2 ${
            invalidWalletAdded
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
              ref={inputRef}
              size="sm"
              value={searchValue}
              onChange={(value) => {
                setSearchValue(value ?? "");
                setAnnounceDuplicate(false);
              }}
              placeholder={t(locale, "identityFilter.placeholder")}
              aria-invalid={invalidWalletAdded || undefined}
              aria-describedby={announceDuplicate ? errorId : undefined}
            />
          </div>
          <Button
            variant={invalidWalletAdded ? "destructiveOutline" : "secondary"}
            type="submit"
            aria-label={t(locale, "identityFilter.addAriaLabel")}
            disabled={!searchValue.trim()}
          >
            {t(locale, "identityFilter.add")}
          </Button>
        </form>
        {announceDuplicate && (
          <p
            id={errorId}
            role="alert"
            className={
              invalidWalletAdded
                ? "-tw-mt-1 tw-mb-3 tw-text-sm tw-text-error"
                : "tw-sr-only"
            }
          >
            {t(locale, "identityFilter.duplicate")}
          </p>
        )}
        {props.searchWallets.length > 0 ? (
          <>
            <p className="tw-mb-2 tw-mt-0 tw-text-xs tw-font-medium tw-uppercase tw-tracking-wide tw-text-iron-400">
              {t(
                locale,
                props.searchWallets.length === 1
                  ? "identityFilter.selected.one"
                  : "identityFilter.selected.other",
                { count: formatInteger(locale, props.searchWallets.length) }
              )}
            </p>
            <ul role="list" className="tw-m-0 tw-list-none tw-space-y-1 tw-p-0">
              {props.searchWallets.map((w) => (
                <li
                  key={w}
                  className="tw-flex tw-items-center tw-gap-1 tw-rounded-lg tw-bg-iron-900 tw-px-2 tw-py-1 tw-text-sm tw-text-iron-100"
                >
                  <Button
                    variant="ghost"
                    size={null}
                    className="tw-size-8 tw-shrink-0 tw-p-0"
                    aria-label={t(locale, "identityFilter.remove", {
                      identity: w,
                    })}
                    onClick={() => props.removeSearchWallet(w)}
                    data-tooltip-id={`remove-wallet-${w}`}
                  >
                    <FontAwesomeIcon icon={faSquareXmark} />
                  </Button>
                  <Tooltip
                    id={`remove-wallet-${w}`}
                    place="top"
                    delayShow={250}
                    style={{
                      backgroundColor: "#1F2937",
                      color: "white",
                      padding: "4px 8px",
                    }}
                  >
                    {t(locale, "identityFilter.removeTooltip")}
                  </Tooltip>
                  <span className="tw-min-w-0 tw-break-all">{w}</span>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <div className="tw-text-sm tw-text-iron-400">
            {t(locale, "identityFilter.empty")}
          </div>
        )}
        <div className="tw-mt-4 tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-3">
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
            className={`tw-inline-flex tw-items-stretch tw-py-1 ${
              isDark ? "tw-mr-0" : "tw-mr-2"
            }`}
            key={sw}
          >
            <>
              <button
                className={`tw-inline-flex tw-w-[30px] tw-items-center tw-justify-center tw-rounded-l-[5px] tw-border-0 tw-border-r tw-border-solid tw-border-[#999] tw-bg-[#333] tw-px-[5px] tw-py-[3px] tw-text-inherit tw-no-underline tw-transition hover:tw-bg-iron-500 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-400 ${
                  isDark
                    ? "tw-border-white/15 tw-bg-white/[0.08] tw-text-iron-300 hover:tw-bg-white/[0.14] hover:tw-text-white"
                    : ""
                }`}
                aria-label={`Remove ${sw} from search`}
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
                Clear
              </Tooltip>
            </>
            <span
              className={`tw-mr-2 tw-inline-flex tw-items-center tw-rounded-r-[5px] tw-bg-[#333] tw-px-2.5 tw-py-[5px] ${
                isDark ? "tw-mr-0 tw-bg-white/[0.08] tw-text-iron-100" : ""
              }`}
            >
              {sw.endsWith(".eth") ? sw : formatAddress(sw)}
            </span>
          </span>
        ))}
      {hasSearchWallets && (
        <>
          <button
            aria-label="Clear all search wallets"
            onClick={() => setSearchWallets([])}
            className={`tw-mr-2.5 tw-inline-flex tw-size-9 tw-items-center tw-justify-center tw-border-0 tw-bg-transparent tw-p-0 tw-text-inherit tw-transition hover:tw-text-iron-200 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-400 ${
              isDark ? "tw-mr-0 tw-rounded-full" : ""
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
            Clear All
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
