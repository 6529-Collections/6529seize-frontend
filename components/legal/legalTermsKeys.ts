import { LEGAL_TERMS_MESSAGES } from "@/i18n/namespaces/legal-terms";

export const legalKeys = [
  ...(Object.keys(
    LEGAL_TERMS_MESSAGES
  ) as (keyof typeof LEGAL_TERMS_MESSAGES)[]),
  "about.contents.pages.copyright",
] as const;
