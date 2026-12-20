import { PROFILE_ACTIVITY_BODY } from "@/components/profile-activity/profileActivityTypography";
import type {
  ProfileActivityLogBanner1Edit,
  ProfileActivityLogBanner2Edit,
} from "@/entities/IProfile";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/profile-display";
import { ProfileActivityLogType } from "@/types/enums";
import ProfileActivityLogItemAction from "./utils/ProfileActivityLogItemAction";

export default function ProfileActivityLogBanner({
  log,
}: {
  readonly log: ProfileActivityLogBanner1Edit | ProfileActivityLogBanner2Edit;
}) {
  const locale = useBrowserLocale();
  const isAdded = !log.contents.old_value;

  return (
    <>
      <ProfileActivityLogItemAction action={isAdded ? "added" : "changed"} />
      <span
        className={`tw-whitespace-nowrap tw-text-sm tw-font-medium tw-text-iron-300 lg:tw-text-base ${PROFILE_ACTIVITY_BODY}`}
      >
        {t(
          locale,
          log.type === ProfileActivityLogType.BANNER_1_EDIT
            ? "profileDisplay.activity.typeBanner1"
            : "profileDisplay.activity.typeBanner2"
        )}
      </span>
      {!isAdded && (
        <>
          <span
            className="tw-h-4 tw-w-4 tw-whitespace-nowrap tw-rounded-sm tw-text-sm tw-font-medium"
            style={{ backgroundColor: log.contents.old_value }}
          ></span>
          <svg
            className="tw-h-5 tw-w-5 tw-flex-shrink-0 tw-text-iron-300"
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
        className="tw-h-4 tw-w-4 tw-whitespace-nowrap tw-rounded-sm tw-text-sm tw-font-medium"
        style={{ backgroundColor: log.contents.new_value }}
      ></span>
    </>
  );
}
