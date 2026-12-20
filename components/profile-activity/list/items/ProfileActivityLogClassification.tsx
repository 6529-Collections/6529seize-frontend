import { t } from "@/i18n/messages";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/profile-display";
import { PROFILE_ACTIVITY_BODY } from "@/components/profile-activity/profileActivityTypography";
import type { ProfileActivityLogClassificationEdit } from "@/entities/IProfile";
import { ApiProfileClassification } from "@/generated/models/ApiProfileClassification";
import ProfileActivityLogItemAction from "./utils/ProfileActivityLogItemAction";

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
} as const;

export default function ProfileActivityLogClassification({
  log,
}: {
  readonly log: ProfileActivityLogClassificationEdit;
}) {
  const locale = useBrowserLocale();

  const isAdded = !log.contents.old_value;
  return (
    <>
      <ProfileActivityLogItemAction action={isAdded ? "added" : "changed"} />
      <span
        className={`tw-whitespace-nowrap tw-text-sm tw-font-medium tw-text-iron-300 lg:tw-text-base ${PROFILE_ACTIVITY_BODY}`}
      >
        {t(locale, "profileDisplay.classification")}
      </span>
      {!isAdded && (
        <>
          <span
            className={`tw-whitespace-nowrap tw-text-sm tw-font-medium tw-text-iron-300 lg:tw-text-base ${PROFILE_ACTIVITY_BODY}`}
          >
            {log.contents.old_value &&
              t(locale, classificationKeys[log.contents.old_value])}
          </span>
          <svg
            className="tw-h-5 tw-w-5 tw-flex-shrink-0 tw-text-iron-400"
            viewBox="0 0 24 24"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <path
              d="M4 12H20M20 12L14 6M20 12L14 18"
              stroke="currentcOLOR"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </>
      )}

      <span
        className={`tw-whitespace-nowrap tw-text-sm tw-font-medium tw-text-iron-300 lg:tw-text-base ${PROFILE_ACTIVITY_BODY}`}
      >
        {t(locale, classificationKeys[log.contents.new_value])}
      </span>
    </>
  );
}
