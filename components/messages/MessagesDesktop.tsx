"use client";

import type { ReactNode } from "react";
import React from "react";
import { usePathname } from "next/navigation";
import { isE2eeEnabled } from "@/config/e2eeEnv";
import {
  getEncryptedConversationIdFromPathname,
  isMessagesInboxPathname,
  isMessageComposePathname,
  getNewEncryptedChatRoute,
} from "@/helpers/navigation.helpers";
import MessagesWorkspace from "./MessagesWorkspace";
import { ContentTabProvider } from "../brain/ContentTabContext";
import WavesMessagesWrapper from "../shared/WavesMessagesWrapper";
import { WaveDeleteFlowProvider } from "../waves/header/options/delete/WaveDeleteFlowContext";

interface Props {
  readonly children: ReactNode;
}

const MessagesDesktop: React.FC<Props> = ({ children }) => {
  const pathname = usePathname();
  const group = getEncryptedConversationIdFromPathname(pathname);
  const composing =
    isMessageComposePathname(pathname) ||
    pathname === getNewEncryptedChatRoute();
  const unifiedInbox =
    isE2eeEnabled() &&
    (isMessagesInboxPathname(pathname) || group !== null || composing);

  // The shared layout handles ?drop and ?create=wave. The inbox supplies its own list.
  return (
    <WavesMessagesWrapper
      defaultPath="/messages"
      showLeftSidebar={!unifiedInbox}
    >
      {unifiedInbox ? (
        <MessagesWorkspace
          activeGroup={group?.toLowerCase() ?? null}
          composing={composing}
        >
          {children}
        </MessagesWorkspace>
      ) : (
        children
      )}
    </WavesMessagesWrapper>
  );
};

const MessagesDesktopWithProvider: React.FC<Props> = (props) => (
  <ContentTabProvider>
    <WaveDeleteFlowProvider>
      <MessagesDesktop {...props} />
    </WaveDeleteFlowProvider>
  </ContentTabProvider>
);

export default MessagesDesktopWithProvider;
