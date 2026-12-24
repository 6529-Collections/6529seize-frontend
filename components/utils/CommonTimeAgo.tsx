import {
  useDisplayTimeZone,
  useTimeAgoShort,
} from "@/hooks/useDisplayTimeZone";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import type { SupportedLocale } from "@/i18n/locales";
import { withDisplayTimeZone } from "@/lib/display-time-zone/displayTimeZone";
import { useEffect, useState } from "react";

import { getTimeAgo } from "@/helpers/Helpers";

function RelativeTime({
  timestamp,
  short,
  locale,
}: {
  readonly timestamp: number;
  readonly short: boolean;
  readonly locale: SupportedLocale;
}) {
  const timeAgoShort = useTimeAgoShort();
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const interval = setInterval(() => {
      setNow(Date.now());
    }, 60_000);

    return () => {
      clearInterval(interval);
    };
  }, []);

  return short
    ? timeAgoShort(timestamp, now, false, { locale })
    : getTimeAgo(timestamp, locale, now);
}

export default function CommonTimeAgo({
  timestamp,
  short = false,
  className = "tw-text-sm sm:tw-text-base",
}: {
  readonly timestamp: number;
  readonly short?: boolean | undefined;
  readonly className?: string | undefined;
}) {
  const locale = useBrowserLocale();
  const zone = useDisplayTimeZone();
  const date = new Date(timestamp);
  const isoTimestamp = date.toISOString();
  // The hover title follows the display zone too, so a screenshot of it
  // shows UTC (with its name) when UTC is on.
  const readableTimestamp = date.toLocaleString(
    locale,
    withDisplayTimeZone(zone, {})
  );

  return (
    <time
      className={`tw-whitespace-nowrap tw-font-normal tw-text-iron-500 ${className}`}
      dateTime={isoTimestamp}
      title={readableTimestamp}
    >
      <RelativeTime
        key={`${timestamp}-${short}`}
        timestamp={timestamp}
        short={short}
        locale={locale}
      />
    </time>
  );
}
