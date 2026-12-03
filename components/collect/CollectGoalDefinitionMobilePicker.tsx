"use client";

import MobileWrapperDialog from "@/components/mobile-wrapper-dialog/MobileWrapperDialog";
import {
  Combobox,
  ComboboxInput,
  ComboboxOption,
  ComboboxOptions,
  Label,
} from "@headlessui/react";
import { CheckIcon, ChevronDownIcon } from "@heroicons/react/24/outline";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import { useId, useRef, useState, type ReactNode } from "react";
import {
  getDropdownTriggerClasses,
  DROPDOWN_OPTION_ACTIVE_CLASSES,
  DROPDOWN_SELECTED_OPTION_CLASSES,
  DROPDOWN_CHECKMARK_CLASSES,
} from "@/components/utils/select/dropdown/dropdownTriggerStyles";

type PickerOption<Id extends string> = {
  readonly id: Id;
  readonly label: string;
};

interface Props<Id extends string> {
  readonly label: string;
  readonly labelAction?: ReactNode;
  readonly placeholder: string;
  readonly locale: SupportedLocale;
  readonly value: string;
  readonly definitions: readonly PickerOption<Id>[];
  readonly disabled: boolean;
  readonly invalid: boolean;
  readonly errorId?: string | undefined;
  readonly searchable?: boolean | undefined;
  readonly onChange: (id: Id) => void;
}

export default function CollectGoalDefinitionMobilePicker<Id extends string>({
  label,
  labelAction,
  placeholder,
  locale,
  value,
  definitions,
  disabled,
  invalid,
  errorId,
  searchable = false,
  onChange,
}: Props<Id>) {
  const id = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState("");

  const selected = definitions.find((definition) => definition.id === value);
  const searchText = (text: string) =>
    text.normalize("NFKD").replace(/\p{M}/gu, "").toLocaleLowerCase(locale);
  const normalizedQuery = searchText(query.trim());
  const artistOptions = searchable
    ? definitions.filter((definition) =>
        searchText(definition.label).includes(normalizedQuery)
      )
    : [];
  const filtered = searchable ? artistOptions : definitions;
  const emptyMessage = t(
    locale,
    definitions.length === 0
      ? "collect.goal.noDefinitions"
      : "collect.goal.noMatches"
  );
  const useArtistCombobox = searchable && definitions.length > 0;

  const choose = (definition: PickerOption<Id>) => {
    onChange(definition.id);
    setQuery("");
    setIsOpen(false);
  };

  return (
    <>
      <div className="tw-min-w-0 tw-space-y-2">
        <div className="tw-flex tw-items-center tw-justify-between tw-gap-2">
          <span
            id={`${id}-label`}
            className="tw-block tw-text-xs tw-font-semibold tw-text-iron-300"
          >
            {label}
          </span>
          {labelAction}
        </div>
        <button
          ref={triggerRef}
          type="button"
          disabled={disabled}
          aria-labelledby={`${id}-label ${id}-value`}
          aria-describedby={invalid ? (errorId ?? `${id}-required`) : undefined}
          aria-haspopup="dialog"
          aria-expanded={isOpen && !disabled}
          onClick={() => {
            setQuery("");
            setIsOpen(true);
          }}
          className={`${getDropdownTriggerClasses({ variant: "form", metrics: { minHeight: 44, x: 12, y: 8, text: "sm" }, invalid })} tw-flex tw-w-full tw-items-center tw-justify-between tw-gap-3 tw-text-left`}
        >
          <span id={`${id}-value`} className="tw-min-w-0 tw-break-words">
            {selected?.label ?? placeholder}
          </span>
          <ChevronDownIcon
            aria-hidden="true"
            className="tw-size-4 tw-shrink-0 tw-text-iron-400"
          />
        </button>
        {invalid && !errorId && (
          <span id={`${id}-required`} className="tw-sr-only">
            {t(locale, "collect.goal.requiredDefinition")}
          </span>
        )}
      </div>
      <MobileWrapperDialog
        title={label}
        isOpen={isOpen && !disabled}
        onClose={() => {
          setQuery("");
          setIsOpen(false);
        }}
        onAfterLeave={() => {
          setIsOpen(false);
          triggerRef.current?.focus({ preventScroll: true });
        }}
        tall
        fixedHeight={searchable}
        showScrollbar={!searchable}
        focusTitleOnOpen
        headerClassName="tw-pb-4"
        surfaceClassName="tw-text-pretty tw-bg-iron-950"
      >
        <div className="tw-flex tw-min-h-0 tw-flex-1 tw-flex-col tw-px-4 sm:tw-px-6">
          {useArtistCombobox && (
            <Combobox
              value={selected ?? null}
              by="id"
              onChange={(definition) => {
                if (definition) choose(definition);
              }}
              virtual={{ options: artistOptions }}
              immediate
            >
              <div className="tw-flex tw-min-h-0 tw-flex-1 tw-flex-col">
                <Label className="tw-sr-only">
                  {t(locale, "collect.goal.searchArtist")}
                </Label>
                <ComboboxInput
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder={t(locale, "collect.goal.searchArtist")}
                  autoComplete="off"
                  className={`${getDropdownTriggerClasses({ variant: "form", metrics: { minHeight: 44, x: 12, y: 8, text: "sm" }, textInput: true })} tw-mb-3 tw-block tw-w-full tw-shrink-0 tw-text-iron-100 placeholder:tw-text-iron-500`}
                />
                {filtered.length === 0 && (
                  <output className="tw-block tw-py-4 tw-text-sm tw-text-iron-400">
                    {emptyMessage}
                  </output>
                )}
                {filtered.length > 0 && (
                  <ComboboxOptions
                    static
                    modal={false}
                    aria-label={label}
                    className="tw-min-h-0 tw-flex-1 tw-overflow-y-auto focus:tw-outline-none"
                  >
                    {({
                      option: definition,
                    }: {
                      readonly option: PickerOption<Id>;
                    }) => (
                      <ComboboxOption
                        value={definition}
                        className={`tw-flex tw-min-h-12 tw-w-full tw-cursor-pointer tw-items-center tw-justify-between tw-gap-3 tw-rounded-lg tw-px-3 tw-py-2 tw-text-sm tw-text-iron-100 ${DROPDOWN_OPTION_ACTIVE_CLASSES}`}
                      >
                        {({ selected: isSelected }) => (
                          <>
                            <span className="tw-min-w-0 tw-break-words">
                              {definition.label}
                            </span>
                            {isSelected && (
                              <CheckIcon
                                aria-hidden="true"
                                className={`tw-size-4 tw-shrink-0 ${DROPDOWN_CHECKMARK_CLASSES}`}
                              />
                            )}
                          </>
                        )}
                      </ComboboxOption>
                    )}
                  </ComboboxOptions>
                )}
              </div>
            </Combobox>
          )}
          {!useArtistCombobox && filtered.length === 0 && (
            <output className="tw-block tw-py-4 tw-text-sm tw-text-iron-400">
              {emptyMessage}
            </output>
          )}
          {!useArtistCombobox && filtered.length > 0 && (
            <fieldset className="tw-m-0 tw-min-w-0 tw-border-0 tw-p-0">
              <legend className="tw-sr-only">{label}</legend>
              <ul className="tw-m-0 tw-list-none tw-p-0">
                {filtered.map((definition) => (
                  <li key={definition.id}>
                    <label
                      className={`tw-relative tw-flex tw-min-h-12 tw-cursor-pointer tw-items-center tw-justify-between tw-gap-3 tw-rounded-lg tw-px-3 tw-py-2 tw-text-sm active:tw-bg-iron-800 ${DROPDOWN_OPTION_ACTIVE_CLASSES} ${definition.id === value ? DROPDOWN_SELECTED_OPTION_CLASSES : "tw-bg-transparent tw-text-iron-200"}`}
                    >
                      <input
                        type="radio"
                        name={`${id}-definition`}
                        value={definition.id}
                        checked={definition.id === value}
                        onClick={() => {
                          if (definition.id === value) choose(definition);
                        }}
                        onChange={() => choose(definition)}
                        className="tw-peer tw-sr-only"
                      />
                      <span className="tw-min-w-0 tw-break-words">
                        {definition.label}
                      </span>
                      {definition.id === value && (
                        <CheckIcon
                          aria-hidden="true"
                          className={`tw-size-4 tw-shrink-0 ${DROPDOWN_CHECKMARK_CLASSES}`}
                        />
                      )}
                      <span
                        aria-hidden="true"
                        className="tw-pointer-events-none tw-absolute tw-inset-0 tw-rounded-lg peer-focus-visible:tw-outline peer-focus-visible:tw-outline-2 peer-focus-visible:tw-outline-offset-2 peer-focus-visible:tw-outline-primary-400"
                      />
                    </label>
                  </li>
                ))}
              </ul>
            </fieldset>
          )}
        </div>
      </MobileWrapperDialog>
    </>
  );
}
