"use client";
import { tRich } from "@/i18n/messages";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/wave-stream-controls";

import type { DropInteractionParams } from "@/components/waves/drops/Drop";
import type { ExtendedDrop } from "@/helpers/waves/drop.helpers";
import type { ActiveDropState } from "@/types/dropInteractionTypes";
import type { INotificationDropReplied } from "@/types/feed.types";
import NotificationWithDrop from "../subcomponents/NotificationWithDrop";

export default function NotificationDropReplied({
  notification,
  activeDrop,
  onReply,
  onDropContentClick,
}: {
  readonly notification: INotificationDropReplied;
  readonly activeDrop: ActiveDropState | null;
  readonly onReply: (param: DropInteractionParams) => void;
  readonly onDropContentClick?: ((drop: ExtendedDrop) => void) | undefined;
}) {
  const locale = useBrowserLocale();

  const replyDrop = notification.related_drops?.[1];

  if (!replyDrop) {
    return null;
  }

  return (
    <NotificationWithDrop
      drop={replyDrop}
      renderAction={(actor) =>
        tRich(locale, "waveStreamControls.notificationReplied", { actor })
      }
      createdAt={notification.created_at}
      activeDrop={activeDrop}
      onReply={onReply}
      onDropContentClick={onDropContentClick}
    />
  );
}
