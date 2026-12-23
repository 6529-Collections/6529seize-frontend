import "@/i18n/namespaces/delegation-forms";
import "@/i18n/namespaces/profile-display";
import type { SupportedLocale } from "@/i18n/locales";
import { t, type MessageKey } from "@/i18n/messages";
import type { DelegationUseCase } from "./delegation-constants";

const USE_CASE_KEYS = new Map<number, MessageKey>([
  [1, "delegation.register.tokens.all"],
  [2, "delegationForms.useCase.minting"],
  [3, "delegationForms.useCase.airdrops"],
  [4, "delegationForms.useCase.voting"],
  [5, "delegationForms.useCase.avatar"],
  [6, "delegationForms.useCase.social"],
  [7, "delegationForms.useCase.physicalEvents"],
  [8, "delegationForms.useCase.virtualEvents"],
  [9, "delegationForms.useCase.club"],
  [10, "delegationForms.useCase.metaverse"],
  [11, "delegationForms.useCase.land"],
  [12, "delegationForms.useCase.gameplay"],
  [13, "delegationForms.useCase.licensing"],
  [14, "delegationForms.useCase.rentals"],
  [15, "delegationForms.useCase.view"],
  [16, "delegationForms.useCase.manage"],
  [17, "delegationForms.useCase.mintTo"],
  [997, "profileDisplay.primaryAddress"],
  [998, "delegationForms.useCase.management"],
  [999, "profileDisplay.NewConsolidation.consolidation"],
]);

// Labels are for display only. The forms and contract keep the original IDs.
export function delegationUseCaseLabel(
  locale: SupportedLocale,
  useCase: DelegationUseCase
): string {
  const key = USE_CASE_KEYS.get(useCase.use_case);
  return key ? t(locale, key) : useCase.display;
}

export function delegationCollectionLabel(
  locale: SupportedLocale,
  label: string
): string {
  return label === "Any Collection"
    ? t(locale, "delegationForms.anyCollection")
    : label;
}
