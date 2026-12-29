import Link from "next/link";
import ArtworkNotificationThumbnail from "@/components/notifications/ArtworkNotificationThumbnail";
import { getCompetitionDropRoute } from "@/helpers/competition.helpers";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/competitions";
import { t, tRich } from "@/i18n/messages";
import type { INotificationArtistArtwork } from "@/types/feed.types";
import NotificationTimestamp from "./subcomponents/NotificationTimestamp";

export default function NotificationArtistArtwork({
  notification,
}: {
  readonly notification: INotificationArtistArtwork;
}) {
  const locale = useBrowserLocale();
  const identity = notification.related_identity;
  const artist = identity.is_anonymous
    ? t(locale, "competitions.anonymousAuthor")
    : (identity.handle ?? t(locale, "notifications.unknownProfile"));
  const context = notification.additional_context;
  const title = context.artwork_title?.trim() ?? "";
  const artworkLabel =
    title.length > 0 ? title : t(locale, "artworkAlerts.untitled");
  const href = getCompetitionDropRoute(
    context.wave_id,
    context.competition_id,
    context.drop_id
  );
  const linkClass =
    "tw-rounded-sm tw-font-semibold tw-text-iron-50 tw-underline tw-underline-offset-4 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-400";
  return (
    <div className="tailwind-scope tw-flex tw-min-w-0 tw-items-center tw-gap-3 tw-py-3">
      <ArtworkNotificationThumbnail notification={notification} />
      <div className="tw-min-w-0 tw-flex-1 tw-text-sm tw-font-normal tw-leading-6 tw-text-iron-400 [overflow-wrap:anywhere]">
        {tRich(locale, "artworkAlerts.notification", {
          artist,
          artwork: (
            <Link
              key="artwork"
              href={href}
              prefetch={false}
              className={linkClass}
            >
              {artworkLabel}
            </Link>
          ),
          competition: context.competition_title,
        })}{" "}
        <NotificationTimestamp createdAt={notification.created_at} />
      </div>
    </div>
  );
}
