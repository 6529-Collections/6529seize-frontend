"use client";

import type { ReactNode } from "react";
import React, { useContext } from "react";
import { useParams } from "next/navigation";
import { getEncryptedRouteGroup } from "@/helpers/navigation.helpers";
import { E2eeConversationView } from "../e2ee/conversation/E2eeConversationView";
import { PhoneChatLoadingContext } from "./MessagesSkeleton";
import BrainMobile from "../brain/BrainMobile";
import MessagesRouteLoading from "./MessagesRouteLoading";
import { SidebarProvider } from "../../hooks/useSidebarState";
import { ContentTabProvider } from "../brain/ContentTabContext";

interface Props {
  readonly children: ReactNode;
}

// The phone already has the conversation locally. Keep the same gated view
// mounted while Next streams the page, including its loading boundary.
function PhoneMessageContent({ children }: Props) {
  const phoneChat = useContext(PhoneChatLoadingContext);
  const { group } = useParams<{ group?: string }>();
  const g = phoneChat ? getEncryptedRouteGroup(group) : null;
  if (!g) return children;
  return (
    <div className="tailwind-scope tw-relative tw-flex tw-flex-1 tw-flex-col">
      <E2eeConversationView g={g} />
    </div>
  );
}

const MessagesMobile: React.FC<Props> = ({ children }) => (
  <SidebarProvider>
    <ContentTabProvider>
      <BrainMobile fallback={<MessagesRouteLoading native />}>
        <PhoneMessageContent>{children}</PhoneMessageContent>
      </BrainMobile>
    </ContentTabProvider>
  </SidebarProvider>
);

export default MessagesMobile;
