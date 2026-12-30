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
    <span className="tw-whitespace-nowrap tw-text-xs tw-font-normal tw-text-iron-500 group-data-[typography=identity]/profile-activity:tw-text-meta group-data-[typography=identity]/profile-activity:tw-leading-5 lg:tw-text-sm">
      {timeAgo}
    </span>
  );
}
