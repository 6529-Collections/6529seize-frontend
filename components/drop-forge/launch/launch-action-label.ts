import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/drop-forge";

// Manual transaction categories must remain stable across locale changes.
export function getLaunchActionLabel(locale: SupportedLocale, action: string) {
  switch (action) {
    case "Initialize Claim":
      return t(locale, "dropForge.feedback.initialize");
    case "Update Claim":
      return t(locale, "dropForge.update");
    case "Airdrop Artist":
      return t(locale, "dropForge.feedback.artist");
    case "Airdrop Team":
      return t(locale, "dropForge.feedback.team");
    case "Airdrop Network Museum":
      return t(locale, "dropForge.networkMuseumAirdrop");
    case "Airdrop Subscriptions":
      return t(locale, "dropForge.feedback.subscriptions");
    case "Airdrop to Research":
      return t(locale, "dropForge.research.airdrop");
    case "Pay Artist":
      return t(locale, "dropForge.payArtistAction");
    default:
      return action;
  }
}
