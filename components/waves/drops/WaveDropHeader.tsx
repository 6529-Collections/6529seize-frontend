"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/wave-drop-controls";
import ProfileNameWithAiMarker from "@/components/common/profile/ProfileNameWithAiMarker";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { getWaveRoute } from "@/helpers/navigation.helpers";
import UserCICAndLevel, {
  UserCICAndLevelSize,
} from "@/components/user/utils/UserCICAndLevel";
import type { ApiDrop } from "@/generated/models/ApiDrop";
import WaveDropTime from "./time/WaveDropTime";
import { WithDropAuthorSignedMarker } from "./signature/DropAuthorSignedMarker";
import UserProfileTooltipWrapper from "@/components/utils/tooltip/UserProfileTooltipWrapper";
import { DropAuthorBadges } from "./DropAuthorBadges";
import { useCallback } from "react";
import { EllipsisVerticalIcon } from "@heroicons/react/24/outline";
import { useCompactMode } from "@/contexts/CompactModeContext";
import type { DropTimestampLayout } from "./drop.types";
import { isAnonymousAuthor } from "@/helpers/anonymous-author.helpers";
import { AnonymousAuthorName } from "./AnonymousDropAuthor";
import WaveDropStormIndicator from "./WaveDropStormIndicator";
import { Capacitor } from "@capacitor/core";
import { withProfileFeedReturn } from "@/helpers/waves/profile-feed-navigation";

interface WaveDropHeaderProps {
  readonly drop: ApiDrop;
  /** The grouped chat posts this header stands for, header first. */
  readonly signatureGroup?: readonly ApiDrop[] | undefined;
  readonly isStorm: boolean;
  readonly currentPartIndex: number;
  readonly partsCount: number;
  readonly showWaveInfo: boolean;
  readonly badge?: React.ReactNode | undefined;
  readonly showActionsButton?: boolean | undefined;
  readonly showActionsButtonOnMobile?: boolean | undefined;
  readonly desktopActions?: React.ReactNode | undefined;
  readonly onOpenActions?:
    | ((e: React.MouseEvent<HTMLButtonElement>) => void)
    | undefined;
  readonly timestampLayout?: DropTimestampLayout | undefined;
}

const WaveDropHeader: React.FC<WaveDropHeaderProps> = ({
  drop,
  signatureGroup,
  isStorm,
  currentPartIndex,
  partsCount,
  showWaveInfo,
  badge,
  showActionsButton = false,
  showActionsButtonOnMobile = false,
  desktopActions,
  onOpenActions,
  timestampLayout = "inline",
}) => {
  const locale = useBrowserLocale();
  const router = useRouter();
  const compact = useCompactMode();
  const identityRowHeightClass = compact ? "tw-min-h-8" : "tw-min-h-10";
  const authorIdentity = drop.author.handle ?? drop.author.primary_address;
  const isStackedTimestamp = timestampLayout !== "inline";
  const stackedAlignmentClass =
    timestampLayout === "stacked-compact"
      ? `${identityRowHeightClass} tw-justify-center tw-gap-y-2`
      : "tw-gap-y-1.5";

  // Memoize event handlers to prevent unnecessary re-renders
  const handleNavigation = useCallback(
    (e: React.MouseEvent, path: string) => {
      e.preventDefault();
      e.stopPropagation();
      router.push(path);
    },
    [router]
  );

  return (
    <>
      <div className="tw-flex tw-items-center tw-justify-between tw-gap-x-2">
        <div className="tw-flex tw-min-w-0 tw-flex-wrap tw-items-center tw-gap-x-1.5 tw-gap-y-1">
          <div
            className={
              isStackedTimestamp
                ? `tw-flex tw-min-w-0 tw-flex-col tw-items-start ${stackedAlignmentClass}`
                : "tw-flex tw-flex-wrap tw-items-center tw-gap-x-1.5 tw-gap-y-1"
            }
          >
            <div
              className={`tw-flex tw-min-w-0 tw-max-w-full tw-flex-wrap tw-items-center tw-gap-x-1.5 tw-gap-y-1 ${timestampLayout === "stacked" ? identityRowHeightClass : ""}`}
            >
              <p
                data-wave-drop-author-name
                data-wave-typography="preserve"
                className={`tw-m-0 tw-min-w-0 tw-max-w-full tw-font-semibold tw-leading-5 [overflow-wrap:anywhere] ${compact ? "tw-text-sm" : "tw-text-md"}`}
              >
                {isAnonymousAuthor(drop.author) ? (
                  <AnonymousAuthorName />
                ) : (
                  <UserProfileTooltipWrapper user={authorIdentity}>
                    <Link
                      data-wave-author-link
                      onClick={(e) => handleNavigation(e, `/${authorIdentity}`)}
                      href={`/${authorIdentity}`}
                      className="tw-rounded-sm tw-text-iron-200 tw-no-underline tw-transition tw-duration-300 tw-ease-out focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400 desktop-hover:hover:tw-text-opacity-80 desktop-hover:hover:tw-underline"
                    >
                      <ProfileNameWithAiMarker
                        classification={drop.author.classification}
                      >
                        {authorIdentity}
                      </ProfileNameWithAiMarker>
                    </Link>
                  </UserProfileTooltipWrapper>
                )}
              </p>
              {!isAnonymousAuthor(drop.author) && (
                <UserCICAndLevel
                  level={drop.author.level}
                  size={UserCICAndLevelSize.SMALL}
                />
              )}
              <DropAuthorBadges
                profile={drop.author}
                wave={drop.wave}
                tooltipIdPrefix={`header-author-badges-${drop.id}`}
              />
              {!isStackedTimestamp && (
                <div className="tw-size-[3px] tw-flex-shrink-0 tw-rounded-full tw-bg-iron-700"></div>
              )}
              {!isStackedTimestamp && (
                <WithDropAuthorSignedMarker drop={drop} group={signatureGroup}>
                  <WaveDropTime timestamp={drop.created_at} />
                </WithDropAuthorSignedMarker>
              )}
            </div>
            {isStackedTimestamp && (
              <WithDropAuthorSignedMarker drop={drop} group={signatureGroup}>
                <WaveDropTime timestamp={drop.created_at} />
              </WithDropAuthorSignedMarker>
            )}
          </div>
          {Boolean(badge) && <div className="tw-ml-2">{badge}</div>}
        </div>
        <div className="tw-flex tw-flex-shrink-0 tw-items-center">
          {desktopActions}
          {showActionsButton && onOpenActions !== undefined && (
            <button
              type="button"
              data-curation-card-actions
              aria-label={t(
                locale,
                "waves.dropControls.dropActions.openDropActionsLabel"
              )}
              onClick={onOpenActions}
              className={`${
                showActionsButtonOnMobile ? "tw-flex" : "tw-hidden md:tw-flex"
              } tw-size-8 tw-items-center tw-justify-center tw-rounded-full tw-border-0 tw-bg-transparent tw-p-0 tw-text-iron-300 active:tw-bg-iron-800 desktop-hover:hover:tw-bg-iron-900 desktop-hover:hover:tw-text-iron-100`}
            >
              <EllipsisVerticalIcon className="tw-h-5 tw-w-5" />
            </button>
          )}
        </div>
      </div>
      <div className={showWaveInfo ? "tw-mt-1" : undefined}>
        {showWaveInfo &&
          (() => {
            const waveMeta = (
              drop.wave as unknown as {
                chat?:
                  | {
                      scope?:
                        | {
                            group?:
                              | { is_direct_message?: boolean | undefined }
                              | undefined;
                          }
                        | undefined;
                    }
                  | undefined;
              }
            ).chat;
            const waveHref = getWaveRoute({
              waveId: drop.wave.id,
              isDirectMessage:
                waveMeta?.scope?.group?.is_direct_message ?? false,
              isApp: false,
            });
            return (
              <Link
                onClick={(e) =>
                  handleNavigation(
                    e,
                    withProfileFeedReturn(
                      waveHref,
                      Capacitor.isNativePlatform()
                    )
                  )
                }
                href={waveHref}
                className="tw-block tw-min-h-6 tw-rounded-sm tw-text-xs tw-leading-6 tw-text-iron-400 tw-no-underline tw-transition tw-duration-300 tw-ease-out [overflow-wrap:anywhere] hover:tw-text-iron-300 focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400 focus-visible:tw-ring-offset-2 focus-visible:tw-ring-offset-iron-950"
              >
                {drop.wave.name}
              </Link>
            );
          })()}
      </div>

      {isStorm && (
        <WaveDropStormIndicator
          currentPartIndex={currentPartIndex}
          partsCount={partsCount}
        />
      )}
    </>
  );
};

export default WaveDropHeader;
