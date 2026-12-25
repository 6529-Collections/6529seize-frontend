"use client";
import { t, tRich } from "@/i18n/messages";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/wave-stream-controls";

import { UserFollowBtnSize } from "@/components/user/utils/UserFollowBtn";
import type { DropInteractionParams } from "@/components/waves/drops/Drop";
import { formatSignedNotificationNumber } from "../utils/notificationRatingUtils";
import type { ExtendedDrop } from "@/helpers/waves/drop.helpers";
import type { ActiveDropState } from "@/types/dropInteractionTypes";
import type { INotificationAllDrops } from "@/types/feed.types";
import { getNotificationVoteColor } from "../drop-reacted/NotificationDropReacted";
import NotificationsFollowBtn from "../NotificationsFollowBtn";
import NotificationDrop from "../subcomponents/NotificationDrop";
import NotificationHeader from "../subcomponents/NotificationHeader";
import NotificationTimestamp from "../subcomponents/NotificationTimestamp";
import {
  getIsDirectMessage,
  useWaveNavigation,
} from "../utils/navigationUtils";

export default function NotificationAllDrops({
  notification,
  activeDrop,
  onReply,
  onDropContentClick,
}: {
  readonly notification: INotificationAllDrops;
  readonly activeDrop: ActiveDropState | null;
  readonly onReply: (param: DropInteractionParams) => void;
  readonly onDropContentClick?: ((drop: ExtendedDrop) => void) | undefined;
}) {
  const locale = useBrowserLocale();

  const { createReplyClickHandler, createQuoteClickHandler } =
    useWaveNavigation();
  const drop = notification.related_drops?.[0];

  if (!drop) {
    return null;
  }

  const isDirectMessage = getIsDirectMessage(drop.wave);

  const getContent = (actor: React.ReactElement) => {
    const vote = notification.additional_context.vote;
    if (typeof vote !== "number") {
      return tRich(locale, "waveStreamControls.notificationPosted", { actor });
    }
    if (vote === 0) {
      return (
        <>
          {actor} {t(locale, "waveStreamControls.resetRatingToZero")}
        </>
      );
    }

    return tRich(locale, "waveStreamControls.notificationRated", {
      actor,
      rating: (
        <span
          key="rating"
          className={`${getNotificationVoteColor(vote)} tw-font-medium`}
        >
          {formatSignedNotificationNumber(locale, vote)}
        </span>
      ),
    });
  };

  return (
    <div className="tw-flex tw-w-full tw-flex-col tw-space-y-2">
      <NotificationHeader
        author={notification.related_identity}
        actions={
          <NotificationsFollowBtn
            profile={notification.related_identity}
            size={UserFollowBtnSize.SMALL}
          />
        }
      >
        {(actor) => (
          <span className="tw-text-sm tw-font-normal tw-text-iron-400">
            {getContent(actor)}{" "}
            <NotificationTimestamp createdAt={notification.created_at} />
          </span>
        )}
      </NotificationHeader>

      <NotificationDrop
        drop={drop}
        activeDrop={activeDrop}
        onReply={onReply}
        onReplyClick={createReplyClickHandler(drop.wave.id, isDirectMessage)}
        onQuoteClick={createQuoteClickHandler(isDirectMessage)}
        onDropContentClick={onDropContentClick}
      />
    </div>
  );
}
