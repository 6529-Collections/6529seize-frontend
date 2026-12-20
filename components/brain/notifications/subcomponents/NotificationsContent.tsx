"use client";
import "@/i18n/namespaces/profile-display";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import NotificationsLoading from "@/components/notifications/NotificationsLoading";
import type { ActiveDropState } from "@/types/dropInteractionTypes";
import type { NotificationDisplayItem } from "@/types/feed.types";
import type { ReactNode } from "react";
import MyStreamNoItems from "../../my-stream/layout/MyStreamNoItems";
import NotificationsWrapper from "../NotificationsWrapper";
import NotificationsStateMessage from "./NotificationsStateMessage";

interface NotificationsContentProps {
  readonly isLoadingProfile: boolean;
  readonly showProxyDisabledState: boolean;
  readonly showErrorState: boolean;
  readonly resolvedErrorMessage: string;
  readonly handleRetry: () => void;
  readonly handleProxyDisable: () => void;
  readonly showLoader: boolean;
  readonly showNoItems: boolean;
  readonly items: NotificationDisplayItem[];
  readonly loadingOlder: boolean;
  readonly activeDrop: ActiveDropState | null;
  readonly setActiveDrop: (activeDrop: ActiveDropState | null) => void;
  readonly markNotificationIdsAsRead?: (ids: number[]) => Promise<void>;
}

export default function NotificationsContent({
  isLoadingProfile,
  showProxyDisabledState,
  showErrorState,
  resolvedErrorMessage,
  handleRetry,
  handleProxyDisable,
  showLoader,
  showNoItems,
  items,
  loadingOlder,
  activeDrop,
  setActiveDrop,
  markNotificationIdsAsRead,
}: NotificationsContentProps): ReactNode {
  const locale = useBrowserLocale();
  if (isLoadingProfile) {
    return <NotificationsLoading />;
  }

  if (showProxyDisabledState) {
    return (
      <NotificationsStateMessage
        message={t(
          locale,
          "profileDisplay.settings.proxyNotificationsUnavailable"
        )}
        action={{
          label: t(locale, "profileDisplay.settings.switchToPrimary"),
          handler: handleProxyDisable,
        }}
      />
    );
  }

  if (showErrorState) {
    return (
      <NotificationsStateMessage
        message={resolvedErrorMessage}
        action={{ label: t(locale, "common.tryAgain"), handler: handleRetry }}
      />
    );
  }

  if (showLoader) {
    return <NotificationsLoading />;
  }

  if (showNoItems) {
    return <MyStreamNoItems />;
  }

  return (
    <NotificationsWrapper
      items={items}
      loadingOlder={loadingOlder}
      activeDrop={activeDrop}
      setActiveDrop={setActiveDrop}
      {...(markNotificationIdsAsRead !== undefined && {
        markNotificationIdsAsRead,
      })}
    />
  );
}
