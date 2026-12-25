"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/wave-stream-controls";
import { isAuthResolving } from "@/components/auth/authResolution";
import AuthLoadingPlaceholder from "@/components/auth/AuthLoadingPlaceholder";
import React, {
  useRef,
  useEffect,
  useContext,
  useEffectEvent,
  useMemo,
} from "react";
import { usePhoneNavigationScreenActive } from "@/contexts/PhoneNavigationScreenContext";
import { useLegacyDmClosed } from "@/components/e2ee/legacy/useLegacyDmClosed";
import type { UnifiedWavesListWavesHandle } from "../left-sidebar/waves/UnifiedWavesListWaves";
import UnifiedWavesListWaves from "../left-sidebar/waves/UnifiedWavesListWaves";
import { UnifiedWavesListLoader } from "../left-sidebar/waves/UnifiedWavesListLoader";
import UnifiedWavesListEmpty from "../left-sidebar/waves/UnifiedWavesListEmpty";
import BrainLeftSidebarCreateADirectMessageButton from "../left-sidebar/BrainLeftSidebarCreateADirectMessageButton";
import { useMyStream } from "@/contexts/wave/MyStreamContext";
import { AuthContext } from "@/components/auth/Auth";
import { useSeizeConnectContext } from "@/components/auth/SeizeConnectContext";
import UserSetUpProfileCta from "@/components/user/utils/set-up-profile/UserSetUpProfileCta";
import useDeviceInfo from "@/hooks/useDeviceInfo";
import ConnectWallet from "@/components/common/ConnectWallet";
import Image from "next/image";

interface DirectMessagesListProps {
  readonly phoneRows?: boolean;
  readonly scrollContainerRef: React.RefObject<HTMLDivElement | null>;
}

const DirectMessagesList: React.FC<DirectMessagesListProps> = ({
  scrollContainerRef,
  phoneRows = false,
}) => {
  const locale = useBrowserLocale();
  const screenActive = usePhoneNavigationScreenActive();
  const { hasValidWalletAuth, connectionState } = useSeizeConnectContext();
  const { connectedProfile, fetchingProfile } = useContext(AuthContext);
  const { isApp } = useDeviceInfo();
  // Closed unencrypted DMs are deleted: no list, loader or empty state.
  const legacyDmsClosed = useLegacyDmClosed();

  const listRef = useRef<UnifiedWavesListWavesHandle>(null);
  const hasFetchedRef = useRef(false);
  const { directMessages, registerWave, requestDirectMessagesList } =
    useMyStream();
  const { list, hasNextPage, isFetchingNextPage, isFetching, fetchNextPage } =
    directMessages;
  const hasDirectMessages = list.length > 0;

  useEffect(() => requestDirectMessagesList(), [requestDirectMessagesList]);

  useEffect(() => {
    hasFetchedRef.current = false;
  }, [hasNextPage, isFetchingNextPage]);

  const fetchNextPageIfNeeded = useEffectEvent(() => {
    if (!hasNextPage || isFetchingNextPage || hasFetchedRef.current) {
      return;
    }

    hasFetchedRef.current = true;
    fetchNextPage();
  });

  useEffect(() => {
    const listHandle = listRef.current;
    const sentinel = listHandle?.sentinelRef.current;

    if (!screenActive || !sentinel || !hasNextPage || isFetchingNextPage) {
      return;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          fetchNextPageIfNeeded();
        }
      },
      {
        root: listHandle.containerRef.current,
        rootMargin: "100px",
      }
    );

    observer.observe(sentinel);

    return () => observer.disconnect();
  }, [screenActive, hasNextPage, isFetchingNextPage, hasDirectMessages]);

  const shouldShowPlaceholder =
    !hasValidWalletAuth || !connectedProfile?.handle;
  const wavesWithPinned = useMemo(
    () => list.map((w) => ({ ...w, isPinned: false })),
    [list]
  );

  if (isAuthResolving(connectionState, fetchingProfile))
    return <AuthLoadingPlaceholder />;

  if (shouldShowPlaceholder) {
    if (!hasValidWalletAuth) {
      return <ConnectWallet />;
    }

    const placeholderContent = (
      <>
        <h1 className="tw-text-xl tw-font-bold">
          {t(locale, "waves.streamControls.profileSetup.requiredHeading")}
        </h1>
        <UserSetUpProfileCta />
      </>
    );

    return (
      <div
        id="my-stream-connect"
        className="tailwind-scope tw-flex tw-h-full tw-flex-col tw-items-center tw-justify-center tw-gap-8 tw-p-6 md:tw-flex-row"
      >
        <Image
          unoptimized
          priority
          loading="eager"
          src="https://d3lqz0a4bldqgf.cloudfront.net/images/scaled_x450/0x33FD426905F149f8376e227d0C9D3340AaD17aF1/279.WEBP"
          alt={t(locale, "waveStreamControls.brainLabel")}
          width={304}
          height={450}
          className="tw-h-auto tw-max-w-[30vw] tw-rounded-md tw-shadow-lg md:tw-max-w-[200px]"
        />
        <div className="tw-flex tw-flex-col tw-items-center tw-gap-4 tw-text-center md:tw-items-start md:tw-text-left">
          {placeholderContent}
        </div>
      </div>
    );
  }

  if (legacyDmsClosed) {
    // The app's messages screen lists only the encrypted chats above.
    if (isApp) return null;
    return (
      <div className="tw-mb-4">
        <div className="tw-h-full tw-rounded-xl tw-bg-iron-950 tw-py-4 tw-ring-1 tw-ring-inset tw-ring-iron-800">
          <div className="tw-px-4">
            <BrainLeftSidebarCreateADirectMessageButton />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="tw-mb-4">
      <div
        className={
          isApp
            ? "tw-h-full tw-bg-transparent tw-py-1"
            : "tw-h-full tw-rounded-xl tw-bg-iron-950 tw-py-4 tw-ring-1 tw-ring-inset tw-ring-iron-800"
        }
      >
        {!isApp && (
          <div className="tw-mb-4 tw-px-4">
            <BrainLeftSidebarCreateADirectMessageButton />
          </div>
        )}

        {hasDirectMessages && (
          <UnifiedWavesListWaves
            ref={listRef}
            waves={wavesWithPinned}
            onHover={registerWave}
            hideToggle
            hidePin
            hideHeaders
            scrollContainerRef={scrollContainerRef}
            isDirectMessage
            phoneRows={phoneRows}
          />
        )}

        <UnifiedWavesListLoader
          isFetching={isFetching && list.length === 0}
          isFetchingNextPage={isFetchingNextPage}
        />

        <UnifiedWavesListEmpty
          sortedWaves={list}
          isFetching={isFetching}
          isFetchingNextPage={isFetchingNextPage}
          emptyMessage={t(locale, "waves.streamControls.messages.emptyState")}
        />
      </div>
    </div>
  );
};

export default DirectMessagesList;
