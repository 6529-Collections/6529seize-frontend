import { Time } from "@/helpers/time";
import { formatUtcDate } from "@/i18n/format";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { DEFAULT_LOCALE, type SupportedLocale } from "@/i18n/locales";
import { t, tRich } from "@/i18n/messages";
import "@/i18n/namespaces/art-browse";
import "@/i18n/namespaces/collection-controls";

// Keep the original text in diagnostics. Only our local validation messages
// have translated display labels. Wallet and provider errors pass through.
export function mintErrorLabel(locale: SupportedLocale, error: string) {
  switch (error) {
    case "Enter a valid mint count":
      return t(locale, "collectionControls.mint.invalidCount");
    case "Select a valid recipient wallet":
      return t(locale, "collectionControls.mint.invalidRecipient");
    case "No allowlist spots in current phase for this address":
      return t(locale, "collectionControls.mint.noAllowlist");
    default:
      return error;
  }
}

function localDropDate(locale: SupportedLocale, startDate: Time): string {
  const display = startDate.toLocaleDropDateString();
  if (locale === DEFAULT_LOCALE) return display.toUpperCase();
  if (display === "Today") return t(locale, "collectionControls.mint.today");
  if (display === "Yesterday") {
    return new Intl.RelativeTimeFormat(locale, { numeric: "auto" })
      .format(-1, "day")
      .toLocaleUpperCase(locale);
  }
  const date = startDate.toDate();
  return date
    .toLocaleDateString(locale, {
      month: "short",
      day: "2-digit",
      ...(date.getFullYear() === new Date().getFullYear()
        ? {}
        : { year: "numeric" }),
    })
    .toLocaleUpperCase(locale);
}

export function getDropButtonLabel(
  locale: SupportedLocale,
  startDate: Time,
  local: boolean
) {
  let dateDisplay = startDate.toIsoDateString();
  if (local) {
    dateDisplay = localDropDate(locale, startDate);
  } else if (startDate.toIsoDateString() === Time.now().toIsoDateString()) {
    dateDisplay = t(locale, "collectionControls.mint.today");
  } else if (locale !== DEFAULT_LOCALE) {
    dateDisplay = formatUtcDate(locale, startDate.toDate(), {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
  }
  const timeDisplay = local
    ? startDate.toLocaleHMString()
    : startDate.toIsoTimeStringWithoutSeconds();
  return t(locale, "collectionControls.mint.drops", {
    date: dateDisplay,
    time: timeDisplay,
  }).trim();
}

export function MintTimingNote({
  isLocalTimezone,
  onChange,
}: {
  readonly isLocalTimezone: boolean;
  readonly onChange: (local: boolean) => void;
}) {
  const uiLocale = useBrowserLocale();
  return (
    <div className="tw-grid tw-gap-1 tw-pt-2">
      <div className="tw-text-base tw-text-iron-300">
        {tRich(uiLocale, "collectionControls.mint.updates", {
          account: (
            <a
              key="account"
              href="https://x.com/6529collections"
              target="_blank"
              rel="noopener noreferrer"
              className="tw-text-iron-300 hover:tw-text-white"
            >
              &#64;6529collections
            </a>
          ),
        })}
      </div>
      <div className="tw-pt-1 tw-text-base tw-text-iron-300">
        {isLocalTimezone ? (
          <>
            {t(uiLocale, "collectionControls.mint.local")}{" "}
            <button
              type="button"
              className="tw-border-0 tw-bg-transparent tw-p-0 tw-text-base tw-text-iron-300 tw-underline hover:tw-text-white"
              onClick={() => onChange(false)}
            >
              {t(uiLocale, "artBrowse.changeTimeZoneToUtc")}
            </button>
          </>
        ) : (
          <>
            {t(uiLocale, "collectionControls.mint.utc")}{" "}
            <button
              type="button"
              className="tw-border-0 tw-bg-transparent tw-p-0 tw-text-base tw-text-iron-300 tw-underline hover:tw-text-white"
              onClick={() => onChange(true)}
            >
              {t(uiLocale, "artBrowse.changeTimeZoneToLocal")}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
