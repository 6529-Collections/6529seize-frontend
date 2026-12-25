"use client";

import { useParams, useSelectedLayoutSegments } from "next/navigation";
import MessagesRouteLoading from "../MessagesRouteLoading";
import type { ReactNode } from "react";
import { createContext, useContext, useMemo } from "react";
import UserSetUpProfileCta from "../../user/utils/set-up-profile/UserSetUpProfileCta";
import MessagesDesktop from "../MessagesDesktop";
import { createNativeOnlyBranch } from "@/components/layout/createNativeOnlyBranch";
import useDeviceInfo from "../../../hooks/useDeviceInfo";
import ConnectWallet from "../../common/ConnectWallet";
import { useAuthenticatedContent } from "../../../hooks/useAuthenticatedContent";
import useCreateModalState from "@/hooks/useCreateModalState";
import CreateDirectMessageModal from "@/components/waves/create-dm/CreateDirectMessageModal";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/wave-stream-controls";
import { t } from "@/i18n/messages";

// The mobile shell (BrainMobile) is rendered only inside the native app.
const MessagesMobile = createNativeOnlyBranch(
  () => import("../MessagesMobile"),
  {
    name: "messages shell",
    loading: () => <MessagesRouteLoading native />,
    webBranch: MessagesDesktop,
  }
);

const MessagesContentReadyContext = createContext(false);

export function MessagesPrivateContent({
  children,
}: {
  readonly children: ReactNode;
}) {
  return useContext(MessagesContentReadyContext) ? children : null;
}

// Main layout content that uses the Layout context
function MessagesLayoutContent({
  children,
  allowLegacyWaveRedirect = false,
}: {
  readonly children: ReactNode;
  readonly allowLegacyWaveRedirect?: boolean;
}) {
  const { contentState, connectedProfile } = useAuthenticatedContent({
    waitForAuth: true,
  });
  const { isApp } = useDeviceInfo();
  const locale = useBrowserLocale();
  const { isDirectMessageModalOpen, close } = useCreateModalState();

  const containerClassName =
    "tw-relative tw-flex tw-flex-col tw-flex-1 tailwind-scope";

  const connectPrompt = useMemo(() => {
    switch (contentState) {
      case "not-available":
        return (
          <h1 className="tw-text-xl tw-font-bold">
            {t(locale, "waveStreamControls.actions.contentUnavailable")}
          </h1>
        );
      case "loading":
      case "measuring":
        // Loading states use the route skeleton below.
        return null;
      default:
        return null;
    }
  }, [contentState, locale]);

  const content = useMemo(() => {
    if (contentState === "ready") {
      // Include device routing here instead of separate Brain component
      const Component = isApp ? MessagesMobile : MessagesDesktop;
      return (
        <div className="tw-flex-1" id="messages-content">
          <Component>
            <div className={containerClassName}>{children}</div>
          </Component>
        </div>
      );
    }

    if (contentState === "not-authenticated") {
      return <ConnectWallet />;
    }

    if (contentState === "needs-profile") {
      return (
        <ConnectWallet
          title={t(locale, "profileSetup.requiredTitle")}
          description={t(locale, "profileSetup.messagesDescription")}
          action={<UserSetUpProfileCta />}
        />
      );
    }

    // For other blocked states.
    if (connectPrompt) {
      return (
        <div className="tw-flex tw-min-h-screen tw-items-center tw-justify-center tw-px-6">
          <div className="tw-flex tw-flex-col tw-items-center tw-gap-4 tw-text-center">
            {connectPrompt}
          </div>
        </div>
      );
    }

    return <MessagesRouteLoading native={isApp} />;
  }, [
    contentState,
    connectPrompt,
    containerClassName,
    children,
    isApp,
    locale,
  ]);

  const ready = contentState === "ready";
  return (
    <MessagesContentReadyContext.Provider value={ready}>
      <div className="tailwind-scope tw-flex tw-flex-col tw-bg-black">
        {content}
        {ready && !isApp && connectedProfile && (
          <CreateDirectMessageModal
            isOpen={isDirectMessageModalOpen}
            onClose={close}
            profile={connectedProfile}
          />
        )}
        {/* Only confirmed sign-outs need this slot; loading goes directly to
            the authenticated shell. The wave page gates its own DM content. */}
        {contentState === "not-authenticated" &&
          allowLegacyWaveRedirect &&
          children}
      </div>
    </MessagesContentReadyContext.Provider>
  );
}

export default function MessagesLayout({
  children,
}: {
  readonly children: ReactNode;
}) {
  return <MessagesLayoutContent>{children}</MessagesLayoutContent>;
}

export function MessagesRouteShell({
  children,
}: {
  readonly children: ReactNode;
}) {
  const { wave } = useParams<{ wave?: string }>();
  const segments = useSelectedLayoutSegments();
  // Only the direct [wave] leaf owns the pre-auth redirect, not subroutes.
  const allowLegacyWaveRedirect =
    wave !== undefined && Array.isArray(segments) && segments.length === 1;
  return (
    <MessagesLayoutContent allowLegacyWaveRedirect={allowLegacyWaveRedirect}>
      {children}
    </MessagesLayoutContent>
  );
}
