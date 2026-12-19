"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useState } from "react";
import { useSeizeConnectContext } from "../auth/SeizeConnectContext";
import Notifications from "../brain/notifications";
import type { ActiveDropState } from "../../types/dropInteractionTypes";
import BrainContent from "../brain/content/BrainContent";
import { useDropModal } from "@/hooks/useDropModal";
import BrainDesktopDrop from "@/components/brain/BrainDesktopDrop";
import { DropSize } from "@/helpers/waves/drop.helpers";
import useDeviceInfo from "@/hooks/useDeviceInfo";
import { useLayout } from "@/components/brain/my-stream/layout/LayoutContext";
import ConnectWallet from "@/components/common/ConnectWallet";
import NotificationsLoading from "./NotificationsLoading";
import UserSetUpProfileCta from "@/components/user/utils/set-up-profile/UserSetUpProfileCta";
import { useAuth } from "@/components/auth/Auth";
import { t } from "@/i18n/messages";

export default function NotificationsPage() {
  const locale = useBrowserLocale();
  const { connectionState, hasValidWalletAuth } = useSeizeConnectContext();
  const { connectedProfile, fetchingProfile } = useAuth();
  const [activeDrop, setActiveDrop] = useState<ActiveDropState | null>(null);
  const { activeDrop: modalDrop, isDropOpen, onDropClose } = useDropModal();
  const { isApp } = useDeviceInfo();
  const { spaces } = useLayout();

  const onCancelReplyQuote = () => {
    setActiveDrop(null);
  };

  if (connectionState === "initializing" || connectionState === "connecting") {
    return <NotificationsLoading />;
  }

  if (!hasValidWalletAuth) {
    return <ConnectWallet />;
  }

  if (!fetchingProfile && !connectedProfile?.handle) {
    return (
      <ConnectWallet
        title={t(locale, "profileSetup.requiredTitle")}
        description={t(locale, "profileSetup.notificationsDescription")}
        action={<UserSetUpProfileCta />}
      />
    );
  }

  return (
    <div className="tailwind-scope tw-relative tw-h-full tw-overflow-hidden tw-bg-black">
      {isDropOpen &&
        modalDrop &&
        (isApp ? (
          <div
            className="tw-fixed tw-inset-x-0 tw-bottom-0 tw-z-40"
            style={{ top: spaces.headerSpace }}
          >
            <BrainDesktopDrop
              drop={{
                type: DropSize.FULL,
                ...modalDrop,
                stableKey: modalDrop.id,
                stableHash: modalDrop.id,
              }}
              onClose={onDropClose}
            />
          </div>
        ) : (
          <div className="tw-absolute tw-inset-0 tw-z-[49]">
            <BrainDesktopDrop
              drop={{
                type: DropSize.FULL,
                ...modalDrop,
                stableKey: modalDrop.id,
                stableHash: modalDrop.id,
              }}
              onClose={onDropClose}
            />
          </div>
        ))}
      <div className="tw-h-full tw-px-2 lg:tw-px-6 xl:tw-px-8">
        <BrainContent
          activeDrop={activeDrop}
          onCancelReplyQuote={onCancelReplyQuote}
        >
          <Notifications
            activeDrop={activeDrop}
            setActiveDrop={setActiveDrop}
          />
        </BrainContent>
      </div>
    </div>
  );
}
