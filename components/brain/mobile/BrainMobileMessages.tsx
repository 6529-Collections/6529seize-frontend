"use client";

import { E2eeRenewalBanner } from "@/components/e2ee/gate/E2eeRenewalBanner";
import { usePhoneMessagesLayout } from "@/hooks/usePhoneMessagesLayout";
import React, { useRef } from "react";
import { E2eeMessagesSection } from "@/components/e2ee/sidebar/E2eeMessagesSection";
import DirectMessagesList from "../direct-messages/DirectMessagesList";
import { useLayout } from "../my-stream/layout/LayoutContext";

const floatingDockClearanceClassName =
  "tw-pb-[calc(4rem+env(safe-area-inset-bottom,0px))]";

const BrainMobileMessages: React.FC = () => {
  const { mobileWavesViewStyle } = useLayout();
  const phone = usePhoneMessagesLayout();
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  return (
    <div
      data-mobile-bottom-nav-scroll-target="true"
      ref={scrollContainerRef}
      className={`tw-space-y-4 tw-overflow-y-auto tw-pt-2 tw-scrollbar-thin tw-scrollbar-track-iron-800 tw-scrollbar-thumb-iron-500 desktop-hover:hover:tw-scrollbar-thumb-iron-300 ${phone ? "" : "tw-px-2 sm:tw-px-4 md:tw-px-6"} ${floatingDockClearanceClassName}`}
      style={mobileWavesViewStyle}
    >
      {/* Encrypted chats (D109); renders nothing when the flag is off. */}
      <E2eeRenewalBanner className={phone ? "tw-mx-4" : undefined} />
      <E2eeMessagesSection variant="app" />
      <DirectMessagesList
        scrollContainerRef={scrollContainerRef}
        phoneRows={phone}
      />
    </div>
  );
};

export default BrainMobileMessages;
