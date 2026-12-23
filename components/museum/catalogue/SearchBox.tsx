"use client";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { MagnifyingGlassIcon } from "@heroicons/react/24/outline";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/museum-catalogue";
import { museumRoutes } from "@/lib/museum/catalogue/routes";
import { FOCUS_RING } from "./styles";

interface SearchBoxProps {
  /** Unique on the page: the header's box and the search page's box can both show. */
  readonly id: string;
  readonly defaultValue?: string | undefined;
  /** `large` for the search page itself. */
  readonly size?: "compact" | "large";
  /**
   * A search landmark. The header's box is the page's one search landmark,
   * so a second box on the same page passes false.
   */
  readonly landmark?: boolean;
}

/** A plain form that asks the search page, by `q`. Works without JavaScript. */
export function SearchBox({
  id,
  defaultValue,
  size = "compact",
  landmark = true,
}: SearchBoxProps) {
  const locale = useBrowserLocale();

  const large = size === "large";
  // At larger text sizes the translated submit label can leave room for
  // only two or three letters. Keep the page query on its own line then.
  const layout = large
    ? "tw-w-full tw-max-w-2xl tw-flex-col tw-gap-2 @[18rem]/museum-search:tw-flex-row @[18rem]/museum-search:tw-gap-0"
    : "tw-w-full sm:tw-w-72";
  const field = large
    ? "tw-text-base @[18rem]/museum-search:tw-rounded-r-none @[18rem]/museum-search:tw-border-r-0"
    : "tw-rounded-r-none tw-border-r-0 tw-text-sm";
  const submit = large
    ? "tw-justify-center @[18rem]/museum-search:tw-rounded-l-none"
    : "tw-rounded-l-none";
  return (
    <form
      role={landmark ? "search" : undefined}
      action={museumRoutes.search}
      method="get"
      className={`tw-flex tw-min-w-0 tw-items-stretch ${layout}`}
    >
      <label htmlFor={id} className="tw-sr-only">
        {t(locale, "museum.catalogue.shell.search.label")}
      </label>
      <input
        // Screenshot tools restyle form controls before hydration (a
        // hidden caret); their attributes are not the page's to match.
        suppressHydrationWarning
        id={id}
        type="search"
        name="q"
        defaultValue={defaultValue}
        autoComplete="off"
        enterKeyHint="search"
        className={`tw-min-h-11 tw-min-w-0 tw-flex-1 tw-rounded-md tw-border tw-border-solid tw-border-iron-700 tw-bg-iron-950 tw-px-3 tw-text-iron-50 placeholder:tw-text-iron-500 focus:tw-border-iron-400 focus-visible:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400 ${field}`}
      />
      <button
        type="submit"
        className={`tw-inline-flex tw-min-h-11 tw-shrink-0 tw-items-center tw-gap-1.5 tw-rounded-md tw-border tw-border-solid tw-border-iron-700 tw-bg-iron-900 tw-px-3 tw-text-sm tw-font-medium tw-text-iron-100 hover:tw-border-iron-400 hover:tw-text-white ${submit} ${FOCUS_RING}`}
      >
        <MagnifyingGlassIcon aria-hidden="true" className="tw-size-4" />
        {t(locale, "museum.catalogue.shell.search.submit")}
      </button>
    </form>
  );
}
