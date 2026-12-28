import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t, tRich } from "@/i18n/messages";
import "@/i18n/namespaces/wave-stream-controls";
import { AuthContext } from "@/components/auth/Auth";
import { UserFollowBtnSize } from "@/components/user/utils/UserFollowBtn";
import { ApiNotificationCause } from "@/generated/models/ApiNotificationCause";
import type {
  INotificationIdentityNic,
  INotificationIdentityRep,
} from "@/types/feed.types";
import Link from "next/link";
import { Fragment, useContext, type ReactNode } from "react";
import NotificationsFollowBtn from "../NotificationsFollowBtn";
import NotificationHeader from "../subcomponents/NotificationHeader";
import NotificationTimestamp from "../subcomponents/NotificationTimestamp";
import {
  formatSignedNotificationNumber,
  getNotificationRatingColor,
  isNotificationNumber,
} from "../utils/notificationRatingUtils";

interface NotificationIdentityRatingProps {
  readonly notification: INotificationIdentityRep | INotificationIdentityNic;
}

function NotificationRatingInlinePart({
  label,
  value,
  separator = "bullet",
}: {
  readonly label: ReactNode;
  readonly value: number | null | undefined;
  readonly separator?: "bullet" | "arrow";
}) {
  const locale = useBrowserLocale();
  if (!isNotificationNumber(value)) {
    return null;
  }

  return (
    <span className="tw-inline-flex tw-min-w-0 tw-max-w-full tw-flex-wrap tw-items-baseline tw-gap-x-1">
      <span
        className={
          separator === "arrow"
            ? "tw-text-base tw-font-bold tw-text-iron-400"
            : "tw-text-xs tw-font-bold tw-text-iron-400"
        }
      >
        {separator === "arrow" ? "\u2192" : "\u2022"}
      </span>
      <span className="tw-text-iron-400">{label}</span>
      <span
        className={`tw-font-medium tw-tabular-nums ${getNotificationRatingColor(
          value
        )}`}
      >
        {formatSignedNotificationNumber(locale, value)}
      </span>
    </span>
  );
}

export default function NotificationIdentityRating({
  notification,
}: NotificationIdentityRatingProps) {
  const locale = useBrowserLocale();
  const { connectedProfile } = useContext(AuthContext);
  const isRep = notification.cause === ApiNotificationCause.IdentityRep;
  const { amount, rater_rating, total } = notification.additional_context;
  const category =
    "category" in notification.additional_context
      ? notification.additional_context.category
      : undefined;

  const ratingLabel = isRep ? "REP" : "NIC";
  const profileHref = connectedProfile?.handle
    ? `/${connectedProfile.handle}`
    : null;
  const metric = (
    <span key="metric" className="tw-font-medium tw-text-iron-300">
      {ratingLabel}
    </span>
  );
  const categoryName = (
    <span key="category" className="tw-font-medium tw-text-iron-300">
      {category}
    </span>
  );
  const ratingPhrase = isRep
    ? metric
    : tRich<ReactNode>(locale, "waves.streamControls.notifications.nicRating", {
        metric,
      });
  const description = category
    ? tRich<ReactNode>(
        locale,
        "waves.streamControls.notifications.ratingCategory",
        { metric: ratingPhrase, category: categoryName }
      )
    : ratingPhrase;
  const totalLabel =
    isRep && category
      ? tRich<ReactNode>(
          locale,
          "waves.streamControls.notifications.categoryTotal",
          { category: categoryName }
        )
      : tRich<ReactNode>(
          locale,
          "waves.streamControls.notifications.metricTotal",
          { metric }
        );

  return (
    <div className="tw-w-full">
      <NotificationHeader
        author={notification.related_identity}
        authorClassName="tw-text-base"
        actions={
          <NotificationsFollowBtn
            profile={notification.related_identity}
            size={UserFollowBtnSize.SMALL}
          />
        }
      >
        <span className="tw-text-base tw-font-normal tw-text-iron-400">
          {tRich<ReactNode>(
            locale,
            "waves.streamControls.notifications.ratingUpdated",
            {
              rating: profileHref ? (
                <Link
                  key="profile"
                  href={profileHref}
                  prefetch={false}
                  className="tw-rounded-sm tw-text-base tw-no-underline tw-underline-offset-4 focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400 focus-visible:tw-ring-offset-2 focus-visible:tw-ring-offset-iron-950 desktop-hover:hover:tw-underline"
                >
                  {description}
                </Link>
              ) : (
                <Fragment key="rating">{description}</Fragment>
              ),
            }
          )}
        </span>
        <NotificationRatingInlinePart
          label={t(locale, "waves.streamControls.notifications.ratingChange")}
          value={amount}
        />
        <NotificationRatingInlinePart
          label={t(locale, "waves.streamControls.notifications.newRating")}
          value={rater_rating}
          separator="arrow"
        />
        <NotificationRatingInlinePart label={totalLabel} value={total} />
        <NotificationTimestamp
          createdAt={notification.created_at}
          className="tw-text-base"
        />
      </NotificationHeader>
    </div>
  );
}
