import { MagnifyingGlassIcon } from "@heroicons/react/24/outline";
import type { KeyboardEvent, RefObject } from "react";
import type { MessageLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import { formatInteger } from "@/i18n/format";
import {
  MIN_SEARCH_LENGTH,
  HEADER_SEARCH_RESULTS_LISTBOX_ID,
  STATE,
} from "./constants";
const HEADER_SEARCH_INPUT_DESCRIPTION_ID = "header-search-input-description";
export default function HeaderSearchInput({
  locale,
  inputRef,
  searchValue,
  derivedState,
  onChange,
  onClear,
  onKeyDown,
}: {
  readonly locale: MessageLocale;
  readonly inputRef: RefObject<HTMLInputElement | null>;
  readonly searchValue: string;
  readonly derivedState: STATE;
  readonly onChange: (query: string) => void;
  readonly onClear: () => void;
  readonly onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void;
}) {
  const formattedInputMinLength = formatInteger(locale, MIN_SEARCH_LENGTH);
  return (
    <div className="tw-flex tw-min-h-11 tw-items-center tw-gap-2 tw-rounded-lg tw-bg-iron-900 tw-pl-3.5 tw-pr-2.5 tw-ring-1 tw-ring-inset tw-ring-iron-500 focus-within:tw-outline focus-within:tw-outline-2 focus-within:-tw-outline-offset-2 focus-within:tw-outline-primary-300">
      <MagnifyingGlassIcon
        className="tw-pointer-events-none tw-size-5 tw-shrink-0 tw-text-iron-400"
        aria-hidden="true"
      />
      <label className="tw-sr-only" htmlFor="header-search-input">
        {t(locale, "headerSearch.inputLabel")}
      </label>
      <p id={HEADER_SEARCH_INPUT_DESCRIPTION_ID} className="tw-sr-only">
        {t(locale, "headerSearch.inputDescription.site", {
          minLength: formattedInputMinLength,
        })}
      </p>
      <input
        id="header-search-input"
        ref={inputRef}
        type="text"
        role="combobox"
        aria-autocomplete="list"
        aria-controls={
          derivedState === STATE.SUCCESS
            ? HEADER_SEARCH_RESULTS_LISTBOX_ID
            : undefined
        }
        aria-expanded={derivedState === STATE.SUCCESS}
        aria-describedby={HEADER_SEARCH_INPUT_DESCRIPTION_ID}
        autoComplete="off"
        value={searchValue}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => onKeyDown(event)}
        className="tw-min-h-11 tw-min-w-0 tw-flex-1 tw-border-0 tw-bg-transparent tw-p-0 tw-text-base tw-font-normal tw-text-iron-50 tw-caret-primary-300 placeholder:tw-text-iron-400 focus:tw-outline-none focus:tw-ring-0 sm:tw-text-sm"
        placeholder={t(locale, "headerSearch.placeholder.site")}
      />
      {searchValue.length > 0 && (
        <button
          type="button"
          onClick={onClear}
          aria-label={t(locale, "headerSearch.clear")}
          className="tw-my-1.5 tw-flex tw-min-h-7 tw-max-w-[45%] tw-items-center tw-justify-center tw-break-words tw-rounded-full tw-border tw-border-solid tw-border-iron-500 tw-bg-iron-900 tw-px-2.5 tw-text-xs tw-font-medium tw-text-iron-300 hover:tw-bg-iron-800 hover:tw-text-iron-100 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-300"
        >
          {t(locale, "headerSearch.clearShort")}
        </button>
      )}
    </div>
  );
}
