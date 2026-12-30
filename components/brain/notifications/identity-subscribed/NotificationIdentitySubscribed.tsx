import { tRich } from "@/i18n/messages";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/wave-stream-controls";
import type { INotificationIdentitySubscribed } from "@/types/feed.types";
import { UserFollowBtnSize } from "@/components/user/utils/UserFollowBtn";
import NotificationsFollowBtn from "../NotificationsFollowBtn";
import NotificationHeader from "../subcomponents/NotificationHeader";
import NotificationTimestamp from "../subcomponents/NotificationTimestamp";

export default function NotificationIdentitySubscribed({
  notification,
}: {
  readonly notification: INotificationIdentitySubscribed;
}) {
  const locale = useBrowserLocale();

  return (
    <div className="tw-w-full">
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
          <>
            <span className="tw-text-sm tw-font-normal tw-text-iron-400">
              {tRich(
                locale,
                "waveStreamControls.notificationStartedFollowingYou",
                {
                  actor,
                }
              )}
            </span>
            <NotificationTimestamp createdAt={notification.created_at} />
          </>
        )}
      </NotificationHeader>
    </div>
  );
}
