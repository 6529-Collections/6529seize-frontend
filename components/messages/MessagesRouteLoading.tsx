"use client";

import { createContext, useContext } from "react";
import StreamRouteLoadingShell from "@/components/brain/my-stream/layout/StreamRouteLoadingShell";
import { getE2eeChatBackLabel } from "@/components/e2ee/conversation/e2eeChatOrigin";
import { E2eePhoneHeader } from "@/components/e2ee/ui/E2eePhoneHeader";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";

// Only the incoming chat gets a Back link. Retained lists load independently.
export const PhoneChatBackHrefContext = createContext<string | null>(null);

export default function MessagesRouteLoading({
  encrypted = false,
  ariaLabel,
}: {
  readonly encrypted?: boolean;
  readonly ariaLabel?: string;
}) {
  const locale = useBrowserLocale();
  const backHref = useContext(PhoneChatBackHrefContext);
  if (backHref) {
    return (
      <div className="tw-min-h-[var(--layout-viewport-height,100dvh)] tw-bg-black">
        <E2eePhoneHeader
          backHref={backHref}
          backLabel={t(locale, getE2eeChatBackLabel(backHref))}
        >
          <output className="tw-block tw-truncate tw-text-sm tw-text-iron-400">
            {t(locale, "e2ee.conversation.loading")}
          </output>
        </E2eePhoneHeader>
      </div>
    );
  }
  return (
    <StreamRouteLoadingShell
      ariaLabel={
        ariaLabel ??
        t(locale, encrypted ? "e2ee.list.loading" : "messages.loading")
      }
      variant="messages"
    />
  );
}
