"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/wave-drop-controls";
import IconButton from "@/components/utils/button/IconButton";

import { useAuth } from "@/components/auth/Auth";
import { canReplyFromSession } from "@/helpers/waves/drop-reply-eligibility";
import MailUnreadIcon from "@/components/common/icons/MailUnreadIcon";
import { Spinner } from "@/components/dotLoader/DotLoader";
import { QueryKey } from "@/components/react-query-wrapper/ReactQueryWrapper";
import { useMyStream } from "@/contexts/wave/MyStreamContext";
import { useUnreadDividerOptional } from "@/contexts/wave/UnreadDividerContext";
import type { ApiDrop } from "@/generated/models/ApiDrop";
import type { ApiMarkDropUnreadResponse } from "@/generated/models/ApiMarkDropUnreadResponse";
import { getToastErrorDetails } from "@/helpers/toast.helpers";
import { commonApiPost } from "@/services/api/common-api";
import { useOptionalDmUnreadActions } from "@/services/dm-unread/DmUnreadStateProvider";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useState } from "react";
import DropActionTooltip from "./DropActionTooltip";

interface WaveDropActionsMarkUnreadProps {
  readonly drop: ApiDrop;
  readonly isMobile?: boolean | undefined;
  readonly isDropdownItem?: boolean | undefined;
  readonly onMarkUnread?: (() => void) | undefined;
}

export default function WaveDropActionsMarkUnread({
  drop,
  isMobile = false,
  isDropdownItem = false,
  onMarkUnread,
}: WaveDropActionsMarkUnreadProps) {
  const locale = useBrowserLocale();
  const markAsUnreadLabel = t(locale, "common.markAsUnread");
  const queryClient = useQueryClient();
  const auth = useAuth();
  const { setToast, connectedProfile, activeProfileProxy } = auth;
  const hasProfileSession = canReplyFromSession(auth);
  const [loading, setLoading] = useState(false);
  const unreadDividerContext = useUnreadDividerOptional();
  const dmUnreadActions = useOptionalDmUnreadActions();
  const { waves, directMessages } = useMyStream();

  const isAuthor =
    !drop.author.is_anonymous &&
    connectedProfile?.handle === drop.author.handle &&
    !activeProfileProxy;

  const handleMarkUnread = useCallback(async () => {
    if (!hasProfileSession || loading) return;

    setLoading(true);
    try {
      const response = await commonApiPost<
        Record<string, never>,
        ApiMarkDropUnreadResponse
      >({
        endpoint: `drops/${drop.id}/mark-unread`,
        body: {},
      });

      if (response.dm_unread_state) {
        dmUnreadActions?.applyServerState(response.dm_unread_state);
      }

      waves.restoreWaveUnreadCount(
        drop.wave.id,
        response.your_unread_drops_count
      );
      directMessages.restoreWaveUnreadCount(
        drop.wave.id,
        response.your_unread_drops_count
      );

      queryClient.invalidateQueries({
        queryKey: [QueryKey.WAVES_OVERVIEW],
      });
      Promise.resolve(
        queryClient.invalidateQueries({
          queryKey: [QueryKey.WAVES_V2],
        })
      ).catch(() => undefined);
      Promise.resolve(
        queryClient.invalidateQueries({
          queryKey: [QueryKey.OFFICIAL_WAVES],
        })
      ).catch(() => undefined);

      queryClient.invalidateQueries({
        queryKey: [QueryKey.WAVE, { wave_id: drop.wave.id }],
      });

      if (response.first_unread_drop_serial_no != null) {
        unreadDividerContext?.setUnreadDividerSerialNo(
          response.first_unread_drop_serial_no
        );
      }

      setToast({
        title: t(locale, "waves.dropControls.dropActions.markedUnread"),
        type: "success",
      });

      onMarkUnread?.();
    } catch (error) {
      setToast({
        type: "error",
        title: t(locale, "waves.drop.actions.markUnreadFailedTitle"),
        description: t(locale, "common.pleaseTryAgain"),
        details:
          getToastErrorDetails(error) ??
          t(locale, "waves.drop.actions.markUnreadFailedDetails"),
      });
    } finally {
      setLoading(false);
    }
  }, [
    locale,
    drop.id,
    drop.wave.id,
    loading,
    hasProfileSession,
    queryClient,
    setToast,
    unreadDividerContext,
    waves,
    directMessages,
    dmUnreadActions,
    onMarkUnread,
  ]);

  if (isAuthor || !hasProfileSession) {
    return null;
  }

  if (isMobile) {
    return (
      <button
        onClick={handleMarkUnread}
        disabled={loading}
        className={`tw-flex tw-items-center tw-gap-x-4 tw-rounded-xl tw-border-0 tw-bg-iron-950 tw-p-4 ${
          loading ? "tw-cursor-default tw-opacity-50" : "active:tw-bg-iron-800"
        } tw-transition-colors tw-duration-200`}
      >
        {loading ? (
          <Spinner dimension={20} />
        ) : (
          <MailUnreadIcon className="tw-size-5 tw-flex-shrink-0 tw-text-iron-300" />
        )}
        <span className="tw-text-base tw-font-semibold tw-text-iron-300">
          {markAsUnreadLabel}
        </span>
      </button>
    );
  }

  if (isDropdownItem) {
    return (
      <button
        onClick={(e) => {
          e.stopPropagation();
          handleMarkUnread();
        }}
        disabled={loading}
        className="tw-flex tw-w-full tw-cursor-pointer tw-items-center tw-gap-x-3 tw-rounded-lg tw-border-0 tw-bg-transparent tw-px-3 tw-py-2 tw-text-iron-300 tw-transition-colors tw-duration-200 desktop-hover:hover:tw-bg-iron-800"
      >
        {loading ? (
          <Spinner dimension={16} />
        ) : (
          <MailUnreadIcon className="tw-size-4 tw-flex-shrink-0" />
        )}
        <span className="tw-text-sm tw-font-medium">{markAsUnreadLabel}</span>
      </button>
    );
  }

  return (
    <DropActionTooltip
      content={<span className="tw-text-xs">{markAsUnreadLabel}</span>}
      disabled={loading}
      style={{ backgroundColor: "#1F2937", color: "white", padding: "4px 8px" }}
    >
      <IconButton
        onClick={(e) => {
          e.stopPropagation();
          handleMarkUnread();
        }}
        disabled={loading}
        type="submit"
        layout="drop-inline"
        aria-label={markAsUnreadLabel}
      >
        {loading ? (
          <Spinner dimension={20} />
        ) : (
          <MailUnreadIcon className="tw-h-5 tw-w-5 tw-flex-shrink-0 tw-transition tw-duration-300 tw-ease-out" />
        )}
      </IconButton>
    </DropActionTooltip>
  );
}
