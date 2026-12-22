import "@/i18n/namespaces/group-criteria";
import { t } from "@/i18n/messages";
import { DEFAULT_LOCALE, type SupportedLocale } from "@/i18n/locales";
import { ApiGroupFilterDirection } from "@/generated/models/ApiGroupFilterDirection";
import {
  getGroupCriteriaIdentityLabel,
  type GroupCriteriaIdentityLabels,
} from "@/helpers/groups/group-criteria-summary";

export const getGroupCardIdentityValue = ({
  identity,
  direction,
  identityLabels,
  locale = DEFAULT_LOCALE,
}: {
  readonly identity: string | null;
  readonly direction: ApiGroupFilterDirection | null;
  readonly identityLabels: GroupCriteriaIdentityLabels;
  readonly locale?: SupportedLocale;
}): string | null => {
  const identityLabel = getGroupCriteriaIdentityLabel({
    identity,
    identityLabels,
  });
  if (!identityLabel) {
    return null;
  }

  if (direction === null) {
    return t(locale, "groupCriteria.card.identity", {
      identity: identityLabel,
    });
  }
  const key =
    direction === ApiGroupFilterDirection.Received
      ? "groupCriteria.card.from"
      : "groupCriteria.card.to";
  return t(locale, key, { identity: identityLabel });
};
