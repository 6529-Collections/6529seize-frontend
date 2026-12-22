"use client";

import type { ReactNode } from "react";
import React, { Suspense, useContext } from "react";
import { useParams } from "next/navigation";
import { isE2eeEnabled } from "@/config/e2eeEnv";
import { getEncryptedRouteGroup } from "@/helpers/navigation.helpers";
import E2eeMessagesRoute from "../e2ee/routes/E2eeMessagesRoute";
import {
  MessageDetailSkeleton,
  PhoneChatLoadingContext,
} from "./MessagesSkeleton";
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
  const g = phoneChat && isE2eeEnabled() ? getEncryptedRouteGroup(group) : null;
  if (!g) return children;
  return (
    <div className="tailwind-scope tw-relative tw-flex tw-flex-1 tw-flex-col">
      <Suspense fallback={<MessageDetailSkeleton kind="chat" />}>
        <E2eeMessagesRoute view={{ kind: "conversation", g }} />
      </Suspense>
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
