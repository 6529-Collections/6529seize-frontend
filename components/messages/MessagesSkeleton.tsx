"use client";

import { createContext, useContext } from "react";
import { DesktopMessagesContext } from "./DesktopMessagesContext";
import { useRouter } from "next/navigation";
import { E2eePhoneHeader } from "@/components/e2ee/ui/E2eePhoneHeader";
import { returnToMessagesInbox } from "@/helpers/messages-chat-history";
import { getEncryptedMessagesRoute } from "@/helpers/navigation.helpers";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/e2ee";
import { t } from "@/i18n/messages";

const previews = [54, 72, 39, 61, 43, 68, 51, 35, 57, 70, 46, 63] as const;

export function InboxRowsSkeleton() {
  return (
    <div
      aria-hidden="true"
      data-messages-skeleton="rows"
      className="tw-relative tw-min-h-0 tw-flex-1 tw-overflow-hidden motion-safe:tw-animate-pulse"
    >
      <div className="tw-absolute tw-inset-0">
        {previews.map((width) => (
          <div
            key={width}
            className="tw-flex tw-h-[68px] tw-items-center tw-gap-3 tw-px-4 md:tw-h-[60px] md:tw-px-3"
          >
            <div className="tw-size-10 tw-shrink-0 tw-rounded-full tw-bg-iron-800" />
            <div className="tw-min-w-0 tw-flex-1">
              <div className="tw-flex tw-items-center tw-justify-between tw-gap-2">
                <div
                  className="tw-h-3.5 tw-rounded tw-bg-iron-800"
                  style={{ width: `${width + 54}px` }}
                />
                <div className="tw-h-2.5 tw-w-10 tw-rounded tw-bg-iron-900" />
              </div>
              <div
                className="tw-mt-2 tw-h-3 tw-max-w-2xl tw-rounded tw-bg-iron-900"
                style={{ width: `${width}%` }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function InboxSkeleton() {
  const locale = useBrowserLocale();
  return (
    <div
      className="tw-flex tw-h-full tw-min-w-0 tw-flex-1 tw-flex-col tw-bg-black"
      data-messages-skeleton="inbox"
    >
      <div
        aria-hidden="true"
        className="tw-flex tw-h-11 tw-shrink-0 tw-items-center tw-gap-2 tw-border-x-0 tw-border-b tw-border-t-0 tw-border-solid tw-border-iron-800 tw-px-4 md:tw-h-[74px]"
      >
        <div className="tw-flex-1">
          <div className="tw-hidden tw-text-xl tw-font-bold tw-leading-tight tw-text-iron-50 md:tw-block">
            {t(locale, "quickDm.listTitle")}
          </div>
          <div className="tw-h-3 tw-w-32 tw-rounded tw-bg-iron-900 motion-safe:tw-animate-pulse md:tw-mt-1" />
        </div>
        <div className="tw-size-9 tw-rounded-lg tw-bg-iron-900" />
        <div className="tw-hidden tw-size-9 tw-rounded-lg tw-bg-iron-800 md:tw-block" />
      </div>
      <div className="tw-flex tw-min-h-0 tw-flex-1 tw-flex-col tw-py-2 md:tw-px-1">
        <InboxRowsSkeleton />
      </div>
    </div>
  );
}

type Detail = "chat" | "compose";

// Only the incoming phone chat owns the top bar. The retained inbox loads separately.
export const PhoneChatLoadingContext = createContext(false);

function PhoneChatLoadingHeader() {
  const router = useRouter();
  const locale = useBrowserLocale();
  return (
    <E2eePhoneHeader
      backHref={getEncryptedMessagesRoute()}
      backLabel={t(locale, "e2ee.conversation.backToMessages")}
      onBack={() => returnToMessagesInbox(router)}
    >
      <div aria-hidden="true" className="tw-flex tw-items-center tw-gap-3">
        <div className="tw-size-9 tw-rounded-full tw-bg-iron-800" />
        <div className="tw-h-4 tw-w-32 tw-rounded tw-bg-iron-800" />
      </div>
    </E2eePhoneHeader>
  );
}

export function MessageDetailSkeleton({
  kind,
  header = true,
  webInbox = false,
}: {
  readonly kind: Detail;
  readonly header?: boolean;
  readonly webInbox?: boolean;
}) {
  const locale = useBrowserLocale();
  const desktop = useContext(DesktopMessagesContext);
  const composing = kind === "compose";
  const phoneChat = useContext(PhoneChatLoadingContext) && !composing;
  return (
    <div
      data-messages-skeleton={kind}
      className="tw-flex tw-h-full tw-min-h-0 tw-min-w-0 tw-flex-1 tw-flex-col tw-overflow-hidden tw-bg-black"
    >
      <output className="tw-sr-only">
        {t(locale, composing ? "common.loading" : "e2ee.conversation.loading")}
      </output>
      {header && phoneChat && <PhoneChatLoadingHeader />}
      <div
        aria-hidden="true"
        className="tw-flex tw-min-h-0 tw-flex-1 tw-flex-col motion-safe:tw-animate-pulse"
      >
        {header && !phoneChat && (
          <div
            className={`tw-flex tw-h-[61px] tw-shrink-0 tw-items-center tw-gap-3 tw-border-x-0 tw-border-b tw-border-t-0 tw-border-solid tw-border-iron-800 tw-px-4 ${desktop || webInbox ? "lg:tw-h-[74px]" : ""}`}
          >
            <div className="tw-size-9 tw-rounded-full tw-bg-iron-800" />
            <div className="tw-h-4 tw-w-32 tw-rounded tw-bg-iron-800" />
          </div>
        )}
        {composing ? (
          <div className="tw-mx-auto tw-w-full tw-max-w-2xl tw-p-4">
            <div className="tw-h-3 tw-w-12 tw-rounded tw-bg-iron-800" />
            <div className="tw-mt-3 tw-h-11 tw-rounded-lg tw-bg-iron-900" />
            <div className="tw-mt-4 tw-h-24 tw-rounded-lg tw-bg-iron-900" />
          </div>
        ) : (
          <>
            <div className="tw-flex tw-min-h-0 tw-flex-1 tw-flex-col tw-justify-end tw-gap-3 tw-overflow-hidden tw-p-4">
              <div className="tw-h-14 tw-w-1/2 tw-max-w-md tw-shrink-0 tw-rounded-2xl tw-bg-iron-900" />
              <div className="tw-h-10 tw-w-1/3 tw-max-w-sm tw-shrink-0 tw-self-end tw-rounded-2xl tw-bg-iron-800" />
              <div className="tw-h-20 tw-w-2/3 tw-max-w-lg tw-shrink-0 tw-rounded-2xl tw-bg-iron-900" />
              <div className="tw-h-12 tw-w-2/5 tw-max-w-md tw-shrink-0 tw-self-end tw-rounded-2xl tw-bg-iron-800" />
            </div>
            <div className="tw-mx-4 tw-mb-4 tw-h-12 tw-shrink-0 tw-rounded-xl tw-bg-iron-900" />
          </>
        )}
      </div>
    </div>
  );
}
