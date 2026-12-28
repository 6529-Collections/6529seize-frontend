import { ApiProfileClassification } from "@/generated/models/ApiProfileClassification";
import type { MessageLocale } from "@/i18n/locales";
import { t, type MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/profile-display";

const classificationKeys = {
  [ApiProfileClassification.GovernmentName]:
    "profileDisplay.activity.classification.governmentName",
  [ApiProfileClassification.Pseudonym]:
    "profileDisplay.activity.classification.pseudonym",
  [ApiProfileClassification.Organization]:
    "profileDisplay.activity.classification.organization",
  [ApiProfileClassification.Ai]: "profileDisplay.activity.classification.ai",
  [ApiProfileClassification.Bot]: "profileDisplay.activity.classification.bot",
  [ApiProfileClassification.Parody]:
    "profileDisplay.activity.classification.parody",
  [ApiProfileClassification.Collection]: "nftActivity.filters.collection",
} as const satisfies Record<ApiProfileClassification, MessageKey>;

export function profileClassificationLabel(
  locale: MessageLocale,
  classification: ApiProfileClassification
): string {
  return t(locale, classificationKeys[classification]);
}
