import "@/i18n/namespaces/wave-feedback";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import { ApiDropType } from "@/generated/models/ApiDropType";

export const getChatLinkRestrictionMessage = (
  locale: SupportedLocale
): string => t(locale, "waveFeedback.validation.linksDisabled");

export const areHandlesEqual = (
  left: string | null | undefined,
  right: string | null | undefined
): boolean => {
  if (!left || !right) {
    return false;
  }

  return left.toLowerCase() === right.toLowerCase();
};

export const isChatLinkRestrictionApplicable = ({
  dropType,
  isWaveAdmin,
  isWaveCreator,
  linksDisabled,
}: {
  readonly dropType: ApiDropType | null | undefined;
  readonly isWaveAdmin: boolean;
  readonly isWaveCreator: boolean;
  readonly linksDisabled: boolean;
}): boolean =>
  linksDisabled &&
  dropType === ApiDropType.Chat &&
  !isWaveAdmin &&
  !isWaveCreator;
