import { MagnifyingGlassIcon } from "@heroicons/react/24/outline";
import { DEFAULT_LOCALE } from "@/i18n/locales";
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
  const large = size === "large";
  return (
    <form
      role={landmark ? "search" : undefined}
      action={museumRoutes.search}
      method="get"
      className={`tw-flex tw-min-w-0 tw-items-stretch ${large ? "tw-w-full tw-max-w-2xl" : "tw-w-full sm:tw-w-72"}`}
    >
      <label htmlFor={id} className="tw-sr-only">
        {t(DEFAULT_LOCALE, "museum.catalogue.shell.search.label")}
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
        className={`tw-min-h-11 tw-min-w-0 tw-flex-1 tw-rounded-l-md tw-rounded-r-none tw-border tw-border-r-0 tw-border-solid tw-border-iron-700 tw-bg-iron-950 tw-px-3 tw-text-iron-50 placeholder:tw-text-iron-500 focus:tw-border-iron-400 focus-visible:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400 ${large ? "tw-text-base" : "tw-text-sm"}`}
      />
      <button
        type="submit"
        className={`tw-inline-flex tw-min-h-11 tw-shrink-0 tw-items-center tw-gap-1.5 tw-rounded-l-none tw-rounded-r-md tw-border tw-border-solid tw-border-iron-700 tw-bg-iron-900 tw-px-3 tw-text-sm tw-font-medium tw-text-iron-100 hover:tw-border-iron-400 hover:tw-text-white ${FOCUS_RING}`}
      >
        <MagnifyingGlassIcon aria-hidden="true" className="tw-size-4" />
        {t(DEFAULT_LOCALE, "museum.catalogue.shell.search.submit")}
      </button>
    </form>
  );
}

/**
 * The search on narrow screens: a button with the magnifying glass that
 * opens the search box under the header. A `details` element, so it works
 * without JavaScript.
 */
export function SearchToggle({
  id,
  className = "",
}: Readonly<{ id: string; className?: string }>) {
  return (
    // The open state belongs to the browser: a tap on a slow phone can open
    // the disclosure before hydration, which React would report as a
    // mismatch. React leaves it open either way.
    <details className={className} suppressHydrationWarning>
      <summary
        className={`tw-flex tw-size-11 tw-cursor-pointer tw-list-none tw-items-center tw-justify-center tw-rounded-md tw-text-iron-200 hover:tw-text-white [&::-webkit-details-marker]:tw-hidden ${FOCUS_RING}`}
      >
        <MagnifyingGlassIcon aria-hidden="true" className="tw-size-5" />
        <span className="tw-sr-only">
          {t(DEFAULT_LOCALE, "museum.catalogue.shell.search.label")}
        </span>
      </summary>
      <div className="tw-absolute tw-inset-x-0 tw-top-full tw-z-30 tw-border-x-0 tw-border-b tw-border-t-0 tw-border-solid tw-border-iron-800 tw-bg-black tw-px-4 tw-py-3 sm:tw-px-6">
        <SearchBox id={id} size="large" />
      </div>
    </details>
  );
}
