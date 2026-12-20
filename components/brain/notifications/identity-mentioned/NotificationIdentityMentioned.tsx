"use client";
import { tRich } from "@/i18n/messages";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/wave-stream-controls";

import type { DropInteractionParams } from "@/components/waves/drops/Drop";
import type { ExtendedDrop } from "@/helpers/waves/drop.helpers";
import type { ActiveDropState } from "@/types/dropInteractionTypes";
import type { INotificationIdentityMentioned } from "@/types/feed.types";
import NotificationWithDrop from "../subcomponents/NotificationWithDrop";

export default function NotificationIdentityMentioned({
  notification,
  activeDrop,
  onReply,
  onDropContentClick,
}: {
  readonly notification: INotificationIdentityMentioned;
  readonly activeDrop: ActiveDropState | null;
  readonly onReply: (param: DropInteractionParams) => void;
  readonly onDropContentClick?: ((drop: ExtendedDrop) => void) | undefined;
}) {
  const locale = useBrowserLocale();

  const drop = Array.isArray(notification.related_drops)
    ? notification.related_drops[0]
    : undefined;

  if (!drop) {
    return null;
  }

  return (
    <NotificationWithDrop
      drop={drop}
      renderAction={(actor) =>
        tRich(locale, "waveStreamControls.notificationMentionedYou", { actor })
      }
      createdAt={notification.created_at}
      activeDrop={activeDrop}
      onReply={onReply}
      onDropContentClick={onDropContentClick}
    />
  );
}
