"use client";

import "@/i18n/namespaces/wave-discovery-score";
import "@/i18n/namespaces/wave-thread";
import { getTimeAgoShortParts } from "@/helpers/timeDisplayHelpers";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useDisplayTimeZone } from "@/hooks/useDisplayTimeZone";
import { formatInteger } from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";
import { selectCountKey } from "@/i18n/count-key";
import { t, tRich } from "@/i18n/messages";
import { ClockIcon } from "@heroicons/react/24/outline";
import { useVisibleInterval } from "@/hooks/usePageVisibility";
import type { SidebarWave } from "@/types/waves.types";
import { createContext, useContext, useState, type ReactNode } from "react";

const MINUTE_MS = 60_000;
const RECENT_DROP_MS = 10 * MINUTE_MS;

function formatWaveActivity(
  locale: SupportedLocale,
  wave: SidebarWave,
  timeZone: string | undefined,
  now: number | undefined
) {
  const timestamp = wave.latestDropTimestamp;
  if (timestamp === null) return t(locale, "waves.explore.card.noDropsYet");

  const { text: timeAgo, kind } = getTimeAgoShortParts(timestamp, now, false, {
    locale,
    timeZone,
  });
  const key = selectCountKey(locale, wave.totalDropsCount, {
    one: "waves.explore.card.dropsCount.one",
    few: "waves.explore.card.dropsCount.few",
    other: "waves.explore.card.dropsCount.other",
  });
  const count = formatInteger(locale, wave.totalDropsCount);
  const time =
    kind === "duration"
      ? t(locale, "waves.explore.card.elapsed", { timeAgo })
      : timeAgo;
  const age = now === undefined ? Number.NaN : now - timestamp;
  if (!Number.isFinite(age) || age < 0 || age >= RECENT_DROP_MS) {
    return t(locale, key, { timeAgo: time, count });
  }
  return tRich<ReactNode>(locale, key, {
    count,
    timeAgo: (
      <time
        key="time"
        dateTime={new Date(timestamp).toISOString()}
        className="tw-text-emerald-400"
      >
        {time}
      </time>
    ),
  });
}

function useWaveActivityClock(waves: readonly SidebarWave[]) {
  const [now, setNow] = useState(() => Date.now());
  const nextTick = waves.reduce((delay, wave) => {
    if (wave.latestDropTimestamp === null) return delay;
    const remaining = wave.latestDropTimestamp + RECENT_DROP_MS - now;
    return remaining > 0 ? Math.min(delay, remaining) : delay;
  }, MINUTE_MS);
  useVisibleInterval(() => setNow(Date.now()), waves.length ? nextTick : null);
  return now;
}

// A single visible-page timer updates the activity labels without rerendering the grid.
const DiscoverActivityTime = createContext<number | undefined>(undefined);

export function DiscoverActivityClock({
  waves,
  children,
}: {
  readonly waves: readonly SidebarWave[];
  readonly children: ReactNode;
}) {
  const now = useWaveActivityClock(waves);
  return (
    <DiscoverActivityTime.Provider value={now}>
      {children}
    </DiscoverActivityTime.Provider>
  );
}

function useWaveActivityLabel(wave: SidebarWave, now?: number) {
  const locale = useBrowserLocale();
  const { timeZone } = useDisplayTimeZone();
  return formatWaveActivity(locale, wave, timeZone, now);
}

export function WaveActivityLabel({ wave }: { readonly wave: SidebarWave }) {
  const activity = useWaveActivityLabel(wave);
  return <span className="[overflow-wrap:anywhere]">{activity}</span>;
}

export function WaveActivityRow({
  wave,
  horizontalOnMobile,
}: {
  readonly wave: SidebarWave;
  readonly horizontalOnMobile: boolean;
}) {
  return (
    <div
      className={`${horizontalOnMobile ? "tw-mt-1 tw-font-medium tw-text-iron-500 md:tw-mt-1.5 md:tw-text-iron-400" : "tw-mt-2.5 tw-text-iron-500"} tw-flex tw-flex-wrap tw-items-center tw-gap-x-2 tw-gap-y-1 tw-text-xs`}
    >
      {!horizontalOnMobile && wave.latestDropTimestamp !== null && (
        <ClockIcon
          aria-hidden="true"
          className="tw-size-3 tw-flex-shrink-0"
          strokeWidth={1.75}
        />
      )}
      <WaveActivityLabel wave={wave} />
    </div>
  );
}

export function DiscoverActivityRow({
  wave,
  mobile = false,
}: {
  readonly wave: SidebarWave;
  readonly mobile?: boolean;
}) {
  const now = useContext(DiscoverActivityTime);
  const label = useWaveActivityLabel(wave, now);
  if (mobile)
    return <span className="tw-text-xs tw-text-iron-400">{label}</span>;
  return (
    <div className="tw-mt-1 tw-flex tw-items-center tw-gap-1.5 tw-text-xs tw-font-medium tw-text-iron-300/80">
      {wave.latestDropTimestamp !== null &&
        (typeof label === "string" ? (
          <ClockIcon
            aria-hidden="true"
            className="tw-size-3 tw-shrink-0"
            strokeWidth={1.75}
          />
        ) : (
          <span
            aria-hidden="true"
            className="tw-size-1.5 tw-shrink-0 tw-rounded-full tw-bg-emerald-400"
          />
        ))}
      <span className="[overflow-wrap:anywhere]">{label}</span>
    </div>
  );
}
