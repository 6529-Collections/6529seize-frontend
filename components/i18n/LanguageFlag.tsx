import { LANGUAGE_FLAGS_URL } from "@/i18n/languageFlags";
import type { MessageLocale } from "@/i18n/locales";

// The adjacent native name identifies the language and script.
export default function LanguageFlag({
  locale,
  trigger = false,
}: {
  readonly trigger?: boolean;
  readonly locale: MessageLocale;
}) {
  return (
    <svg
      viewBox="0 0 24 16"
      width={trigger ? 18 : 24}
      height={trigger ? 12 : 16}
      aria-hidden="true"
      focusable="false"
      className={
        trigger
          ? "tw-shrink-0 tw-bg-white"
          : "tw-shrink-0 tw-overflow-hidden tw-rounded-[2px] tw-bg-white tw-ring-1 tw-ring-white/20"
      }
    >
      <use href={`${LANGUAGE_FLAGS_URL}#${locale}`} width="24" height="16" />
    </svg>
  );
}
