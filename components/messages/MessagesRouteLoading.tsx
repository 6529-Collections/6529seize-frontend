"use client";

import { isE2eeEnabled } from "@/config/e2eeEnv";
import { useMessagesWebLayout } from "./DesktopMessagesContext";
import { usePathname } from "next/navigation";
import { usePhoneNavigationScreen } from "@/contexts/PhoneNavigationScreenContext";
import {
  getEncryptedConversationIdFromPathname,
  getNewEncryptedChatRoute,
  getMessageIdFromPathname,
  isMessageComposePathname,
  canShowEncryptedInbox,
} from "@/helpers/navigation.helpers";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import { InboxSkeleton, MessageDetailSkeleton } from "./MessagesSkeleton";

function getDetail(pathname: string) {
  if (
    isMessageComposePathname(pathname) ||
    pathname === getNewEncryptedChatRoute()
  )
    return "compose";
  return getEncryptedConversationIdFromPathname(pathname) ||
    getMessageIdFromPathname(pathname)
    ? "chat"
    : null;
}

export default function MessagesRouteLoading({
  insideLayout = false,
  native = false,
}: {
  readonly insideLayout?: boolean;
  readonly native?: boolean;
}) {
  const currentPathname = usePathname();
  const pathname = usePhoneNavigationScreen()?.pathname ?? currentPathname;
  const detail = getDetail(pathname);
  const locale = useBrowserLocale();
  const web = useMessagesWebLayout();
  const webInbox =
    web && !native && canShowEncryptedInbox(pathname) && isE2eeEnabled();

  // A segment fallback renders inside the persistent workspace's detail pane.
  if (insideLayout && detail) return <MessageDetailSkeleton kind={detail} />;

  return (
    <div
      className="tailwind-scope tw-flex tw-w-full tw-min-w-0 tw-overflow-hidden tw-bg-black"
      style={{
        height:
          "calc(100dvh - var(--stream-route-loading-header-reserve, 0px) - var(--stream-route-loading-bottom-reserve, 0px))",
      }}
    >
      {detail ? (
        <>
          {!native && (
            <div className="tw-hidden tw-w-80 tw-shrink-0 tw-border-y-0 tw-border-l-0 tw-border-r tw-border-solid tw-border-iron-800 lg:tw-block">
              <InboxSkeleton />
            </div>
          )}
          <MessageDetailSkeleton kind={detail} webInbox={webInbox} />
        </>
      ) : (
        <>
          <output className="tw-sr-only">
            {t(locale, "messages.loading")}
          </output>
          {webInbox ? (
            <div className="tw-w-full lg:tw-w-80 lg:tw-border-y-0 lg:tw-border-e lg:tw-border-s-0 lg:tw-border-solid lg:tw-border-iron-800">
              <InboxSkeleton />
            </div>
          ) : (
            <InboxSkeleton />
          )}
        </>
      )}
    </div>
  );
}
