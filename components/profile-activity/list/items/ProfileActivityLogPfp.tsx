import "@/i18n/namespaces/profile-display";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import { PROFILE_ACTIVITY_BODY } from "@/components/profile-activity/profileActivityTypography";
import type { ProfileActivityLogPfpEdit } from "@/entities/IProfile";
import { getScaledImageUri, ImageScale } from "@/helpers/image.helpers";
import Image from "next/image";
import ProfileActivityLogItemAction from "./utils/ProfileActivityLogItemAction";

export default function ProfileActivityLogPfp({
  log,
}: {
  readonly log: ProfileActivityLogPfpEdit;
}) {
  const locale = useBrowserLocale();
  const isAdded = !log.contents.old_value;
  return (
    <>
      <ProfileActivityLogItemAction action={isAdded ? "added" : "changed"} />
      <span
        className={`tw-whitespace-nowrap tw-text-sm tw-font-medium tw-text-iron-300 lg:tw-text-base ${PROFILE_ACTIVITY_BODY}`}
      >
        {t(locale, "profileDisplay.profilePicture")}
      </span>

      <span className="tw-inline-flex tw-shrink-0 tw-items-center tw-gap-x-1.5">
        {!isAdded && (
          <>
            <span className="tw-flex">
              {log.contents.old_value && (
                <Image
                  unoptimized
                  src={getScaledImageUri(
                    log.contents.old_value,
                    ImageScale.W_AUTO_H_50
                  )}
                  alt={t(locale, "user.profileHeader.edit.pfp")}
                  width="20"
                  height="20"
                  className="tw-h-auto tw-max-h-10 tw-w-auto tw-min-w-10 tw-flex-shrink-0 tw-rounded-md tw-bg-iron-800 tw-object-contain tw-ring-1 tw-ring-white/10"
                />
              )}
            </span>
            <svg
              className="tw-size-4 tw-shrink-0 tw-text-iron-500"
              viewBox="0 0 24 24"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                d="M4 12H20M20 12L14 6M20 12L14 18"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </>
        )}

        <span className="tw-flex">
          <Image
            unoptimized
            src={getScaledImageUri(
              log.contents.new_value,
              ImageScale.W_AUTO_H_50
            )}
            alt={t(locale, "user.profileHeader.edit.pfp")}
            width="20"
            height="20"
            className="tw-h-auto tw-max-h-10 tw-w-auto tw-min-w-10 tw-flex-shrink-0 tw-rounded-md tw-bg-iron-800 tw-object-contain tw-ring-1 tw-ring-white/10"
          />
        </span>
      </span>
    </>
  );
}
