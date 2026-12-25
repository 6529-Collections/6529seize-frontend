import { PROFILE_ACTIVITY_META } from "@/components/profile-activity/profileActivityTypography";
import type { ProfileActivityLog } from "@/entities/IProfile";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatActivityTime } from "@/components/latest-activity/formatActivityTime";

export default function ProfileActivityLogItemTimeAgo({
  log,
}: {
  readonly log: ProfileActivityLog;
}) {
  const locale = useBrowserLocale();
  const timeAgo = formatActivityTime(
    locale,
    new Date(log.created_at).getTime(),
    "profile"
  );
  return (
    <span
      className={`tw-whitespace-nowrap tw-text-xs tw-font-normal tw-text-iron-500 lg:tw-text-sm ${PROFILE_ACTIVITY_META}`}
    >
      {timeAgo}
    </span>
  );
}
