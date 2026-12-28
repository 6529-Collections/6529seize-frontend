"use client";

import {
  DROPDOWN_CHECKMARK_CLASSES,
  DROPDOWN_LISTBOX_FOCUS_CLASSES,
  DROPDOWN_OPTION_SURFACE_CLASSES,
  DROPDOWN_PANEL_SURFACE_CLASSES,
} from "@/components/utils/select/dropdown/dropdownTriggerStyles";
import { setLanguagePreference } from "@/hooks/useLanguagePreference";
import { compareLocalized } from "@/i18n/format";
import { MESSAGE_LOCALES } from "@/i18n/locales";
import { textDirection } from "@/i18n/direction";
import { getMessageLocale, t } from "@/i18n/messages";
import {
  Listbox,
  ListboxButton,
  ListboxOption,
  ListboxOptions,
} from "@headlessui/react";
import { CheckIcon, GlobeAltIcon } from "@heroicons/react/24/outline";
import clsx from "clsx";
import { Fragment, useLayoutEffect, useRef } from "react";
import LanguageFlag from "./LanguageFlag";
import {
  autonyms,
  useLanguageControl,
  type LanguageSelectorProps,
} from "./useLanguageControl";

// Keep names in the same place when the reader changes the interface language.
// Sort a copy so the registry keeps its language matching priority.
const languages = [...MESSAGE_LOCALES];
languages.sort((left, right) =>
  compareLocalized("en-US", autonyms[left], autonyms[right])
);

// Group adjacent scripts without reordering names or inserting listbox items.
const scripts = languages.map((locale) => {
  if (typeof Intl.Locale !== "function") return undefined;
  const script = new Intl.Locale(locale).maximize().script;
  return script === "Hans" || script === "Hant" ? "Hani" : script;
});
const scriptStarts: ReadonlySet<string> = new Set(
  languages.filter(
    (_, index) => index > 0 && scripts[index] !== scripts[index - 1]
  )
);
const choices = ["auto", ...languages] as const;
type LanguageChoice = (typeof choices)[number];

function chooseLanguage(choice: LanguageChoice) {
  // Selecting a failed choice again notifies the loader even for the same
  // saved value. Retrying Automatic must not pin today's browser language.
  setLanguagePreference(choice === "auto" ? null : choice);
}

export default function LanguageSelector({
  openOnMount = false,
  inAppDrawer = false,
  ...props
}: LanguageSelectorProps & {
  readonly openOnMount?: boolean;
  readonly inAppDrawer?: boolean;
}) {
  const {
    locale,
    preference,
    load,
    automatic,
    automaticLanguage,
    triggerProps,
    content,
    status,
    containerClass,
  } = useLanguageControl(props);
  const button = useRef<HTMLButtonElement>(null);
  const opened = useRef(false);

  useLayoutEffect(() => {
    if (!openOnMount || opened.current || !button.current || props.disabled)
      return;
    opened.current = true;
    // Replacing the initial button resets focus to the document body.
    // Leave an intervening focus change alone, even if loading just finished.
    const doc = button.current.ownerDocument;
    if (doc.activeElement !== doc.body && doc.activeElement !== button.current)
      return;
    button.current.focus({ preventScroll: true });
    button.current.click();
  }, [openOnMount, props.disabled]);

  const requested = preference ?? "auto";
  // Automatic stays selected even when its browser language fails to load.
  // Only show a fixed language as active once its translations are ready.
  const selected = requested === "auto" ? "auto" : locale;
  const optionKey =
    load?.status === "failed" ? "common.retry" : "common.loading";

  return (
    <div className={containerClass}>
      <Listbox
        value={selected}
        onChange={chooseLanguage}
        disabled={props.disabled ?? false}
      >
        {/* Headless UI sets its own description on ListboxButton. Keep the
            selector's live status and Automatic hint on the native button. */}
        <ListboxButton as={Fragment}>
          <button
            {...triggerProps}
            ref={button}
            type="button"
            onKeyDown={(event) => {
              // Keep the list's opening key out of sidebar shortcuts.
              if (event.key === "ArrowDown") event.stopPropagation();
              if (event.key === "Enter") {
                event.preventDefault();
                // Headless UI ignores clicks after a mouse press. Use its
                // keyboard path so Enter can reopen the list after Escape.
                event.currentTarget.dispatchEvent(
                  new KeyboardEvent("keydown", {
                    key: "ArrowDown",
                    bubbles: true,
                    cancelable: true,
                  })
                );
              }
            }}
          >
            {content}
          </button>
        </ListboxButton>
        <ListboxOptions
          lang={locale}
          dir={textDirection(locale)}
          anchor="top start"
          modal={false}
          onKeyDown={(event) => {
            // Escape dismisses this list before the surrounding mobile drawer.
            if (event.key === "Escape") event.stopPropagation();
          }}
          className={clsx(
            DROPDOWN_PANEL_SURFACE_CLASSES,
            DROPDOWN_LISTBOX_FOCUS_CLASSES,
            // The app drawer sits at 1010. Its portaled options must receive taps above it.
            inAppDrawer ? "tw-z-[1011]" : "tw-z-[100]",
            "tailwind-scope tw-max-h-[min(24rem,60dvh)] tw-w-[min(17rem,calc(100vw-1.5rem))] tw-overflow-y-auto tw-overscroll-contain tw-p-1 tw-text-sm tw-text-iron-100 [--anchor-gap:0.375rem] [--anchor-padding:max(0.75rem,var(--desktop-top-inset,0px))]"
          )}
        >
          {choices.map((choice) => (
            <ListboxOption
              key={choice}
              value={choice}
              data-language-option={choice}
              lang={choice === "auto" ? automaticLanguage : choice}
              className={clsx(
                DROPDOWN_OPTION_SURFACE_CLASSES,
                scriptStarts.has(choice) && "tw-relative tw-mt-2",
                "tw-flex tw-min-h-11 tw-cursor-pointer tw-items-center tw-gap-3 tw-px-3 tw-py-2 data-[focus]:tw-outline data-[focus]:tw-outline-2 data-[focus]:-tw-outline-offset-2 data-[focus]:tw-outline-primary-300"
              )}
            >
              {scriptStarts.has(choice) && (
                <span
                  aria-hidden="true"
                  data-language-divider=""
                  className="tw-pointer-events-none tw-absolute tw-inset-x-3 -tw-top-[5px] tw-h-px tw-bg-iron-600/50"
                />
              )}
              {choice === "auto" ? (
                <GlobeAltIcon
                  aria-hidden="true"
                  className="tw-size-6 tw-shrink-0"
                />
              ) : (
                <LanguageFlag locale={choice} />
              )}
              <bdi
                dir={textDirection(
                  choice === "auto" ? automaticLanguage : choice
                )}
                className="tw-min-w-0 tw-flex-1 tw-break-words"
              >
                {choice === "auto" ? automatic : autonyms[choice]}
              </bdi>
              {load && choice === requested && (
                <span
                  lang={getMessageLocale(locale, optionKey)}
                  className="tw-min-w-0 tw-break-words tw-font-semibold tw-text-primary-300"
                >
                  {t(locale, optionKey)}
                </span>
              )}
              {choice === selected && (
                <CheckIcon
                  aria-hidden="true"
                  className={clsx(
                    "tw-size-4 tw-shrink-0",
                    DROPDOWN_CHECKMARK_CLASSES
                  )}
                />
              )}
            </ListboxOption>
          ))}
        </ListboxOptions>
      </Listbox>
      {status}
    </div>
  );
}
