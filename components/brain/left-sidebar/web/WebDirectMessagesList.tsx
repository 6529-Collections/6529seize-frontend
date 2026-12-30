"use client";

import "@/i18n/namespaces/wave-stream-controls";
import { isAuthResolving } from "@/components/auth/authResolution";
import AuthLoadingPlaceholder from "@/components/auth/AuthLoadingPlaceholder";
import { E2eeMessagesSection } from "@/components/e2ee/sidebar/E2eeMessagesSection";
import { useLegacyDmClosed } from "@/components/e2ee/legacy/useLegacyDmClosed";
import PreferencesGearLink from "@/components/preferences/PreferencesGearLink";
import { isE2eeEnabled } from "@/config/e2eeEnv";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import useCreateModalState from "@/hooks/useCreateModalState";
import { usePhoneMessagesLayout } from "@/hooks/usePhoneMessagesLayout";
import { usePathname } from "next/navigation";
import useIsTouchDevice from "@/hooks/useIsTouchDevice";
import { faPaperPlane } from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { PlusIcon } from "@heroicons/react/24/outline";
import Image from "next/image";
import React, { useContext, useEffect, useRef, type ReactNode } from "react";
import { Tooltip as ReactTooltip } from "react-tooltip";
import { useMyStream } from "../../../../contexts/wave/MyStreamContext";
import { useInfiniteScroll } from "../../../../hooks/useInfiniteScroll";
import { AuthContext } from "../../../auth/Auth";
import { useSeizeConnectContext } from "../../../auth/SeizeConnectContext";
import HeaderUserConnect from "../../../header/user/HeaderUserConnect";
import UserSetUpProfileCta from "../../../user/utils/set-up-profile/UserSetUpProfileCta";
import Button from "../../../utils/button/Button";
import UnifiedWavesListEmpty from "../waves/UnifiedWavesListEmpty";
import { UnifiedWavesListLoader } from "../waves/UnifiedWavesListLoader";
import WebUnifiedWavesListWaves from "./WebUnifiedWavesListWaves";

interface WebDirectMessagesListProps {
  readonly scrollContainerRef: React.RefObject<HTMLElement | null>;
  readonly isCollapsed?: boolean | undefined;
}

const WebDirectMessagesList: React.FC<WebDirectMessagesListProps> = ({
  scrollContainerRef,
  isCollapsed = false,
}) => {
  const { hasValidWalletAuth, connectionState } = useSeizeConnectContext();
  const { connectedProfile, fetchingProfile } = useContext(AuthContext);
  const { openDirectMessage, isApp } = useCreateModalState();
  const isTouchDevice = useIsTouchDevice();
  const phone = usePhoneMessagesLayout();
  const pathname = usePathname();
  const phoneRows = phone && pathname === "/messages" && !isCollapsed;
  const locale = useBrowserLocale();
  const unifiedCompose = isE2eeEnabled();
  const createLabel = t(
    locale,
    unifiedCompose
      ? "quickDm.createModalTitle"
      : "quickDm.newDirectMessageAriaLabel"
  );

  const shouldRenderCreateDirectMessage = !isApp;

  const sentinelRef = useRef<HTMLDivElement>(null);
  const { directMessages, registerWave, requestDirectMessagesList } =
    useMyStream();

  useEffect(() => requestDirectMessagesList(), [requestDirectMessagesList]);

  useInfiniteScroll(
    directMessages.hasNextPage,
    directMessages.isFetchingNextPage,
    directMessages.fetchNextPage,
    scrollContainerRef,
    sentinelRef,
    "100px"
  );

  const haveDirectMessages = directMessages.list.length > 0;
  const isEmpty = !directMessages.isFetching && !haveDirectMessages;
  const isInitialLoad = directMessages.isFetching && !haveDirectMessages;
  // Closed unencrypted DMs are deleted: no list and no empty state, only the
  // encrypted chats above.
  const legacyDmsClosed = useLegacyDmClosed();

  let listContent: ReactNode;
  if (legacyDmsClosed) {
    listContent = null;
  } else if (isInitialLoad) {
    listContent = (
      <UnifiedWavesListLoader isFetching={true} isFetchingNextPage={false} />
    );
  } else if (isEmpty) {
    listContent = (
      <UnifiedWavesListEmpty
        sortedWaves={directMessages.list}
        isFetching={directMessages.isFetching}
        isFetchingNextPage={directMessages.isFetchingNextPage}
        emptyMessage={t(locale, "quickDm.emptyTitle")}
      />
    );
  } else {
    listContent = (
      <WebUnifiedWavesListWaves
        waves={directMessages.list}
        onHover={registerWave}
        scrollContainerRef={scrollContainerRef}
        hideToggle={true}
        hideHeaders={true}
        hidePin={true}
        basePath="/messages"
        isCollapsed={isCollapsed}
        isDirectMessage={true}
        phoneRows={phoneRows}
        sentinelRef={sentinelRef}
      />
    );
  }

  if (isAuthResolving(connectionState, fetchingProfile))
    return <AuthLoadingPlaceholder />;

  if (!hasValidWalletAuth) {
    return (
      <div className="tw-flex tw-h-full tw-flex-col tw-gap-y-4">
        <div className="tw-flex tw-flex-col tw-gap-y-4 tw-pt-8 tw-text-center">
          <Image
            src="/android-chrome-256x256.png"
            alt="6529 Seize"
            width={64}
            height={64}
            className="tw-mx-auto"
          />
          <div className="tw-flex tw-flex-col tw-gap-y-2">
            <span className="tw-text-lg tw-font-semibold tw-text-iron-50">
              {t(locale, "waves.streamControls.directMessages.welcomeToSeize")}
            </span>
            <span className="tw-text-sm tw-text-iron-400">
              {t(locale, "waveStreamControls.connectWalletForDirectMessages")}
            </span>
          </div>
        </div>
        <div className="tw-flex tw-justify-center">
          <HeaderUserConnect />
        </div>
      </div>
    );
  }

  if (!connectedProfile) {
    return (
      <div className="tw-flex tw-h-full tw-flex-col tw-gap-y-4">
        <div className="tw-flex tw-flex-col tw-gap-y-4 tw-pt-8 tw-text-center">
          <Image
            src="/android-chrome-256x256.png"
            alt="6529 Seize"
            width={64}
            height={64}
            className="tw-mx-auto"
          />
          <div className="tw-flex tw-flex-col tw-gap-y-2">
            <span className="tw-text-lg tw-font-semibold tw-text-iron-50">
              {t(locale, "waves.streamControls.directMessages.setUpProfile")}
            </span>
            <span className="tw-text-sm tw-text-iron-400">
              {t(
                locale,
                "waves.streamControls.directMessages.createProfileToMessage"
              )}
            </span>
          </div>
        </div>
        <div className="tw-flex tw-justify-center tw-px-4">
          <UserSetUpProfileCta />
        </div>
      </div>
    );
  }

  return (
    <div className="tw-flex tw-h-full tw-flex-col">
      <div className="tw-flex tw-flex-1 tw-flex-col tw-bg-black tw-py-4">
        {(shouldRenderCreateDirectMessage || !isCollapsed) && (
          <div
            className={`tw-mb-3 tw-flex ${
              isCollapsed
                ? "tw-justify-center tw-px-2"
                : "tw-items-center tw-justify-between tw-px-4"
            }`}
          >
            {!isCollapsed && (
              <div className="tw-flex tw-min-w-0 tw-items-center tw-gap-1">
                {!phoneRows && (
                  <span className="tw-break-words tw-text-xl tw-font-semibold tw-text-iron-50">
                    {t(locale, "quickDm.listTitle")}
                  </span>
                )}
                <PreferencesGearLink
                  tab="messages"
                  label={t(locale, "profilePreferences.dm.linkLabel")}
                />
              </div>
            )}
            {shouldRenderCreateDirectMessage && (
              <div
                data-tooltip-id="create-dm-tooltip"
                data-tooltip-content={createLabel}
              >
                <Button
                  onClick={openDirectMessage}
                  aria-label={createLabel}
                  variant={unifiedCompose ? "action" : "primary"}
                  size={null}
                  className="tw-size-9 tw-p-0"
                >
                  {unifiedCompose ? (
                    <PlusIcon aria-hidden="true" className="tw-size-5" />
                  ) : (
                    <FontAwesomeIcon
                      icon={faPaperPlane}
                      className="tw-size-4 tw-flex-shrink-0"
                    />
                  )}
                </Button>
              </div>
            )}
          </div>
        )}

        {/* Encrypted chats (D109); renders nothing when the flag is off. */}
        <E2eeMessagesSection collapsed={isCollapsed} />

        <div className="tw-flex tw-w-full tw-flex-1 tw-flex-col">
          {listContent}

          <UnifiedWavesListLoader
            isFetching={false}
            isFetchingNextPage={directMessages.isFetchingNextPage}
          />
        </div>
      </div>

      {!isTouchDevice && shouldRenderCreateDirectMessage && (
        <ReactTooltip
          id="create-dm-tooltip"
          place="bottom"
          offset={8}
          opacity={1}
          style={{
            padding: "6px 10px",
            background: "#37373E",
            color: "white",
            fontSize: "12px",
            fontWeight: 500,
            borderRadius: "6px",
            boxShadow: "0 4px 12px rgba(0, 0, 0, 0.3)",
            zIndex: 10000,
          }}
          border="1px solid #4C4C55"
        />
      )}
    </div>
  );
};

export default WebDirectMessagesList;
