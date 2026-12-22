"use client";

import "@/i18n/namespaces/wave-stream-controls";
import { runPhoneChevronBackTransition } from "@/helpers/waves/wave-navigation-transition";

import IconButton from "@/components/utils/button/IconButton";

import { useWaveInformation } from "@/contexts/WaveInformationContext";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";

import React, { useLayoutEffect, useRef, useState } from "react";
import { useMeasure } from "react-use";
import {
  ArrowLeftIcon,
  CheckIcon,
  ChevronDoubleLeftIcon,
  InformationCircleIcon,
  ChevronDownIcon,
  LinkIcon,
  MagnifyingGlassIcon,
  ShareIcon,
} from "@heroicons/react/24/outline";
import type { CompactMenuItem } from "@/components/compact-menu";
import DisplayTimeZoneSwitch, {
  useDisplayTimeZoneMenuItem,
} from "@/components/display-time-zone/DisplayTimeZoneSwitch";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/components/auth/Auth";
import { AnnouncementWaveIcon } from "@/components/brain/left-sidebar/waves/SidebarIconTile";
import { useSeizeSettingsOptional } from "@/contexts/SeizeSettingsContext";
import type { ApiWave } from "@/generated/models/ApiWave";
import {
  getWaveHomeRoute,
  getWaveIdFromPathname,
} from "@/helpers/navigation.helpers";
import { getDirectMessageProfileHref } from "@/helpers/waves/direct-message-profile.helpers";
import { getWaveDescriptionPreviewText } from "@/helpers/waves/waveDescriptionPreview";
import useDeviceInfo from "@/hooks/useDeviceInfo";
import { useWaveShareCopyAction } from "@/hooks/waves/useWaveShareCopyAction";
import type { MyStreamWaveTab } from "@/types/waves.types";
import { useOpenMyStreamWaveSearch } from "./MyStreamWaveSearch";
import {
  preloadWaveDropsSearchModal,
  useWaveDropsSearchModalEarlyPreload,
} from "@/components/waves/drops/search/LazyWaveDropsSearchModal";
import WaveDescriptionPopover from "@/components/waves/header/WaveDescriptionPopover";
import WavePicture from "../../../waves/WavePicture";
import { WaveTrustSignals } from "@/components/waves/WaveTrustSignals";
import MyStreamActionTooltip from "../MyStreamActionTooltip";
import { useSidebarState } from "../../../../hooks/useSidebarState";
import WaveParentNavigation from "@/components/waves/header/WaveParentNavigation";
import WaveRepButton from "@/components/waves/header/rep/WaveRepButton";
import PublicWaveEntry from "./PublicWaveEntry";
import WaveJoinCta from "@/components/waves/header/WaveJoinCta";
import CompactWaveActions from "./CompactWaveActions";
import { useWavePilotAction } from "./useWavePilotAction";
import WaveHeaderDisplayMenu from "./WaveHeaderDisplayMenu";
import { BRAIN_RIGHT_SIDEBAR_ID } from "@/components/brain/right-sidebar/BrainRightSidebarTypes";
import { PlaintextDmEncryptionNotice } from "@/components/e2ee/plaintext/PlaintextDmEncryptionNotice";

const TRUNCATION_EPSILON_PX = 1;
const CONDENSED_HEADER_WIDTH_PX = 768;
const DESCRIPTION_PREVIEW_MIN_WIDTH_PX = 640;
const WAVE_SCORE_LEARN_MORE_HREF = "/network/wave-score";

export interface MyStreamWaveTabsHeaderActionContext {
  readonly activeContentTab: MyStreamWaveTab;
  readonly isCompact: boolean;
  readonly isCondensed: boolean;
  readonly isNarrow: boolean;
  readonly isPhoneWave?: boolean | undefined;
  readonly selectPhoneAction?: ((action: () => void) => void) | undefined;
  readonly tooltipId: string;
}

interface MyStreamWaveTabsHeaderProps {
  readonly wave: ApiWave;
  readonly activeContentTab: MyStreamWaveTab;
  readonly isCompact: boolean;
  readonly showBackButton: boolean;
  readonly headerActionsTooltipId: string;
  readonly headerClassName: string;
  readonly actionsClassName: string;
  readonly phoneActionBesideJoin?: React.ReactNode | undefined;
  readonly renderLeadingActions?:
    | ((context: MyStreamWaveTabsHeaderActionContext) => React.ReactNode)
    | undefined;
  readonly renderTrailingActions?:
    | ((context: MyStreamWaveTabsHeaderActionContext) => React.ReactNode)
    | undefined;
  readonly renderOverflowMenuItems?:
    | ((
        context: MyStreamWaveTabsHeaderActionContext
      ) => readonly CompactMenuItem[])
    | undefined;
}

type WavePictureContributors = React.ComponentProps<
  typeof WavePicture
>["contributors"];

type RuntimeSafeWave = Omit<
  ApiWave,
  "author" | "chat" | "contributors_overview"
> & {
  readonly author?: { readonly handle?: string | null } | null;
  readonly chat?: {
    readonly scope?: {
      readonly group?: { readonly is_direct_message?: boolean | null } | null;
    } | null;
  } | null;
  readonly contributors_overview?: ApiWave["contributors_overview"] | null;
};

const getWaveIsDirectMessage = (wave: ApiWave): boolean =>
  (wave as RuntimeSafeWave).chat?.scope?.group?.is_direct_message === true;

const getWavePictureContributors = (wave: ApiWave): WavePictureContributors =>
  ((wave as RuntimeSafeWave).contributors_overview ?? []).map((c) => ({
    pfp: c.contributor_pfp,
    identity: c.contributor_identity,
  }));

interface MyStreamWaveHeaderIdentityProps {
  readonly isNarrow: boolean;
  readonly isPhoneWave: boolean;
  readonly isRightSidebarOpen: boolean;
  readonly descriptionPreviewRef: React.RefObject<HTMLSpanElement | null>;
  readonly directMessageProfileHref: string | null;
  readonly isCompact: boolean;
  readonly isDescriptionPreviewTruncated: boolean;
  readonly previewText: string | null;
  readonly showDescriptionPreview: boolean;
  readonly wave: ApiWave;
  readonly wavePictureContributors: WavePictureContributors;
  readonly waveScoreLearnMoreHref: string;
  readonly isDirectMessage: boolean;
}

function getWaveScoreLearnMoreHref({
  pathname,
  searchParams,
}: {
  readonly pathname: string;
  readonly searchParams: { toString: () => string };
}): string {
  const currentQuery = searchParams.toString();
  const returnTo = currentQuery ? `${pathname}?${currentQuery}` : pathname;
  const params = new URLSearchParams({ returnTo });
  return `${WAVE_SCORE_LEARN_MORE_HREF}?${params.toString()}`;
}

function MyStreamWaveHeaderIdentity({
  isNarrow,
  isPhoneWave,
  isRightSidebarOpen,
  descriptionPreviewRef,
  directMessageProfileHref,
  isCompact,
  isDescriptionPreviewTruncated,
  previewText,
  showDescriptionPreview,
  wave,
  wavePictureContributors,
  waveScoreLearnMoreHref,
  isDirectMessage,
}: MyStreamWaveHeaderIdentityProps) {
  const seizeSettings = useSeizeSettingsOptional();
  const information = useWaveInformation();
  const locale = useBrowserLocale();
  const isAnnouncement = seizeSettings?.isAnnouncementsWave(wave.id) ?? false;
  const identityOffset = wave.parent_wave ? "md:-tw-mt-2" : "md:-tw-mt-1.5";
  let titleHeightClass = "tw-min-h-6";
  // Reserve both title lines so loading a subwave cannot move the header.
  if (isPhoneWave)
    titleHeightClass = wave.parent_wave ? "tw-min-h-9" : "tw-min-h-11";
  const score = !isDirectMessage ? (
    <WaveTrustSignals
      waveRep={wave.wave_rep}
      waveScore={wave.wave_score}
      variant={isNarrow || isPhoneWave ? "header-avatar" : "header-inline"}
      mode="summary"
      scoreDetailsDisabled={isPhoneWave}
      learnMoreHref={waveScoreLearnMoreHref}
      className={
        isNarrow || isPhoneWave
          ? "tw-absolute -tw-bottom-1.5 -tw-right-1 tw-z-10"
          : "tw-shrink-0"
      }
    />
  ) : null;

  if (directMessageProfileHref) {
    return (
      <Link
        href={directMessageProfileHref}
        aria-label={t(locale, "followers.profile.linkAriaLabel", {
          handle: wave.name,
        })}
        className="tw-flex tw-min-w-0 tw-items-center tw-gap-x-[13px] tw-text-white/95 tw-no-underline tw-transition-colors desktop-hover:hover:tw-text-white"
      >
        <div className="tw-size-9 tw-flex-shrink-0 tw-rounded-full tw-ring-1 tw-ring-white/30 tw-ring-offset-1 tw-ring-offset-iron-950">
          <WavePicture
            name={wave.name}
            picture={wave.picture}
            contributors={wavePictureContributors}
          />
        </div>
        <h1 className="tw-m-0 tw-truncate tw-text-sm tw-font-semibold tw-tracking-tight lg:tw-text-xl">
          {wave.name}
        </h1>
      </Link>
    );
  }

  return (
    <div
      className={
        isPhoneWave
          ? "tw-flex tw-min-w-0 tw-flex-1 tw-items-center tw-gap-2"
          : "tw-flex tw-min-w-0 tw-flex-1 tw-items-center tw-gap-x-[13px]"
      }
    >
      {isPhoneWave ? (
        <button
          type="button"
          aria-label={t(locale, "waves.information.avatarLabel")}
          onClick={() => information?.open(wave.id)}
          className="tw-shrink-0 tw-rounded-full tw-border-0 tw-bg-transparent tw-p-0 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-400"
        >
          <div
            className={`tw-relative tw-size-9 tw-flex-shrink-0 ${showDescriptionPreview ? "tw-self-start" : ""} ${
              isAnnouncement
                ? "tw-rounded-lg"
                : "tw-rounded-full tw-ring-1 tw-ring-white/30 tw-ring-offset-1 tw-ring-offset-iron-950"
            }`}
          >
            {isAnnouncement ? (
              <AnnouncementWaveIcon className="tw-size-5" />
            ) : (
              <WavePicture
                name={wave.name}
                picture={wave.picture}
                contributors={wavePictureContributors}
              />
            )}
            {score}
          </div>
        </button>
      ) : (
        <div
          className={`tw-relative tw-size-9 tw-flex-shrink-0 ${showDescriptionPreview ? "tw-self-start" : ""} ${
            isAnnouncement
              ? "tw-rounded-lg"
              : "tw-rounded-full tw-ring-1 tw-ring-white/30 tw-ring-offset-1 tw-ring-offset-iron-950"
          }`}
        >
          {isAnnouncement ? (
            <AnnouncementWaveIcon className="tw-size-5" />
          ) : (
            <WavePicture
              name={wave.name}
              picture={wave.picture}
              contributors={wavePictureContributors}
            />
          )}
          {isNarrow && score}
        </div>
      )}
      {/* Offset the first line's leading to align its text with the avatar. */}
      <div
        className={`tw-flex tw-min-w-0 tw-flex-1 tw-flex-col ${
          showDescriptionPreview ? `md:tw-self-start ${identityOffset}` : ""
        }`}
      >
        <WaveParentNavigation
          parentWave={wave.parent_wave}
          variant={isCompact ? "compact-header" : "header"}
        />
        <div className="tw-flex tw-min-h-6 tw-min-w-0 tw-flex-nowrap tw-items-center tw-gap-x-1.5">
          <h1
            className={`tw-m-0 tw-min-w-0 tw-max-w-full tw-text-sm tw-font-medium tw-tracking-tight tw-text-white/95 lg:tw-text-xl ${isPhoneWave ? "" : "tw-truncate"}`}
          >
            <button
              type="button"
              onClick={() => {
                if (isCompact) information?.open(wave.id);
                else information?.open(wave.id, false);
              }}
              aria-haspopup={isCompact ? "dialog" : undefined}
              aria-expanded={isCompact ? undefined : isRightSidebarOpen}
              aria-controls={
                !isCompact && isRightSidebarOpen
                  ? BRAIN_RIGHT_SIDEBAR_ID
                  : undefined
              }
              aria-label={t(locale, "waves.information.open", {
                name: wave.name,
              })}
              className={`tw-max-w-full tw-rounded tw-border-0 tw-bg-transparent tw-p-0 tw-text-left tw-text-sm tw-font-medium tw-text-inherit focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-400 ${titleHeightClass} ${isPhoneWave ? "tw-flex tw-items-center tw-leading-tight" : "tw-block tw-truncate tw-leading-6"}`}
            >
              {isPhoneWave ? (
                <span className="tw-line-clamp-2 tw-min-w-0 tw-break-words tw-leading-[18px]">
                  {wave.name}
                </span>
              ) : (
                wave.name
              )}
            </button>
          </h1>
          {!isNarrow && !isPhoneWave && score}
        </div>
        {showDescriptionPreview && (
          <WaveDescriptionPopover
            wave={wave}
            align="left"
            ariaLabel={t(
              locale,
              "waves.streamControls.waveDescription.showLabel"
            )}
            triggerClassName="tw-group tw-flex tw-min-h-6 tw-min-w-0 tw-max-w-full tw-cursor-pointer tw-items-center tw-self-start tw-rounded-sm tw-border-0 tw-bg-transparent tw-p-0 tw-text-left focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-400 md:tw-max-w-[min(100%,20rem)]"
          >
            <span className="tw-flex tw-w-full tw-min-w-0 tw-items-center tw-gap-x-1.5">
              <span
                ref={descriptionPreviewRef}
                className="tw-min-w-0 tw-truncate tw-text-xs tw-font-normal tw-text-iron-400 tw-transition-colors group-hover:tw-text-iron-300"
              >
                {previewText}
              </span>
              {isDescriptionPreviewTruncated && (
                <ChevronDownIcon
                  aria-hidden="true"
                  className="tw-h-4 tw-w-4 tw-flex-shrink-0 tw-text-iron-300 tw-transition-colors group-hover:tw-text-white"
                />
              )}
            </span>
          </WaveDescriptionPopover>
        )}
      </div>
    </div>
  );
}

export default function MyStreamWaveTabsHeader({
  wave,
  activeContentTab,
  isCompact,
  showBackButton,
  headerActionsTooltipId,
  headerClassName,
  actionsClassName,
  phoneActionBesideJoin,
  renderLeadingActions,
  renderTrailingActions,
  renderOverflowMenuItems,
}: MyStreamWaveTabsHeaderProps) {
  const locale = useBrowserLocale();
  const { toggleRightSidebar, isRightSidebarOpen } = useSidebarState();
  const router = useRouter();
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const waveScoreLearnMoreHref = getWaveScoreLearnMoreHref({
    pathname,
    searchParams,
  });
  const { isApp } = useDeviceInfo();
  const information = useWaveInformation();
  const { connectedProfile, activeProfileProxy } = useAuth();
  const { open: openSearch, trigger: searchTrigger } =
    useOpenMyStreamWaveSearch();

  // Warm the wave search modal from the visitor's first interaction (or when
  // idle), so the first open does not wait on the network. The chunk stays out
  // of first-load JS.
  useWaveDropsSearchModalEarlyPreload();
  const descriptionPreviewRef = useRef<HTMLSpanElement>(null);
  const [isDescriptionPreviewTruncated, setIsDescriptionPreviewTruncated] =
    useState(false);
  const isDirectMessage = getWaveIsDirectMessage(wave);
  const pilot = useWavePilotAction(
    !isDirectMessage && getWaveIdFromPathname(pathname) === wave.id
      ? wave.id
      : null,
    locale
  );
  const isCompactWave = isCompact && !isDirectMessage;
  const isPhoneWave = !isApp && isCompactWave;
  const phoneActionGap =
    isPhoneWave && Boolean(phoneActionBesideJoin)
      ? "!tw-gap-x-1 @[24rem]/phone-wave-actions:!tw-gap-x-3"
      : "";
  const displayTimeZoneMenuItem = useDisplayTimeZoneMenuItem({
    checkable: isPhoneWave,
  });
  const backLayout = isCompactWave ? "back-compact" : "back";
  const [headerRef, { width: headerWidth }] = useMeasure<HTMLElement>();
  const isNarrow = isCompactWave && (headerWidth === 0 || headerWidth < 400);
  const isCondensed =
    !isCompact &&
    !isDirectMessage &&
    headerWidth > 0 &&
    headerWidth < CONDENSED_HEADER_WIDTH_PX;
  // Match the pending description row only when the loaded header has one.
  const headerMinHeight = wave.parent_wave
    ? "md:tw-min-h-[91px]"
    : "md:tw-min-h-[69px]";
  const connectedHandle = connectedProfile?.handle?.toLowerCase() ?? null;
  const waveAuthorHandle =
    (wave as RuntimeSafeWave).author?.handle?.toLowerCase() ?? null;
  const showWaveRepAction =
    !isCompact &&
    !isDirectMessage &&
    !activeProfileProxy &&
    connectedHandle !== null &&
    waveAuthorHandle !== null &&
    connectedHandle !== waveAuthorHandle;
  const directMessageProfileHref = getDirectMessageProfileHref({
    isDirectMessage,
    identity: wave.name,
    connectedProfile,
    activeProfileProxyCreatedBy: activeProfileProxy?.created_by,
  });
  const wavePictureContributors = getWavePictureContributors(wave);
  const showShareAction = !isDirectMessage;
  const previewText = getWaveDescriptionPreviewText(wave);
  const showDescriptionPreview =
    showShareAction &&
    !!previewText &&
    !isCompact &&
    (headerWidth === 0 || headerWidth >= DESCRIPTION_PREVIEW_MIN_WIDTH_PX);
  const {
    mode: waveLinkActionMode,
    label: waveLinkActionLabel,
    feedbackState: waveLinkActionFeedbackState,
    onClick: handleWaveLinkActionClick,
  } = useWaveShareCopyAction({
    waveId: wave.id,
    waveName: wave.name,
    isDirectMessage,
  });

  const handleMobileBack = () => {
    const params = new URLSearchParams(searchParams.toString() || "");
    params.delete("wave");
    params.delete("serialNo");
    params.delete("divider");
    params.delete("drop");
    params.delete("curation");
    const basePath = getWaveHomeRoute({
      isDirectMessage,
      isApp,
    });
    const newUrl = params.toString()
      ? `${basePath}?${params.toString()}`
      : basePath;
    const leave = () => router.push(newUrl, { scroll: false });
    if (!isApp && isCompact) {
      runPhoneChevronBackTransition(basePath, leave);
    } else {
      leave();
    }
  };

  const searchMessagesLabel = "Search messages in this wave";
  const rightSidebarActionLabel = isRightSidebarOpen
    ? t(locale, "waves.sidebar.rightPanel.controls.hide")
    : t(locale, "waves.sidebar.rightPanel.controls.show");
  const rightSidebarCompactLabel = isRightSidebarOpen
    ? t(locale, "waves.sidebar.rightPanel.controls.hideDetails")
    : t(locale, "waves.sidebar.rightPanel.controls.openDetails");
  const renderWaveLinkActionIcon = () => {
    if (waveLinkActionFeedbackState !== "idle") {
      return <CheckIcon className="tw-h-4 tw-w-4 tw-flex-shrink-0" />;
    }

    if (waveLinkActionMode === "share") {
      return <ShareIcon className="tw-h-4 tw-w-4 tw-flex-shrink-0" />;
    }

    return <LinkIcon className="tw-h-4 tw-w-4 tw-flex-shrink-0" />;
  };
  const actionContext: MyStreamWaveTabsHeaderActionContext = {
    activeContentTab,
    isCompact,
    isCondensed,
    isNarrow: isNarrow || isPhoneWave,
    isPhoneWave,
    tooltipId: headerActionsTooltipId,
  };
  const externalOverflowMenuItems =
    isCompact || !isDirectMessage
      ? [...(renderOverflowMenuItems?.(actionContext) ?? []), ...pilot.items]
      : [];
  const headerOverflowMenuItems: CompactMenuItem[] = isCompact
    ? [
        displayTimeZoneMenuItem,
        ...(showShareAction
          ? [
              {
                id: "wave-link",
                label: waveLinkActionLabel,
                icon: renderWaveLinkActionIcon(),
                onSelect: handleWaveLinkActionClick,
              },
            ]
          : []),
      ]
    : [];
  const phoneMenuItems: CompactMenuItem[] = isPhoneWave
    ? [
        {
          id: "wave-details",
          label: rightSidebarCompactLabel,
          icon: (
            <InformationCircleIcon className="tw-size-4" aria-hidden="true" />
          ),
          onSelect: () => information?.open(wave.id),
          deferUntilClosed: true,
        },
        {
          id: "search-messages",
          label: t(locale, "waves.drops.searchModal.title"),
          icon: (
            <MagnifyingGlassIcon className="tw-size-4" aria-hidden="true" />
          ),
          onSelect: openSearch,
          deferUntilClosed: true,
        },
      ]
    : [];
  const compactMenuItems = [
    ...phoneMenuItems,
    ...externalOverflowMenuItems,
    ...headerOverflowMenuItems,
  ];
  const compactActions =
    isCompact && compactMenuItems.length > 0 ? (
      <CompactWaveActions
        items={compactMenuItems}
        compactTrigger={isCompactWave}
        phone={isPhoneWave}
        triggerRef={isPhoneWave ? searchTrigger : undefined}
        renderAdditionalControls={
          isPhoneWave
            ? (selectPhoneAction) => (
                <>
                  {renderLeadingActions?.({
                    ...actionContext,
                    selectPhoneAction,
                  })}
                  {renderTrailingActions?.({
                    ...actionContext,
                    selectPhoneAction,
                  })}
                </>
              )
            : undefined
        }
      />
    ) : null;
  const directTimeZoneVariant = isCompact ? "compact" : "header";
  const centeredActionsClassName = `tw-flex tw-shrink-0 tw-self-center tw-items-center ${
    isCompactWave
      ? "tw-gap-x-0.5 @[21rem]/wave-header:tw-gap-x-2"
      : "tw-gap-x-2"
  }`;

  useLayoutEffect(() => {
    if (!showDescriptionPreview) {
      const frameId = globalThis.requestAnimationFrame(() => {
        setIsDescriptionPreviewTruncated(false);
      });

      return () => {
        globalThis.cancelAnimationFrame(frameId);
      };
    }

    const previewElement = descriptionPreviewRef.current;
    if (!previewElement) {
      return;
    }

    const updateTruncationState = () => {
      setIsDescriptionPreviewTruncated(
        previewElement.scrollWidth >
          previewElement.clientWidth + TRUNCATION_EPSILON_PX
      );
    };

    const frameId = globalThis.requestAnimationFrame(updateTruncationState);

    if (typeof ResizeObserver === "undefined") {
      globalThis.addEventListener("resize", updateTruncationState);
      return () => {
        globalThis.cancelAnimationFrame(frameId);
        globalThis.removeEventListener("resize", updateTruncationState);
      };
    }

    const observer = new ResizeObserver(updateTruncationState);
    observer.observe(previewElement);
    if (previewElement.parentElement) {
      observer.observe(previewElement.parentElement);
    }

    return () => {
      globalThis.cancelAnimationFrame(frameId);
      observer.disconnect();
    };
  }, [previewText, showDescriptionPreview]);

  return (
    <>
      <header
        ref={headerRef}
        className={`${isPhoneWave ? "tw-flex tw-min-h-14 tw-items-center tw-justify-between tw-gap-3 tw-px-2 tw-pb-1 tw-pt-[max(0.25rem,env(safe-area-inset-top))]" : headerClassName} ${phoneActionGap} tw-flex-nowrap tw-border-x-0 tw-border-b tw-border-t-0 tw-border-solid tw-border-iron-800 tw-@container/wave-header ${showDescriptionPreview ? headerMinHeight : ""}`}
      >
        <div
          className={`tw-flex tw-min-w-0 tw-flex-1 tw-items-center tw-gap-x-2 ${isCondensed || isCompactWave ? "tw-self-center" : "tw-self-start tw-pt-0.5"}`}
        >
          {showBackButton && (
            <IconButton
              type="button"
              onClick={handleMobileBack}
              size={isPhoneWave ? 44 : undefined}
              layout={isPhoneWave ? undefined : backLayout}
              aria-label={t(locale, "waves.streamControls.navigation.goBack")}
            >
              <ArrowLeftIcon
                aria-hidden="true"
                className="tw-size-4 tw-flex-shrink-0"
              />
            </IconButton>
          )}
          <MyStreamWaveHeaderIdentity
            isNarrow={isNarrow}
            isPhoneWave={isPhoneWave}
            isRightSidebarOpen={isRightSidebarOpen}
            descriptionPreviewRef={descriptionPreviewRef}
            directMessageProfileHref={directMessageProfileHref}
            isCompact={isCompact}
            isDescriptionPreviewTruncated={isDescriptionPreviewTruncated}
            previewText={previewText}
            showDescriptionPreview={showDescriptionPreview}
            wave={wave}
            wavePictureContributors={wavePictureContributors}
            waveScoreLearnMoreHref={waveScoreLearnMoreHref}
            isDirectMessage={isDirectMessage}
          />
          {/* Plaintext DMs (D109): quiet label + start an encrypted chat.
              Renders nothing for other waves or with the flag off. */}
          <PlaintextDmEncryptionNotice wave={wave} compact={isCompact} />
        </div>
        <div
          className={
            isCondensed || isCompactWave
              ? centeredActionsClassName
              : actionsClassName
          }
        >
          {!isDirectMessage && !isPhoneWave && <PublicWaveEntry wave={wave} />}
          <WaveJoinCta
            wave={wave}
            tooltipId={headerActionsTooltipId}
            compact={isCompactWave}
          />
          {isPhoneWave ? (
            <>
              {phoneActionBesideJoin}
              {compactActions}
            </>
          ) : (
            <>
              {showWaveRepAction && (
                <WaveRepButton wave={wave} variant="compact" />
              )}
              {renderLeadingActions?.(actionContext)}
              {renderTrailingActions?.(actionContext)}
              {isDirectMessage && compactActions}
              <IconButton
                type="button"
                ref={searchTrigger}
                onClick={openSearch}
                onPointerEnter={preloadWaveDropsSearchModal}
                onFocus={preloadWaveDropsSearchModal}
                aria-label={searchMessagesLabel}
                data-tooltip-id={headerActionsTooltipId}
                data-tooltip-content={searchMessagesLabel}
                layout={isCompactWave ? "toolbar-compact" : "toolbar"}
              >
                <MagnifyingGlassIcon className="tw-size-4 tw-flex-shrink-0" />
              </IconButton>
              {!isDirectMessage && compactActions}
              {!isCompact && !isDirectMessage && (
                <WaveHeaderDisplayMenu
                  items={externalOverflowMenuItems}
                  tooltipId={headerActionsTooltipId}
                />
              )}
              {!isCompactWave && (
                <DisplayTimeZoneSwitch
                  variant={
                    isDirectMessage ? directTimeZoneVariant : "indicator"
                  }
                  tooltipId={headerActionsTooltipId}
                />
              )}
              <IconButton
                type="button"
                onClick={toggleRightSidebar}
                data-tooltip-id={headerActionsTooltipId}
                data-tooltip-content={
                  isCompact ? rightSidebarCompactLabel : rightSidebarActionLabel
                }
                layout={isCompactWave ? "toolbar-compact" : "toolbar"}
                aria-label={
                  isCompact ? rightSidebarCompactLabel : rightSidebarActionLabel
                }
                aria-controls={
                  isRightSidebarOpen ? BRAIN_RIGHT_SIDEBAR_ID : undefined
                }
                aria-expanded={isRightSidebarOpen}
                aria-pressed={isRightSidebarOpen}
              >
                <ChevronDoubleLeftIcon
                  strokeWidth={2}
                  aria-hidden="true"
                  className={`tw-size-4 tw-flex-shrink-0 tw-transition tw-duration-300 ${
                    isRightSidebarOpen
                      ? "tw-rotate-180 desktop-hover:group-hover:tw-translate-x-0.5"
                      : "tw-rotate-0 desktop-hover:group-hover:-tw-translate-x-0.5"
                  }`}
                />
              </IconButton>
            </>
          )}
        </div>
      </header>
      <MyStreamActionTooltip id={headerActionsTooltipId} />
      {pilot.panel}
    </>
  );
}
