import "@/i18n/namespaces/wave-stream-controls";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatInteger, formatRelativeTime } from "@/i18n/format";
import type { MessageLocale } from "@/i18n/locales";
import { waveCountLabel } from "@/components/waves/utils/waveCountLabel";
import "@/i18n/namespaces/wave-thread";
import { t } from "@/i18n/messages";
import { useTimeAgoShort } from "@/hooks/useDisplayTimeZone";
import { useMemo } from "react";
import type { ApiWaveMin } from "@/generated/models/ApiWaveMin";
import { useWaveById } from "@/hooks/useWaveById";
import WavePicture from "@/components/waves/WavePicture";

interface WaveProfileTooltipProps {
  readonly waveId: string;
  readonly initialWave?: ApiWaveMin | null;
  readonly fallbackName?: string | undefined;
}

function formatLastDropTime(
  timestamp: number,
  locale: MessageLocale,
  timeAgoShort: ReturnType<typeof useTimeAgoShort>
) {
  const now = Date.now();
  const minutes = Math.floor((now - timestamp) / 60_000);
  if (locale === "en-US" || locale === "en-GB" || minutes >= 1440) {
    return timeAgoShort(timestamp, now, false, { locale });
  }
  if (minutes < 1) return formatRelativeTime(locale, 0, "second");
  if (minutes < 60)
    return formatRelativeTime(locale, -minutes, "minute", { style: "short" });
  return formatRelativeTime(locale, -Math.floor(minutes / 60), "hour", {
    style: "short",
  });
}

export default function WaveProfileTooltip({
  waveId,
  initialWave = null,
  fallbackName,
}: WaveProfileTooltipProps) {
  const locale = useBrowserLocale();
  const timeAgoShort = useTimeAgoShort();
  const { wave } = useWaveById(waveId);

  const waveName =
    wave?.name ??
    initialWave?.name ??
    fallbackName ??
    t(locale, "waveStreamControls.profileFallback", { id: waveId });
  const wavePicture = wave?.picture ?? initialWave?.picture ?? null;
  const authorHandle =
    wave?.author.handle ?? wave?.author.primary_address ?? null;

  const contributors = useMemo(
    () =>
      wave?.contributors_overview
        .map((contributor) => ({
          pfp: contributor.contributor_pfp,
          identity: contributor.contributor_identity,
        }))
        .filter((contributor) => !!contributor.pfp) ?? [],
    [wave?.contributors_overview]
  );

  const dropsCount = wave?.metrics.drops_count;
  const subscribersCount = wave?.metrics.subscribers_count;
  const latestDropTimestamp = wave?.metrics.latest_drop_timestamp;
  const statsReady = Boolean(wave?.metrics);
  const hasDrops = typeof dropsCount === "number" && dropsCount > 0;
  const lastDropLabel =
    hasDrops && typeof latestDropTimestamp === "number"
      ? t(locale, "waveStreamControls.profileLastDrop", {
          time: formatLastDropTime(latestDropTimestamp, locale, timeAgoShort),
        })
      : t(locale, "waves.explore.card.noDropsYet");

  return (
    <div
      lang={locale}
      className="tailwind-scope tw-[overflow-wrap:anywhere] tw-min-w-[min(260px,calc(100vw-2rem))] tw-max-w-[min(320px,calc(100vw-2rem))] tw-bg-iron-950 tw-p-4"
    >
      <div className="tw-flex tw-items-start tw-gap-3">
        <div className="tw-h-10 tw-w-10 tw-flex-shrink-0">
          <WavePicture
            name={waveName}
            picture={wavePicture}
            contributors={contributors}
          />
        </div>
        <div className="tw-flex tw-min-w-0 tw-flex-1 tw-flex-col">
          <span className="tw-whitespace-normal tw-text-sm tw-font-semibold tw-text-iron-50">
            {waveName}
          </span>
          {authorHandle && (
            <span className="tw-whitespace-normal tw-text-xs tw-text-iron-400">
              @{authorHandle}
            </span>
          )}
        </div>
      </div>

      <div className="tw-mt-3">
        {statsReady ? (
          <>
            <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-x-4 tw-gap-y-1 tw-text-xs tw-text-iron-400">
              <span className="tw-inline-flex tw-min-w-0 tw-flex-wrap tw-items-center tw-gap-1">
                <span className="tw-font-medium tw-text-iron-100">
                  {typeof dropsCount === "number"
                    ? formatInteger(locale, dropsCount)
                    : "--"}
                </span>
                <span className="tw-text-iron-400">
                  {waveCountLabel(locale, "profileDrops", dropsCount)}
                </span>
              </span>
              <span className="tw-inline-flex tw-min-w-0 tw-flex-wrap tw-items-center tw-gap-1">
                <span className="tw-font-medium tw-text-iron-100">
                  {typeof subscribersCount === "number"
                    ? formatInteger(locale, subscribersCount)
                    : "--"}
                </span>
                <span className="tw-text-iron-400">
                  {t(locale, "waveStreamControls.joinedStatus")}
                </span>
              </span>
            </div>
            <div className="tw-mt-2 tw-text-[11px] tw-text-iron-400">
              {lastDropLabel}
            </div>
          </>
        ) : (
          <div className="tw-h-4 tw-w-40 tw-max-w-full tw-animate-pulse tw-rounded tw-bg-iron-800/60 motion-reduce:tw-animate-none" />
        )}
      </div>
    </div>
  );
}
