"use client";

import IconButton from "@/components/utils/button/IconButton";

import { useContext, useEffect, useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import Link from "next/link";
import { XMarkIcon } from "@heroicons/react/24/outline";
import { useAuth } from "@/components/auth/Auth";
import { useSeizeConnectContext } from "@/components/auth/SeizeConnectContext";
import { ReactQueryWrapperContext } from "@/components/react-query-wrapper/ReactQueryWrapper";
import { useNotificationsContext } from "@/components/notifications/NotificationsContext";
import PreferencesGearLink from "@/components/preferences/PreferencesGearLink";
import {
  getExcludedNotificationCauses,
  isNotificationVisible,
} from "@/components/brain/notifications/utils/notificationVisibility";
import { useNotificationsQuery } from "@/hooks/useNotificationsQuery";
import { useNftPurchasingVisibility } from "@/hooks/useNftPurchasingVisibility";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import { commonApiPostWithoutBodyAndResponse } from "@/services/api/common-api";
import NotificationInboxRow from "./NotificationInboxRow";

const ACTION_CLASS =
  "tw-min-h-8 tw-rounded-lg tw-border-0 tw-bg-transparent tw-px-2 tw-py-1 tw-text-xs tw-font-medium tw-text-iron-300 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-400 disabled:tw-cursor-wait disabled:tw-opacity-50 desktop-hover:hover:tw-bg-iron-800 desktop-hover:hover:tw-text-white";

export default function NotificationsInbox({
  onClose,
  legacyDmsClosed,
}: {
  readonly onClose: () => void;
  /**
   * Closed unencrypted DMs leave no notification here (useLegacyDmClosed).
   * Required, so no caller can fall back to showing them.
   */
  readonly legacyDmsClosed: boolean;
}) {
  const locale = useBrowserLocale();
  const { connectedProfile, activeProfileProxy, setToast } = useAuth();
  const { hasValidWalletAuth } = useSeizeConnectContext();
  const { hideNftPurchasing } = useNftPurchasingVisibility();
  const { invalidateNotifications } = useContext(ReactQueryWrapperContext);
  const { reconcileProfileDeliveredNotifications } = useNotificationsContext();
  const [readError, setReadError] = useState(false);
  const markedIdentityRef = useRef<string | null>(null);
  const scrollRegionRef = useRef<HTMLDivElement>(null);
  const handle =
    hasValidWalletAuth && !activeProfileProxy ? connectedProfile?.handle : null;
  const query = useNotificationsQuery({
    identity: handle,
    causeExclude: getExcludedNotificationCauses(hideNftPurchasing),
  });
  const notifications = query.items.filter((item) =>
    isNotificationVisible(item, hideNftPurchasing, legacyDmsClosed)
  );
  const markRead = useMutation({
    mutationFn: async (target: number[] | "all") => {
      const endpoints =
        target === "all"
          ? ["notifications/read"]
          : target.map((id) => `notifications/${id}/read`);
      const results = await Promise.allSettled(
        endpoints.map((endpoint) =>
          commonApiPostWithoutBodyAndResponse({ endpoint })
        )
      );
      // Browser unread counts refresh even if native badge reconciliation fails.
      invalidateNotifications();
      await reconcileProfileDeliveredNotifications();
      const failed = results.find((result) => result.status === "rejected");
      if (failed?.status === "rejected") throw failed.reason;
    },
    onMutate: () => setReadError(false),
    onError: () => {
      setReadError(true);
      setToast({
        type: "error",
        title: t(locale, "notifications.inbox.readError"),
      });
    },
  });
  const { mutate: markNotificationRead } = markRead;
  useEffect(() => {
    if (!handle) {
      markedIdentityRef.current = null;
      return;
    }
    if (!query.isSuccess || markedIdentityRef.current === handle) return;

    const timeout = setTimeout(() => {
      markedIdentityRef.current = handle;
      markNotificationRead("all");
    }, 0);
    return () => clearTimeout(timeout);
  }, [handle, query.isSuccess, markNotificationRead]);

  const openNotification = (unreadIds: number[]) => {
    if (unreadIds.length > 0) markRead.mutate(unreadIds);
    onClose();
  };
  const keepFocusInInbox = (button: HTMLButtonElement) => {
    if (button.ownerDocument.activeElement === button) {
      scrollRegionRef.current?.focus({ preventScroll: true });
    }
  };
  let message: string | null = null;
  if (activeProfileProxy) message = t(locale, "notifications.inbox.proxy");
  else if (!handle) message = t(locale, "notifications.inbox.connect");
  else if (query.isPending) message = t(locale, "notifications.inbox.loading");
  else if (query.isError && notifications.length === 0)
    message = t(locale, "notifications.inbox.error");
  else if (notifications.length === 0)
    message = t(locale, "notifications.inbox.empty");

  return (
    <>
      <div className="tw-flex tw-flex-none tw-items-center tw-justify-between tw-gap-2 tw-border-x-0 tw-border-b tw-border-t-0 tw-border-solid tw-border-iron-800 tw-px-4 tw-py-3">
        <div className="tw-flex tw-min-w-0 tw-items-center tw-gap-1">
          <h2 className="tw-m-0 tw-truncate tw-text-base tw-font-semibold tw-text-white">
            {t(locale, "notifications.inbox.title")}
          </h2>
          <PreferencesGearLink
            label={t(locale, "profilePreferences.notifications.linkLabel")}
            onNavigate={onClose}
          />
        </div>
        <div className="tw-flex tw-items-center tw-gap-1">
          {handle && (
            <button
              type="button"
              className={ACTION_CLASS}
              disabled={markRead.isPending || !query.isSuccess}
              onClick={(event) => {
                keepFocusInInbox(event.currentTarget);
                markRead.mutate("all");
              }}
            >
              {t(
                locale,
                markRead.isPending
                  ? "notifications.inbox.marking"
                  : "notifications.inbox.markAll"
              )}
            </button>
          )}
          <IconButton
            type="button"
            size={32}
            variant="ghost"
            onClick={onClose}
            aria-label={t(locale, "notifications.inbox.close")}
          >
            <XMarkIcon aria-hidden="true" className="tw-size-5 tw-shrink-0" />
          </IconButton>
        </div>
      </div>
      <output className="tw-sr-only">
        {query.isFetchingNextPage
          ? t(locale, "notifications.inbox.loading")
          : ""}
      </output>
      <div
        ref={scrollRegionRef}
        tabIndex={-1}
        className="tw-min-h-0 tw-flex-1 tw-overflow-y-auto tw-overscroll-contain tw-py-1 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-[-2px] focus-visible:tw-outline-primary-400"
        aria-busy={query.isFetching}
      >
        {readError && (
          <p role="alert" className="tw-m-0 tw-p-4 tw-text-sm tw-text-iron-200">
            {t(locale, "notifications.inbox.readError")}
          </p>
        )}
        {message ? (
          <output className="tw-block tw-p-6 tw-text-center tw-text-sm tw-text-iron-300">
            {message}
          </output>
        ) : (
          <ul className="tw-m-0 tw-list-none tw-p-0">
            {notifications.map((notification) => (
              <NotificationInboxRow
                key={notification.id}
                notification={notification}
                handle={handle ?? ""}
                onOpen={openNotification}
              />
            ))}
          </ul>
        )}
        {handle && query.isError && (
          <div className="tw-px-4 tw-py-2">
            <button
              type="button"
              className={ACTION_CLASS}
              onClick={() => {
                void query.refetch();
              }}
            >
              {t(locale, "notifications.inbox.retry")}
            </button>
          </div>
        )}
        {handle && query.hasNextPage && !query.isError && (
          <div className="tw-px-4 tw-py-2">
            <button
              type="button"
              className={ACTION_CLASS}
              disabled={query.isFetchingNextPage}
              onClick={(event) => {
                keepFocusInInbox(event.currentTarget);
                void query.fetchNextPage();
              }}
            >
              {t(
                locale,
                query.isFetchingNextPage
                  ? "notifications.inbox.loading"
                  : "notifications.inbox.more"
              )}
            </button>
          </div>
        )}
      </div>
      <Link
        href="/notifications"
        prefetch={false}
        onClick={onClose}
        className="focus-visible:tw-outline-inset tw-block tw-flex-none tw-rounded-b-xl tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-iron-800 tw-p-3 tw-text-center tw-text-sm tw-font-medium tw-text-primary-300 tw-no-underline focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-400 desktop-hover:hover:tw-bg-iron-800"
      >
        {t(locale, "notifications.inbox.viewAll")}
      </Link>
    </>
  );
}
