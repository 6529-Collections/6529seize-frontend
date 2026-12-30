import {
  getDropdownTriggerClasses,
  DROPDOWN_OPTION_ACTIVE_CLASSES,
  DROPDOWN_LISTBOX_FOCUS_CLASSES,
  DROPDOWN_CHEVRON_CLASSES,
  DROPDOWN_CHECKMARK_CLASSES,
} from "@/components/utils/select/dropdown/dropdownTriggerStyles";
import {
  Label,
  Listbox,
  ListboxButton,
  ListboxOption,
  ListboxOptions,
} from "@headlessui/react";
import { CheckIcon, ChevronDownIcon } from "@heroicons/react/24/outline";
import type { SupportedLocale } from "@/i18n/locales";
import "@/i18n/namespaces/collect";
import { t } from "@/i18n/messages";
import { useId, type ReactNode } from "react";
import useIsMobileLayoutViewport from "@/hooks/useIsMobileLayoutViewport";
import CollectGoalDefinitionMobilePicker from "./CollectGoalDefinitionMobilePicker";
import type { CollectCollection } from "./collect.types";

interface Props {
  readonly collection: CollectCollection;
  readonly labelAction?: ReactNode;
  readonly locale: SupportedLocale;
  readonly onCollectionChange: (collection: CollectCollection) => void;
}
const COLLECTIONS = ["memes", "gradients", "pebbles"] as const;
export default function CollectCollectionSelector({
  collection,
  locale,
  labelAction,
  onCollectionChange,
}: Props) {
  const id = useId();
  const mobile = useIsMobileLayoutViewport();
  const collectionLabel = t(locale, "collect.goal.collection");
  const options = COLLECTIONS.map((value) => ({
    id: value,
    label: t(locale, `collect.collection.${value}`),
  }));
  if (mobile) {
    return (
      <div className="tw-w-full tw-min-w-0 sm:tw-max-w-72">
        <CollectGoalDefinitionMobilePicker
          label={collectionLabel}
          labelAction={labelAction}
          placeholder={collectionLabel}
          locale={locale}
          value={collection}
          definitions={options}
          disabled={false}
          invalid={false}
          onChange={onCollectionChange}
        />
      </div>
    );
  }
  return (
    <div className="tw-w-full tw-min-w-0 tw-space-y-2 sm:tw-max-w-72">
      <Listbox value={collection} onChange={onCollectionChange}>
        <div className="tw-flex tw-items-center tw-justify-between tw-gap-2">
          <Label className="tw-block tw-text-xs tw-font-semibold tw-text-iron-300">
            {collectionLabel}
          </Label>
          {labelAction}
        </div>
        <ListboxButton
          aria-describedby={`${id}-collection-value`}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              event.currentTarget.click();
            }
          }}
          className={`${getDropdownTriggerClasses({ variant: "form", metrics: { minHeight: 44, x: 12, y: 8, text: "sm" } })} tw-flex tw-w-full tw-items-center tw-justify-between tw-gap-3 tw-text-left`}
        >
          <span id={`${id}-collection-value`}>
            {t(locale, `collect.collection.${collection}`)}
          </span>
          <ChevronDownIcon
            aria-hidden="true"
            className={DROPDOWN_CHEVRON_CLASSES}
          />
        </ListboxButton>
        <ListboxOptions
          anchor="bottom start"
          className={`${DROPDOWN_LISTBOX_FOCUS_CLASSES} tailwind-scope tw-z-50 tw-w-[var(--button-width)] tw-overflow-auto tw-rounded-lg tw-bg-iron-900 tw-p-1 tw-text-sm tw-text-iron-100 tw-shadow-lg tw-ring-1 tw-ring-white/10 [--anchor-gap:0.5rem] focus:tw-outline-none`}
        >
          {options.map(({ id: value, label }) => (
            <ListboxOption
              key={value}
              value={value}
              className={`tw-flex tw-min-h-11 tw-cursor-pointer tw-items-center tw-justify-between tw-gap-3 tw-rounded-md tw-px-3 tw-py-2 ${DROPDOWN_OPTION_ACTIVE_CLASSES}`}
            >
              {({ selected }) => (
                <>
                  <span>{label}</span>
                  {selected && (
                    <CheckIcon
                      aria-hidden="true"
                      className={`tw-size-4 tw-shrink-0 ${DROPDOWN_CHECKMARK_CLASSES}`}
                    />
                  )}
                </>
              )}
            </ListboxOption>
          ))}
        </ListboxOptions>
      </Listbox>
    </div>
  );
}
