import { LEGAL_PRIVACY_MESSAGES } from "@/i18n/namespaces/legal-privacy";

export const legalKeys = [
  ...(Object.keys(
    LEGAL_PRIVACY_MESSAGES
  ) as (keyof typeof LEGAL_PRIVACY_MESSAGES)[]),
  "about.contents.pages.privacyPolicy",
  "about.contents.pages.cookiePolicy",
] as const;
