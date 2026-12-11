import { formatInteger } from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/identity-page";

const NO_BREAK = "\u00a0";

/**
 * "Level 134 · 3 wallets · 2 validators"; no validators, no third part. A
 * narrow screen wraps it only after a dot, never inside a part.
 */
export function ringCaption(
  locale: SupportedLocale,
  level: number,
  wallets: number,
  validators: number
): string {
  const parts = [
    t(locale, "identityPage.ring.captionLevel", {
      level: formatInteger(locale, level),
    }),
    t(
      locale,
      wallets === 1
        ? "identityPage.ring.wallets.one"
        : "identityPage.ring.wallets.other",
      { count: formatInteger(locale, wallets) }
    ),
  ];
  if (validators > 0) {
    parts.push(
      t(
        locale,
        validators === 1
          ? "identityPage.ring.validators.one"
          : "identityPage.ring.validators.other",
        { count: formatInteger(locale, validators) }
      )
    );
  }
  return parts
    .map((part) => part.replaceAll(" ", NO_BREAK))
    .join(`${NO_BREAK}· `);
}
