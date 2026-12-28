"use client";
import "@/i18n/namespaces/profile-display";

import {
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { t } from "@/i18n/messages";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/wave-stream-controls";
import type { CSSProperties } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useMutation } from "@tanstack/react-query";
import type { NotificationDisplayItem } from "@/types/feed.types";
import type { NotificationFilter } from "../NotificationsCauseFilter";
import { useSetTitle } from "@/contexts/TitleContext";
import { AuthContext } from "@/components/auth/Auth";
import { ReactQueryWrapperContext } from "@/components/react-query-wrapper/ReactQueryWrapper";
import { useNotificationsQuery } from "@/hooks/useNotificationsQuery";
import { useNotificationsContext } from "@/components/notifications/NotificationsContext";
import { useLayout } from "../../my-stream/layout/LayoutContext";
import { getToastErrorDetails } from "@/helpers/toast.helpers";
import { commonApiPostWithoutBodyAndResponse } from "@/services/api/common-api";
import { DEFAULT_ERROR_MESSAGE, LOAD_TIMEOUT_MS } from "../utils/constants";
import { getNotificationsTitle } from "../utils/notificationsTitle";
import { getNotificationErrorDetails } from "../utils/getNotificationErrorDetails";
import { useNftPurchasingVisibility } from "@/hooks/useNftPurchasingVisibility";
import { useLegacyDmClosed } from "@/components/e2ee/legacy/useLegacyDmClosed";
import {
  getVisibleNotificationCauses,
  getExcludedNotificationCauses,
  isNotificationVisible,
} from "../utils/notificationVisibility";

interface NotificationsContentState {
  readonly isLoadingProfile: boolean;
  readonly showProxyDisabledState: boolean;
  readonly showErrorState: boolean;
  readonly resolvedErrorMessage: string;
  readonly showLoader: boolean;
  readonly showNoItems: boolean;
}

interface NotificationsHandlers {
  readonly handleRetry: () => void;
  readonly handleProxyDisable: () => void;
}

interface NotificationsPagination {
  readonly hasNextPage: boolean;
  readonly fetchNextPage: () => void;
}

interface UseNotificationsControllerResult {
  readonly activeFilter: NotificationFilter | null;
  readonly setActiveFilter: (filter: NotificationFilter | null) => void;
  readonly isAuthenticated: boolean;
  readonly notificationsViewStyle: CSSProperties;
  readonly items: NotificationDisplayItem[];
  readonly isFetchingNextPage: boolean;
  readonly pagination: NotificationsPagination;
  readonly contentState: NotificationsContentState;
  readonly handlers: NotificationsHandlers;
  readonly markNotificationIdsAsRead: (ids: number[]) => Promise<void>;
}

export const useNotificationsController =
  (): UseNotificationsControllerResult => {
    const locale = useBrowserLocale();
    const timeoutMessage = t(
      locale,
      "profileDisplay.settings.notificationsTimeout"
    );
    const unavailableMessage = t(
      locale,
      "profileDisplay.settings.notificationsUnavailable"
    );
    const { hideNftPurchasing } = useNftPurchasingVisibility();
    const legacyDmsClosed = useLegacyDmClosed();
    const {
      connectedProfile,
      isAuthenticated: isAuthContextAuthenticated,
      activeProfileProxy,
      fetchingProfile,
      requestAuth,
      setToast,
      setActiveProfileProxy,
    } = useContext(AuthContext);
    const { notificationsViewStyle } = useLayout();
    const { reconcileProfileDeliveredNotifications } =
      useNotificationsContext();
    const { invalidateNotifications } = useContext(ReactQueryWrapperContext);
    const router = useRouter();
    const pathname = usePathname();
    const searchParams = useSearchParams();

    const hasMarkedAllAsReadRef = useRef<string | null>(null);
    const errorToastShownRef = useRef(false);
    const reauthTriggeredRef = useRef(false);
    const timeoutToastShownRef = useRef(false);
    const lastErrorMessageRef = useRef<string | null>(null);

    const [activeFilter, setActiveFilter] = useState<NotificationFilter | null>(
      null
    );
    const [hasTimedOut, setHasTimedOut] = useState(false);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);

    const reload = searchParams?.get("reload") ?? undefined;
    const isAuthenticated =
      (isAuthContextAuthenticated ?? !!connectedProfile?.handle) &&
      !activeProfileProxy;
    const isLoadingProfile = fetchingProfile && !connectedProfile;

    useSetTitle(getNotificationsTitle(locale));

    const { mutateAsync: markAllAsRead } = useMutation({
      mutationFn: async () => {
        await commonApiPostWithoutBodyAndResponse({
          endpoint: `notifications/read`,
        });
        await reconcileProfileDeliveredNotifications();
      },
      onSuccess: async () => {
        try {
          invalidateNotifications();
        } catch (error) {
          console.error("Failed to invalidate notifications:", error);
        }
      },
      onError: (error) => {
        if (getNotificationErrorDetails(error).isUnauthorized) return;
        setToast({
          type: "error",
          title: t(locale, "waveStreamControls.notificationsMarkReadFailed"),
          description: t(locale, "waveStreamControls.tryAgainMessage"),
          details: getToastErrorDetails(error),
        });
      },
    });

    useEffect(() => {
      if (!isAuthenticated) {
        return;
      }
      if (
        reload === "true" ||
        hasMarkedAllAsReadRef.current === connectedProfile?.id
      ) {
        return;
      }

      const id = setTimeout(() => {
        hasMarkedAllAsReadRef.current = connectedProfile?.id ?? null;
        markAllAsRead().catch((error) => {
          console.error("Failed to mark notifications as read:", error);
        });
      }, 0);
      return () => clearTimeout(id);
    }, [isAuthenticated, connectedProfile?.id, markAllAsRead, reload]);

    useEffect(() => {
      if (!isAuthenticated) {
        hasMarkedAllAsReadRef.current = null;
      }
    }, [isAuthenticated]);

    const visibleCauses = useMemo(
      () =>
        getVisibleNotificationCauses(activeFilter?.cause, hideNftPurchasing),
      [activeFilter?.cause, hideNftPurchasing]
    );

    const {
      items: queryItems,
      rawItems: rawItemsFromQuery,
      isFetching,
      isFetchingNextPage,
      hasNextPage,
      fetchNextPage,
      refetch,
      isInitialQueryDone,
      isSuccess,
      error: queryError,
    } = useNotificationsQuery({
      identity: isAuthenticated ? connectedProfile?.handle : undefined,
      activeProfileProxy: !!activeProfileProxy,
      limit: "30",
      reverse: true,
      cause: visibleCauses,
      causeExclude: getExcludedNotificationCauses(hideNftPurchasing),
    });
    const items = useMemo(
      () =>
        queryItems.filter((item) =>
          isNotificationVisible(item, hideNftPurchasing, legacyDmsClosed)
        ),
      [queryItems, hideNftPurchasing, legacyDmsClosed]
    );
    const rawItems = useMemo(
      () =>
        rawItemsFromQuery.filter((item) =>
          isNotificationVisible(item, hideNftPurchasing, legacyDmsClosed)
        ),
      [rawItemsFromQuery, hideNftPurchasing, legacyDmsClosed]
    );

    const { mutateAsync: markNotificationIdsAsRead } = useMutation({
      mutationFn: async (ids: number[]) => {
        await Promise.all(
          ids.map((id) =>
            commonApiPostWithoutBodyAndResponse({
              endpoint: `notifications/${id}/read`,
            })
          )
        );
        await reconcileProfileDeliveredNotifications();
      },
      onSuccess: async () => {
        try {
          invalidateNotifications();
        } catch (error) {
          console.error("Failed to invalidate notifications:", error);
        }
      },
      onError: (error) => {
        setToast({
          type: "error",
          title: t(locale, "waveStreamControls.notificationsMarkReadFailed"),
          description: t(locale, "waveStreamControls.tryAgainMessage"),
          details: getToastErrorDetails(error),
        });
      },
    });

    useEffect(() => {
      if (reload !== "true") {
        return;
      }

      const clearReloadParam = () => {
        const params = new URLSearchParams(searchParams?.toString() || "");
        params.delete("reload");
        const newUrl = params.toString()
          ? `${pathname}?${params.toString()}`
          : pathname || "/notifications";
        router.replace(newUrl, { scroll: false });
      };

      if (!isAuthenticated) {
        clearReloadParam();
        return;
      }

      refetch()
        .then(() => {
          hasMarkedAllAsReadRef.current = connectedProfile?.id ?? null;
          return markAllAsRead();
        })
        .catch((error) => {
          console.error("Error during refetch:", error);
        })
        .finally(() => {
          clearReloadParam();
        });
    }, [
      pathname,
      connectedProfile?.id,
      isAuthenticated,
      markAllAsRead,
      refetch,
      reload,
      router,
      searchParams,
    ]);

    useEffect(() => {
      if (!queryError) {
        setErrorMessage(null);
        setHasTimedOut(false);
        errorToastShownRef.current = false;
        reauthTriggeredRef.current = false;
        lastErrorMessageRef.current = null;
        return;
      }

      const { message, isUnauthorized } =
        getNotificationErrorDetails(queryError);

      if (lastErrorMessageRef.current !== message) {
        errorToastShownRef.current = false;
        reauthTriggeredRef.current = false;
        lastErrorMessageRef.current = message;
      }

      setErrorMessage(message);
      setHasTimedOut(false);

      // eslint-disable-next-line react-you-might-not-need-an-effect/no-event-handler -- Query failures also arrive on mount/resume; synchronize recovery with the query result.
      if (isUnauthorized) {
        if (!reauthTriggeredRef.current) {
          reauthTriggeredRef.current = true;
          const recover = async () => {
            try {
              const { success } = await requestAuth({ serverRejected: true });
              if (success) await refetch();
            } catch (error) {
              console.error("Failed to recover notifications session:", error);
            }
          };
          void recover();
        }
        return;
      }
      if (!errorToastShownRef.current) {
        setToast({
          type: "error",
          title: t(locale, "notifications.inbox.error"),
          description: t(locale, "common.pleaseTryAgain"),
          details: getToastErrorDetails(
            queryError,
            message === DEFAULT_ERROR_MESSAGE ? unavailableMessage : message
          ),
        });
        errorToastShownRef.current = true;
      }
    }, [
      queryError,
      requestAuth,
      setToast,
      refetch,
      locale,
      unavailableMessage,
    ]);

    useEffect(() => {
      if (isSuccess) {
        setHasTimedOut(false);
        timeoutToastShownRef.current = false;
        return;
      }

      if (errorMessage || !isAuthenticated || isLoadingProfile) {
        setHasTimedOut(false);
        timeoutToastShownRef.current = false;
        return;
      }

      if (isInitialQueryDone) {
        return;
      }

      const timerId = globalThis.setTimeout(() => {
        setHasTimedOut(true);
      }, LOAD_TIMEOUT_MS);

      return () => {
        globalThis.clearTimeout(timerId);
      };
    }, [
      errorMessage,
      isAuthenticated,
      isInitialQueryDone,
      isLoadingProfile,
      isSuccess,
    ]);

    useEffect(() => {
      if (hasTimedOut) {
        if (!timeoutToastShownRef.current) {
          setToast({
            message: timeoutMessage,
            type: "warning",
          });
          timeoutToastShownRef.current = true;
        }
      } else {
        timeoutToastShownRef.current = false;
      }
    }, [hasTimedOut, setToast, timeoutMessage]);

    const handleRetry = useCallback(() => {
      setHasTimedOut(false);
      setErrorMessage(null);
      errorToastShownRef.current = false;
      reauthTriggeredRef.current = false;
      lastErrorMessageRef.current = null;
      refetch({ cancelRefetch: true }).catch((error) => {
        console.error("Failed to retry notifications fetch:", error);
      });
    }, [refetch]);

    const handleProxyDisable = useCallback(() => {
      setActiveProfileProxy(null).catch((error) => {
        console.error("Failed to switch to primary profile:", error);
        setToast({
          type: "error",
          title: t(locale, "profileDisplay.settings.primarySwitchFailed"),
          description: t(locale, "common.pleaseTryAgain"),
          details: getToastErrorDetails(
            error,
            t(locale, "profileDisplay.settings.primarySwitchError")
          ),
        });
      });
    }, [setActiveProfileProxy, setToast, locale]);

    const showLoader =
      isAuthenticated &&
      !hasTimedOut &&
      !errorMessage &&
      (!isInitialQueryDone || isFetching) &&
      rawItems.length === 0;
    const showNoItems =
      isAuthenticated &&
      !errorMessage &&
      !hasTimedOut &&
      isInitialQueryDone &&
      !isFetching &&
      !hasNextPage &&
      rawItems.length === 0;
    const showErrorState =
      (!!errorMessage || hasTimedOut) && rawItems.length === 0;
    const showProxyDisabledState = !!activeProfileProxy;
    const displayError =
      errorMessage === DEFAULT_ERROR_MESSAGE
        ? unavailableMessage
        : errorMessage;
    const resolvedErrorMessage = hasTimedOut
      ? timeoutMessage
      : (displayError ?? unavailableMessage);

    const contentState = useMemo<NotificationsContentState>(
      () => ({
        isLoadingProfile,
        showProxyDisabledState,
        showErrorState,
        resolvedErrorMessage,
        showLoader,
        showNoItems,
      }),
      [
        isLoadingProfile,
        resolvedErrorMessage,
        showErrorState,
        showLoader,
        showNoItems,
        showProxyDisabledState,
      ]
    );

    const handlers = useMemo(
      () => ({
        handleRetry,
        handleProxyDisable,
      }),
      [handleProxyDisable, handleRetry]
    );

    const pagination = useMemo(
      () => ({
        hasNextPage: !!hasNextPage,
        fetchNextPage,
      }),
      [fetchNextPage, hasNextPage]
    );

    return {
      activeFilter,
      setActiveFilter,
      isAuthenticated,
      notificationsViewStyle,
      items,
      isFetchingNextPage,
      pagination,
      contentState,
      handlers,
      markNotificationIdsAsRead: (ids: number[]) =>
        markNotificationIdsAsRead(ids),
    };
  };
