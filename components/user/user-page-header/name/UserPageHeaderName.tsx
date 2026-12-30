import { ChevronDownIcon } from "@heroicons/react/24/outline";
import { profileClassificationLabel } from "@/components/user/utils/profile/profileClassificationLabel";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import ProfileNameWithAiMarker from "@/components/common/profile/ProfileNameWithAiMarker";
import UserCICTypeIconWrapper from "@/components/user/utils/user-cic-type/UserCICTypeIconWrapper";
import UserCICAndLevel, {
  UserCICAndLevelSize,
} from "@/components/user/utils/UserCICAndLevel";
import UserPageClassificationWrapper from "./classification/UserPageClassificationWrapper";
import ProfileCurationBadge from "./ProfileCurationBadge";
import UserPageHeaderNameWrapper from "./UserPageHeaderNameWrapper";
import details from "../ProfileHeaderDetails.module.css";
import {
  formatUserProfileHeaderMonthYear,
  formatUserProfileHeaderValidatorSince,
  getUserProfileHeaderDisplayName,
  getUserProfileHeaderMessage,
} from "../user-page-header.messages";
import { toValidatorSince } from "@/helpers/validator-badge.helpers";
import type { ReactNode } from "react";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/identity-page";

/** Keep each date together when the metadata wraps. */
export function ProfileHeaderMetaItem({
  children,
  suppressHydrationWarning = false,
  hiddenFromScreenReaders = false,
}: {
  readonly children: ReactNode;
  readonly suppressHydrationWarning?: boolean;
  /** For an item that only holds a place, with nothing to read. */
  readonly hiddenFromScreenReaders?: boolean;
}) {
  return (
    <div
      className="tw-min-w-0"
      aria-hidden={hiddenFromScreenReaders || undefined}
    >
      <p
        className="tw-m-0 tw-min-w-0 tw-text-[13px] tw-font-normal tw-leading-4 tw-text-iron-400"
        suppressHydrationWarning={suppressHydrationWarning}
      >
        {children}
      </p>
    </div>
  );
}

export function ProfileNetworkHistory({
  profile,
  children,
  className = "tw-basis-full",
  compact = false,
}: {
  readonly profile: ApiIdentity;
  readonly children?: ReactNode;
  readonly className?: string;
  readonly compact?: boolean;
}) {
  const locale = useBrowserLocale();
  const validatorSince = toValidatorSince(profile.validator_since);
  const validatorSinceLabel =
    validatorSince === null
      ? null
      : formatUserProfileHeaderValidatorSince(locale, validatorSince);

  return (
    <details className={`tw-group tw-hidden has-[p]:tw-block ${className}`}>
      <summary
        className={`tw-inline-flex tw-w-fit tw-cursor-pointer tw-list-none tw-items-center tw-gap-1.5 tw-rounded tw-text-[13px] tw-font-normal tw-text-iron-400 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-300 desktop-hover:hover:tw-text-iron-200 [&::-webkit-details-marker]:tw-hidden ${compact ? "tw-leading-[21px]" : "tw-leading-6"}`}
      >
        {t(locale, "identityPage.header.history")}
        <ChevronDownIcon
          aria-hidden="true"
          className="tw-size-3.5 tw-shrink-0 tw-stroke-2 group-open:tw-rotate-180"
        />
      </summary>
      <div className="tw-grid tw-gap-1.5 tw-pt-1">
        {children}
        {validatorSinceLabel && (
          <ProfileHeaderMetaItem>
            {getUserProfileHeaderMessage(
              locale,
              "user.profileHeader.name.validatorSince",
              { date: validatorSinceLabel }
            )}
          </ProfileHeaderMetaItem>
        )}
      </div>
    </details>
  );
}

export default function UserPageHeaderName({
  profile,
  canEdit,
  mainAddress,
  level,
  showLevel = true,
  profileEnabledAt,
  variant = "full",
  compact = false,
  titleAccessory,
  metaAccessory,
}: {
  readonly profile: ApiIdentity;
  readonly canEdit: boolean;
  readonly mainAddress: string;
  readonly level: number;
  readonly showLevel?: boolean;
  readonly profileEnabledAt: string | null;
  readonly variant?: "full" | "title" | "meta" | "summary";
  readonly compact?: boolean;
  readonly titleAccessory?: ReactNode;
  /**
   * The identity's date on the 6529 chain, as a meta item: after the 6529.io
   * date and before "Validator since", so the two "On … since" dates sit
   * together and the role follows them.
   */
  readonly metaAccessory?: ReactNode;
}) {
  const locale = useBrowserLocale();
  const displayName = getUserProfileHeaderDisplayName(profile, mainAddress);
  const profileEnabledLabel = profileEnabledAt
    ? formatUserProfileHeaderMonthYear(locale, profileEnabledAt)
    : null;

  const showTitle = variant !== "meta";
  const showMeta = variant !== "title";

  return (
    <div className={showTitle && showMeta ? "tw-space-y-2" : ""}>
      {showTitle && (
        <div className="tw-flex tw-min-w-0 tw-flex-wrap tw-items-center tw-gap-2">
          <UserPageHeaderNameWrapper
            profile={profile}
            canEdit={canEdit}
            profileLabel={displayName}
          >
            <h1
              id="profile-heading"
              className="tw-m-0 tw-break-all tw-text-start tw-text-2xl tw-font-semibold tw-leading-tight tw-tracking-tight tw-text-iron-50 md:tw-text-3xl"
            >
              <ProfileNameWithAiMarker
                classification={profile.classification}
                markerClassName="tw-text-base md:tw-text-lg"
              >
                <bdi>{displayName}</bdi>
              </ProfileNameWithAiMarker>
            </h1>
          </UserPageHeaderNameWrapper>
          <div className="tw-flex tw-h-5 tw-flex-shrink-0 tw-items-center tw-gap-1.5">
            {profile.handle && (
              <div className="tw-flex tw-h-5 tw-w-5 tw-items-center tw-justify-center [&_button]:tw-bg-iron-900 [&_button]:tw-ring-1 [&_button]:tw-ring-inset [&_button]:tw-ring-white/10 [&_svg]:tw-block [&_svg]:tw-size-3">
                <UserCICTypeIconWrapper profile={profile} />
              </div>
            )}
            {showLevel && (
              <div className="tw-flex [&_.tw-rounded-full]:tw-border-transparent [&_.tw-rounded-full]:tw-bg-iron-900 [&_.tw-rounded-full]:tw-ring-1 [&_.tw-rounded-full]:tw-ring-inset [&_.tw-rounded-full]:tw-ring-white/10">
                <UserCICAndLevel
                  level={level}
                  size={UserCICAndLevelSize.SMALL}
                />
              </div>
            )}
            <ProfileCurationBadge profile={profile} />
          </div>
          {titleAccessory}
        </div>
      )}

      {showMeta && (
        <div
          className={`tw-flex tw-flex-wrap tw-items-baseline ${compact ? (details["compact"] ?? "") : "tw-gap-y-1.5"} ${variant === "summary" ? (details["row"] ?? "") : "tw-gap-x-4"}`}
        >
          <UserPageClassificationWrapper
            profile={profile}
            canEdit={canEdit}
            profileLabel={displayName}
          >
            <div className="tw-block tw-text-[13px] tw-font-normal tw-leading-4 tw-text-iron-400 tw-transition tw-duration-300 tw-ease-out desktop-hover:group-hover:tw-text-iron-200">
              {profileClassificationLabel(locale, profile.classification)}
            </div>
          </UserPageClassificationWrapper>
          {profileEnabledLabel && (
            <ProfileHeaderMetaItem suppressHydrationWarning>
              {t(locale, "identityPage.header.onSiteSince", {
                date: profileEnabledLabel,
              })}
            </ProfileHeaderMetaItem>
          )}
          {variant === "summary" && metaAccessory}
          {variant !== "summary" && (
            <ProfileNetworkHistory profile={profile}>
              {metaAccessory}
            </ProfileNetworkHistory>
          )}
        </div>
      )}
    </div>
  );
}
