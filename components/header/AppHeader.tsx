"use client";

import { Bars3Icon, EllipsisVerticalIcon } from "@heroicons/react/24/outline";
import clsx from "clsx";
import Image from "next/image";
import { useParams, usePathname, useSearchParams } from "next/navigation";
import { useContext, useState, type ReactNode } from "react";
import { CompactMenu } from "@/components/compact-menu";
import DeviceSecurityStatus from "@/components/device-signing/DeviceSecurityStatus";
import { getScaledImageUri, ImageScale } from "@/helpers/image.helpers";
import { DEFAULT_CONNECTED_PROFILE_FALLBACK_PFP } from "@/constants/constants";
import { useNavigationHistoryContext } from "@/contexts/NavigationHistoryContext";
import { usePhoneNavigationScreen } from "@/contexts/PhoneNavigationScreenContext";
import {
  type HeaderWaveDropAction,
  useHeaderContext,
} from "@/contexts/HeaderContext";
import { useMyStreamOptional } from "@/contexts/wave/MyStreamContext";
import { capitalizeEveryWord, formatAddress } from "@/helpers/Helpers";
import { useIdentity } from "@/hooks/useIdentity";
import useCapacitor from "@/hooks/useCapacitor";
import { useWave } from "@/hooks/useWave";
import { useWaveViewMode } from "@/hooks/useWaveViewMode";
import { useAuth } from "../auth/Auth";
import { getConnectionProfileIndicator } from "../auth/connection-state-indicator";
import { useSeizeConnectContext } from "../auth/SeizeConnectContext";
import BackButton from "../navigation/BackButton";
import {
  DEFAULT_BACK_HREF,
  sanitizeReturnTo,
} from "@/components/waves/discovery/wave-score-transparency/scoreUtils";
import Spinner from "../utils/Spinner";
import AppSidebar from "./AppSidebar";
import HeaderSearchButton from "./header-search/HeaderSearchButton";
import HeaderPageShareButton from "./share/HeaderPageShareButton";
import { isPageShareSupported } from "./share/page-share-support";
import HeaderActionButtons from "./HeaderActionButtons";
import NetworkHealthCTA from "./NetworkHealthCTA";
import { useWaveShareCopyAction } from "@/hooks/waves/useWaveShareCopyAction";
import { useWaveInformation } from "@/contexts/WaveInformationContext";
import TranslationNotice from "@/components/i18n/DeferredTranslationNotice";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import type { MessageLocale } from "@/i18n/locales";
import { getMessageLocale, t, type MessageKey } from "@/i18n/messages";
import { getDirectMessageProfileHref } from "@/helpers/waves/direct-message-profile.helpers";
import {
  getProfileCollectedReturnContext,
  getProfileCollectedTokenReturnContext,
  PROFILE_COLLECTED_RETURN_PARAM,
} from "@/helpers/profile-collected-navigation";
import { getWaveDescriptionPreviewText } from "@/helpers/waves/waveDescriptionPreview";
import type { ApiWave } from "@/generated/models/ApiWave";
import { getActiveViewFromUrl } from "../navigation/ViewContext";
import {
  getActiveWaveIdFromUrl,
  isMessageComposePathname,
} from "@/helpers/navigation.helpers";
import {
  isProfilePreferencesEntry,
  PREFERENCES_ENTRY_SOURCE_PARAM,
} from "@/helpers/preferences-navigation";
import {
  getAppHeaderMoreMenuItems,
  type HeaderMoreMenuItem,
} from "./app-header-more-menu-items";
import { useHeaderActiveWave } from "./app-header-wave-preview";
import { AppHeaderMenuActionContext } from "./AppHeaderMenuActionContext";
import HeaderTitleContent from "./AppHeaderTitleContent";
import WaveJoinCta from "@/components/waves/header/WaveJoinCta";
import PhoneWaveHeaderActions, {
  HeaderDropActionButton,
} from "./PhoneWaveHeaderActions";
import { useProfileDoubleActivate } from "./useProfileDoubleActivate";
import WavesHeaderMoreMenu from "./WavesHeaderMoreMenu";
import { PHONE_WAVES_LAYOUT_QUERY } from "@/constants/waves-layout";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import {
  PROFILE_WAVES_FEED_HREF,
  returnsToProfileWavesFeed,
} from "@/helpers/waves/profile-feed-navigation";

const COLLECTION_TITLES: Readonly<Partial<Record<string, MessageKey>>> = {
  "the-memes": "navigation.nfts.theMemes",
  "6529-gradient": "navigation.nfts.gradient",
  "meme-lab": "navigation.nfts.memeLab",
  nextgen: "navigation.nfts.nextGen",
};

interface HeaderConnectedAccount {
  readonly address: string;
  readonly isActive: boolean;
}

interface HeaderProfileSource {
  readonly pfp?: string | null;
}

interface HeaderActiveProfileProxySource {
  readonly created_by: HeaderProfileSource;
}

interface HeaderConnectedProfileSource {
  readonly pfp?: string | null;
}

const sliceString = (str: string, length: number): string => {
  if (str.length <= length) return str;
  const half = Math.floor(length / 2);
  return `${str.slice(0, half)}...${str.slice(-half)}`;
};

const getCollectionTitle = (
  basePath: string,
  pageTitle: string,
  locale: MessageLocale
): string | null => {
  const prefix = Object.hasOwn(COLLECTION_TITLES, basePath)
    ? COLLECTION_TITLES[basePath]
    : undefined;
  if (prefix && !Number.isNaN(Number(pageTitle))) {
    return t(locale, "interface.headerCollectionToken", {
      collection: t(locale, prefix),
      tokenId: pageTitle,
    });
  }
  return null;
};

const getRememesTitle = (
  pathSegments: string[],
  locale: MessageLocale
): string | null => {
  if (pathSegments[0] !== "rememes") return null;
  const contract = pathSegments[1];
  const tokenId = pathSegments[2];
  if (contract && tokenId) {
    return t(locale, "interface.headerRememeToken", {
      contract: formatAddress(contract),
      tokenId: sliceString(tokenId, 10),
    });
  }
  return null;
};

const getDropForgeTitle = (
  pathSegments: string[],
  locale: MessageLocale
): string | null => {
  if (pathSegments[0] !== "drop-forge") {
    return null;
  }

  const section = pathSegments[1];
  const claimId = pathSegments[2];

  if (section === "craft") {
    return claimId
      ? t(locale, "interface.headerCraftClaim", { claimId })
      : t(locale, "interface.headerCraft");
  }

  if (section === "launch") {
    return claimId
      ? t(locale, "interface.headerLaunchClaim", { claimId })
      : t(locale, "interface.headerLaunch");
  }

  return null;
};

const getHeaderTitle = ({
  locale,
  pathname,
  waveId,
  wave,
  isWaveResolving,
  isWavesRoute,
  isMessagesRoute,
  basePath,
  pageTitle,
  pathSegments,
}: {
  readonly locale: MessageLocale;
  readonly pathname: string;
  readonly waveId: string | null;
  readonly wave: { readonly name?: string | null } | null | undefined;
  readonly isWaveResolving: boolean;
  readonly isWavesRoute: boolean;
  readonly isMessagesRoute: boolean;
  readonly basePath: string;
  readonly pageTitle: string;
  readonly pathSegments: string[];
}): ReactNode => {
  if (pathname === "/waves/create" || (isWavesRoute && !waveId)) {
    return t(locale, "navigation.primary.waves");
  }
  if (isMessagesRoute && !waveId) return t(locale, "quickDm.listTitle");
  if (waveId) {
    if (isWaveResolving) return <Spinner />;
    return wave?.name;
  }

  const collectionTitle = getCollectionTitle(basePath, pageTitle, locale);
  if (collectionTitle) return collectionTitle;

  const rememesTitle = getRememesTitle(pathSegments, locale);
  if (rememesTitle) return rememesTitle;

  const dropForgeTitle = getDropForgeTitle(pathSegments, locale);
  if (dropForgeTitle) return dropForgeTitle;

  return sliceString(capitalizeEveryWord(pageTitle), 20);
};

const getHeaderProfilePfp = ({
  activeProfileProxy,
  profile,
}: {
  readonly activeProfileProxy:
    | HeaderActiveProfileProxySource
    | null
    | undefined;
  readonly profile: HeaderConnectedProfileSource | null | undefined;
}): string | null => {
  if (activeProfileProxy) {
    return activeProfileProxy.created_by.pfp ?? null;
  }

  return profile?.pfp ?? null;
};

const getHasUnreadOnOtherConnectedProfiles = ({
  connectedAccounts,
  connectedAccountUnreadNotifications,
}: {
  readonly connectedAccounts: readonly HeaderConnectedAccount[];
  readonly connectedAccountUnreadNotifications: Readonly<
    Record<string, number>
  >;
}): boolean =>
  connectedAccounts.some(
    (account) =>
      !account.isActive &&
      (connectedAccountUnreadNotifications[account.address.toLowerCase()] ??
        0) > 0
  );

function getDirectActionLabel(
  item: HeaderMoreMenuItem | null
): string | undefined {
  if (!item || item.kind === "section") {
    return undefined;
  }

  if (item.ariaLabel) {
    return item.ariaLabel;
  }

  return typeof item.label === "string" ? item.label : undefined;
}

const HeaderMoreMenu = ({
  items,
}: {
  readonly items: readonly HeaderMoreMenuItem[];
}) => {
  const locale = useBrowserLocale();
  if (items.length === 0) {
    return null;
  }

  const onlyItem = items.length === 1 ? (items[0] ?? null) : null;
  const directActionLabel = getDirectActionLabel(onlyItem);
  if (
    onlyItem &&
    onlyItem.kind !== "section" &&
    onlyItem.renderAsDirectButton &&
    directActionLabel
  ) {
    return (
      <button
        type="button"
        aria-label={directActionLabel}
        title={directActionLabel}
        onClick={onlyItem.onSelect}
        disabled={onlyItem.disabled}
        aria-busy={onlyItem.directActionActive ? "true" : undefined}
        className={clsx(
          "tw-flex tw-size-9 tw-flex-shrink-0 tw-items-center tw-justify-center tw-rounded-lg tw-border-0 tw-shadow-sm tw-transition tw-duration-300 tw-ease-out focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-400 disabled:tw-cursor-not-allowed disabled:tw-opacity-50",
          onlyItem.directActionActive
            ? "tw-scale-95 tw-bg-iron-800 tw-text-iron-50 tw-ring-1 tw-ring-primary-400"
            : "tw-bg-black tw-text-iron-300 hover:tw-text-iron-50"
        )}
      >
        {onlyItem.directIcon ?? onlyItem.icon}
      </button>
    );
  }

  return (
    <CompactMenu
      aria-label={t(locale, "header.moreActions")}
      className="tw-flex-shrink-0"
      unstyledTrigger
      triggerClassName="tw-flex tw-size-9 tw-items-center tw-justify-center tw-rounded-lg tw-border-0 tw-bg-black tw-text-iron-300 tw-shadow-sm tw-transition tw-duration-300 tw-ease-out hover:tw-text-iron-50 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-400"
      trigger={
        <>
          <span className="tw-sr-only">{t(locale, "header.moreActions")}</span>
          <EllipsisVerticalIcon className="tw-size-5 tw-flex-shrink-0" />
        </>
      }
      items={items}
      menuWidthClassName="tw-w-56"
    />
  );
};

const getHeaderDropAction = ({
  activeWave,
  waveDropAction,
}: {
  readonly activeWave: ApiWave | null;
  readonly waveDropAction: HeaderWaveDropAction | null;
}): HeaderWaveDropAction | null => {
  if (!activeWave || waveDropAction?.waveId !== activeWave.id) {
    return null;
  }

  return waveDropAction;
};

const switchToNextConnectedAccount = ({
  connectedAccounts,
  seizeSwitchConnectedAccount,
  onFailure,
}: {
  readonly connectedAccounts: readonly HeaderConnectedAccount[];
  readonly seizeSwitchConnectedAccount: (address: string) => void;
  readonly onFailure: (error: unknown) => void;
}): boolean => {
  if (connectedAccounts.length < 2) {
    return false;
  }

  const activeIndex = connectedAccounts.findIndex(
    (account) => account.isActive
  );
  const currentIndex = Math.max(activeIndex, 0);
  const nextAccount =
    connectedAccounts[(currentIndex + 1) % connectedAccounts.length];

  if (!nextAccount) {
    return false;
  }

  try {
    seizeSwitchConnectedAccount(nextAccount.address);
    return true;
  } catch (error) {
    onFailure(error);
    return false;
  }
};

export default function AppHeader() {
  const onOpenMenu = useContext(AppHeaderMenuActionContext);
  const locale = useBrowserLocale();
  const [menuOpen, setMenuOpen] = useState(false);
  const myStream = useMyStreamOptional();
  const { waveDropAction } = useHeaderContext();
  const { isCapacitor } = useCapacitor();
  // react-doctor-disable-next-line react-doctor/nextjs-no-use-search-params-without-suspense
  const currentSearchParams = useSearchParams();
  const retainedScreen = usePhoneNavigationScreen();
  const searchParams = retainedScreen?.searchParams ?? currentSearchParams;
  const {
    address,
    hasValidWalletAuth,
    isConnected,
    connectedAccounts,
    connectedAccountUnreadNotifications,
    seizeSwitchConnectedAccount,
  } = useSeizeConnectContext();
  const { connectedProfile, activeProfileProxy } = useAuth();
  const currentPathname = usePathname();
  const pathname = retainedScreen?.pathname ?? currentPathname;
  const params = useParams();
  const { canGoBack } = useNavigationHistoryContext();
  const information = useWaveInformation();
  const { profile } = useIdentity({
    handleOrWallet: address ?? null,
    initialProfile: null,
  });

  const pfp = getHeaderProfilePfp({ activeProfileProxy, profile });
  const resolvedPfp = pfp
    ? getScaledImageUri(pfp, ImageScale.W_AUTO_H_50)
    : null;
  const menuAvatarSrc = resolvedPfp ?? DEFAULT_CONNECTED_PROFILE_FALLBACK_PFP;

  const connectionIndicator = getConnectionProfileIndicator({
    locale,
    isAuthenticated: hasValidWalletAuth,
    isConnected,
  });
  const hasUnreadOnOtherConnectedProfiles =
    getHasUnreadOnOtherConnectedProfiles({
      connectedAccounts,
      connectedAccountUnreadNotifications,
    });

  const pathSegments = pathname.split("/").filter(Boolean);
  const basePath = pathSegments[0] ?? "";
  const pageTitle =
    pathSegments
      .at(-1)
      ?.replaceAll(/[-_]/g, " ")
      .replace(/^./, (c) => c.toUpperCase()) ??
    t(locale, "navigation.primary.home");

  const { activeWave, headerWavePreview, isWaveResolving, waveId } =
    useHeaderActiveWave(myStream, retainedScreen ? null : undefined);
  const headerDropAction = getHeaderDropAction({ activeWave, waveDropAction });

  const { viewMode, toggleViewMode } = useWaveViewMode(waveId ?? "");
  const { isRankWave, isApproveWave, isMemesWave, isDm } = useWave(activeWave);
  const directMessageProfileHref = getDirectMessageProfileHref({
    isDirectMessage: isDm,
    identity: activeWave?.name,
    connectedProfile,
    activeProfileProxyCreatedBy: activeProfileProxy?.created_by,
  });
  const showGalleryToggle = Boolean(
    activeWave && !isRankWave && !isApproveWave && !isMemesWave && !isDm
  );
  const showWaveLinkAction = Boolean(activeWave && !isDm);
  const previewText = getWaveDescriptionPreviewText(activeWave);
  const {
    mode: waveLinkActionMode,
    label: waveLinkActionLabel,
    feedbackState: waveLinkActionFeedbackState,
    isSharing: isWaveLinkSharing,
    onClick: handleWaveLinkActionClick,
  } = useWaveShareCopyAction({
    waveId: waveId ?? "",
    waveName: activeWave?.name ?? "",
    isDirectMessage: activeWave ? isDm : false,
    showShareFeedback: !isCapacitor,
  });
  const isWavesRoute = pathname === "/waves" || pathname.startsWith("/waves/");
  const isMessagesRoute =
    pathname === "/messages" || pathname.startsWith("/messages/");
  const isHomeRoute = pathname === "/";

  const isMessageCompose = isMessageComposePathname(pathname);
  const isCreateRoute = pathname === "/waves/create" || isMessageCompose;
  const isInsideWave = !!waveId;
  const isPhoneWidth = useMediaQuery(PHONE_WAVES_LAYOUT_QUERY);
  const isPhoneWave =
    isCapacitor && isPhoneWidth && isInsideWave && isWavesRoute && !isDm;
  const waveScoreQuery = isPhoneWave
    ? new URLSearchParams({
        returnTo: searchParams.size ? `${pathname}?${searchParams}` : pathname,
      }).toString()
    : "";
  const waveParam = getActiveWaveIdFromUrl({ pathname, searchParams });
  const activeView = getActiveViewFromUrl({
    activeWaveId: waveParam,
    searchParams,
  });
  const isProfileWavesFeedView =
    isCapacitor &&
    pathname === "/waves" &&
    !waveParam &&
    searchParams.get("view") === "profile-feed";
  const isWavesDirectory =
    isCapacitor &&
    pathname === "/waves" &&
    !waveParam &&
    activeView !== "messages" &&
    searchParams.get("view") !== "notifications" &&
    searchParams.get("view") !== "profile-feed";
  const showPageShareAction =
    isCapacitor &&
    !isInsideWave &&
    isPageShareSupported({ activeView, pathname, surface: "mobile" });

  const isProfilePage = typeof params["user"] === "string";
  const preferencesProfileReturnTo =
    isCapacitor &&
    pathname === "/preferences" &&
    isProfilePreferencesEntry(
      searchParams.get(PREFERENCES_ENTRY_SOURCE_PARAM)
    ) &&
    connectedProfile?.handle
      ? `/${encodeURIComponent(connectedProfile.handle)}`
      : null;
  const isNativeCollectRoute =
    isCapacitor && (pathname === "/collect" || pathname === "/collect/orders");
  const isNativeWalletTool =
    isCapacitor &&
    (pathname === "/safe-collecting" ||
      pathname === "/safe-collecting/wallet-checker");
  const profileCollectedReturnContext = isCapacitor
    ? getProfileCollectedTokenReturnContext({
        pathname,
        returnTo: searchParams.get(PROFILE_COLLECTED_RETURN_PARAM),
      })
    : null;
  const collectProfileReturnContext = isNativeCollectRoute
    ? getProfileCollectedReturnContext(
        searchParams.get(PROFILE_COLLECTED_RETURN_PARAM)
      )
    : null;

  const isWaveScorePage = isCapacitor && pathname === "/network/wave-score";
  const waveScoreFallbackHref = canGoBack ? undefined : DEFAULT_BACK_HREF;
  const waveScoreReturnTo = isWaveScorePage
    ? (sanitizeReturnTo(searchParams.get("returnTo")) ?? waveScoreFallbackHref)
    : undefined;
  const discoveryFeedReturnTo =
    isCapacitor &&
    pathname === "/discover" &&
    returnsToProfileWavesFeed(searchParams)
      ? PROFILE_WAVES_FEED_HREF
      : undefined;

  const showBackButton =
    Boolean(information?.returnFromNavigation) ||
    isInsideWave ||
    isCreateRoute ||
    isProfileWavesFeedView ||
    discoveryFeedReturnTo !== undefined ||
    isWaveScorePage ||
    preferencesProfileReturnTo !== null ||
    profileCollectedReturnContext !== null ||
    collectProfileReturnContext !== null ||
    ((isNativeCollectRoute || isNativeWalletTool || isProfilePage) &&
      canGoBack);
  const pfpImage = (
    <div className="tw-relative tw-h-10 tw-w-10 tw-flex-shrink-0">
      <div
        className={`tw-relative tw-h-10 tw-w-10 tw-overflow-hidden tw-rounded-full ${connectionIndicator.avatarClassName}`}
        title={connectionIndicator.title}
      >
        <Image
          src={menuAvatarSrc}
          alt={t(locale, "interface.profilePicture")}
          lang={getMessageLocale(locale, "interface.profilePicture")}
          width={40}
          height={40}
          className={`tw-h-full tw-w-full tw-bg-iron-900 ${
            resolvedPfp ? "tw-object-contain" : "tw-object-cover tw-grayscale"
          }`}
        />
        {connectionIndicator.overlayClassName && (
          <div
            className={`tw-pointer-events-none tw-absolute tw-inset-0 tw-rounded-full ${connectionIndicator.overlayClassName}`}
          />
        )}
      </div>
      {!menuOpen && hasValidWalletAuth && !activeProfileProxy && (
        <DeviceSecurityStatus presentation="mobile-badge" />
      )}
      {hasUnreadOnOtherConnectedProfiles && (
        <div
          className="tw-absolute tw-right-[-3px] tw-top-[-3px] tw-size-3 tw-rounded-full tw-bg-indigo-500 tw-shadow-sm"
          aria-hidden="true"
        />
      )}
    </div>
  );

  const pfpElement = address ? (
    pfpImage
  ) : (
    <Bars3Icon className="tw-size-6 tw-flex-shrink-0" />
  );
  const hasMultipleConnectedAccounts = connectedAccounts.length > 1;
  const menuLabel =
    !onOpenMenu && hasMultipleConnectedAccounts
      ? "webSidebar.accountMenu.openWithSwitchAriaLabel"
      : "header.menu.open";
  const openMenu = () => setMenuOpen(true);
  const closeMenu = () => setMenuOpen(false);
  const switchConnectedAccount = () =>
    switchToNextConnectedAccount({
      connectedAccounts,
      seizeSwitchConnectedAccount,
      onFailure: (error) => {
        console.error("Failed to switch connected account from header", error);
      },
    });
  const { onProfileActivate, profileButtonRef } = useProfileDoubleActivate({
    canSwitchAccount: hasMultipleConnectedAccounts,
    openMenu,
    closeMenu,
    switchConnectedAccount,
  });

  const finalTitle = getHeaderTitle({
    locale,
    pathname,
    waveId,
    wave: headerWavePreview,
    isWaveResolving,
    isWavesRoute,
    isMessagesRoute,
    basePath,
    pageTitle,
    pathSegments,
  });
  const appHeaderMoreMenuItems = getAppHeaderMoreMenuItems({
    locale,
    handleWaveLinkActionClick,
    isWaveLinkSharing,
    showGalleryToggle,
    showWaveLinkAction,
    toggleViewMode,
    viewMode,
    waveLinkActionFeedbackState,
    waveLinkActionLabel,
    waveLinkActionMode,
  });

  let rightActions: ReactNode;
  if (isPhoneWave) {
    rightActions = activeWave && (
      <div className="tw-ml-2 tw-flex tw-shrink-0 tw-items-center tw-gap-1">
        <WaveJoinCta wave={activeWave} variant="app-header" />
        {isMemesWave && headerDropAction?.canOpen && (
          <HeaderDropActionButton action={headerDropAction} compactSubmit />
        )}
      </div>
    );
  } else if (isMessageCompose) {
    rightActions = (
      <span aria-hidden="true" className="tw-w-10 tw-flex-shrink-0" />
    );
  } else {
    rightActions = (
      <div
        className={clsx(
          "tw-flex tw-flex-shrink-0 tw-items-center tw-justify-end",
          isWavesDirectory && "tw-justify-self-end",
          (isInsideWave && isWavesRoute) || (isMessagesRoute && !isInsideWave)
            ? "tw-gap-x-2"
            : "tw-gap-x-0.5"
        )}
      >
        {activeWave && isInsideWave && (
          <WaveJoinCta wave={activeWave} variant="app-header" />
        )}
        <HeaderDropActionButton
          action={headerDropAction}
          compactSubmit={isMemesWave}
        />
        {isHomeRoute && (
          <NetworkHealthCTA
            className={isCapacitor ? undefined : "md:tw-hidden"}
          />
        )}
        <div
          className={clsx(
            "tw-flex-shrink-0",
            isInsideWave && isWavesRoute && "empty:tw-hidden"
          )}
        >
          <HeaderActionButtons />
        </div>
        {!isWavesDirectory && showPageShareAction && (
          <div className="tw-flex-shrink-0">
            <HeaderPageShareButton isCapacitor={isCapacitor} />
          </div>
        )}
        {!isCapacitor && onOpenMenu && (
          <TranslationNotice locale={locale} compact />
        )}
        {!isCreateRoute && !isWavesDirectory && (
          <div className="tw-flex-shrink-0">
            <HeaderSearchButton
              wave={
                isInsideWave && (isWavesRoute || isMessagesRoute)
                  ? activeWave
                  : null
              }
            />
          </div>
        )}
        {isWavesDirectory ? (
          <WavesHeaderMoreMenu
            isCapacitor={isCapacitor}
            showPageShareAction={showPageShareAction}
          />
        ) : (
          <HeaderMoreMenu items={appHeaderMoreMenuItems} />
        )}
      </div>
    );
  }

  return (
    <div className="tw-w-full tw-bg-black tw-pt-[env(safe-area-inset-top,0px)] tw-text-iron-50 tw-@container/phone-wave-actions">
      <div
        className={clsx(
          "tw-items-center",
          isPhoneWave
            ? "tw-min-h-14 tw-gap-1 tw-px-2 tw-py-1"
            : "tw-h-16 tw-gap-x-2 tw-px-4",
          isWavesDirectory
            ? "tw-flex min-[360px]:tw-grid min-[360px]:tw-grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]"
            : "tw-flex tw-justify-between"
        )}
      >
        <div
          className={clsx(
            "tw-flex tw-shrink-0 tw-items-center tw-justify-center",
            isPhoneWave ? "tw-size-11" : "tw-size-10"
          )}
        >
          {showBackButton ? (
            <BackButton
              key={`${pathname}?${searchParams.toString()}`}
              returnTo={
                preferencesProfileReturnTo ??
                profileCollectedReturnContext?.href ??
                collectProfileReturnContext?.href ??
                waveScoreReturnTo ??
                discoveryFeedReturnTo ??
                (isProfileWavesFeedView ? "/waves" : undefined)
              }
            />
          ) : (
            <button
              ref={profileButtonRef}
              type="button"
              aria-label={t(locale, menuLabel)}
              lang={getMessageLocale(locale, menuLabel)}
              aria-haspopup={onOpenMenu === null ? "dialog" : undefined}
              aria-expanded={onOpenMenu === null ? menuOpen : undefined}
              onClick={onOpenMenu ?? onProfileActivate}
              className="tw-flex tw-h-10 tw-w-10 tw-items-center tw-justify-center tw-rounded-full tw-border tw-border-solid tw-border-transparent tw-bg-transparent focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-400"
            >
              {pfpElement}
            </button>
          )}
        </div>
        <div
          className={clsx(
            "tw-flex tw-min-w-0 tw-flex-1 tw-items-center tw-gap-2",
            isInsideWave ? "tw-justify-start" : "tw-justify-center"
          )}
        >
          {isMessageCompose ? (
            <h1 className="tw-m-0 tw-text-base tw-font-semibold tw-tracking-tight">
              {t(locale, "quickDm.createModalTitle")}
            </h1>
          ) : (
            <HeaderTitleContent
              displayWave={headerWavePreview}
              activeWave={activeWave}
              isDm={isDm}
              directMessageProfileHref={directMessageProfileHref}
              previewText={previewText}
              finalTitle={finalTitle}
              phoneWave={isPhoneWave}
              scoreLearnMoreHref={
                isPhoneWave
                  ? `/network/wave-score?${waveScoreQuery}`
                  : undefined
              }
            />
          )}
        </div>
        {rightActions}
        {/* Rotation hides phone actions while keeping their open dialogs mounted. */}
        {activeWave && isCapacitor && isInsideWave && isWavesRoute && !isDm && (
          <div
            hidden={!isPhoneWave}
            className={
              isPhoneWave
                ? "tw-flex tw-shrink-0 tw-items-center tw-gap-1"
                : undefined
            }
          >
            <PhoneWaveHeaderActions
              key={activeWave.id}
              wave={activeWave}
              dropAction={headerDropAction}
              items={appHeaderMoreMenuItems}
              showBoostedDropsOptions={!isMemesWave}
              showActions={isPhoneWave}
            />
          </div>
        )}
      </div>
      {onOpenMenu === null && (
        <AppSidebar open={menuOpen} onClose={closeMenu} />
      )}
    </div>
  );
}
