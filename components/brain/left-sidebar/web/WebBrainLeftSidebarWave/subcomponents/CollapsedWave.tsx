import Link from "next/link";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatInteger, selectPluralCategory } from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/wave-sidebar";
import { WaveAvatar } from "./WaveAvatar";
import type { WaveTooltipPlacement } from "./WaveTooltip";
import { WaveTooltip } from "./WaveTooltip";
import type { MinimalWave } from "@/contexts/wave/hooks/useEnhancedWavesListCore";

interface CollapsedWaveProps {
  readonly formattedWaveName: string;
  readonly haveNewDrops: boolean;
  readonly href: string;
  readonly isActive: boolean;
  readonly isAnnouncement?: boolean | undefined;
  readonly isDropWave: boolean;
  readonly onMouseEnter?: (() => void) | undefined;
  readonly onMouseLeave?: (() => void) | undefined;
  readonly onClick: (e: React.MouseEvent<HTMLAnchorElement>) => void;
  readonly showTooltip: boolean;
  readonly tooltipId: string;
  readonly tooltipPlacement: WaveTooltipPlacement;
  readonly wave: MinimalWave;
  readonly hasUnreadSubwaves?: boolean | undefined;
}

const getCollapsedWaveLinkLabel = (
  locale: SupportedLocale,
  {
    formattedWaveName: name,
    haveNewDrops,
    isActive,
    hasUnreadSubwaves,
    wave,
  }: Pick<
    CollapsedWaveProps,
    | "formattedWaveName"
    | "haveNewDrops"
    | "isActive"
    | "hasUnreadSubwaves"
    | "wave"
  >
) => {
  const showsUnreadDropsBadge =
    !wave.isMuted && (wave.unreadDropsCount > 0 || (!isActive && haveNewDrops));
  const unreadDropsCount = Math.max(
    wave.unreadDropsCount,
    wave.newDropsCount.count
  );

  if (!showsUnreadDropsBadge || unreadDropsCount <= 0) {
    return hasUnreadSubwaves
      ? t(locale, "waves.sidebar.collapsedUnreadSubwaves", { name })
      : name;
  }

  const one = selectPluralCategory(locale, unreadDropsCount) === "one";
  const params = { name, count: formatInteger(locale, unreadDropsCount) };
  if (hasUnreadSubwaves) {
    return t(
      locale,
      one
        ? "waves.sidebar.collapsedUnreadWithSubwaves.one"
        : "waves.sidebar.collapsedUnreadWithSubwaves.other",
      params
    );
  }
  return t(
    locale,
    one
      ? "waves.sidebar.collapsedUnread.one"
      : "waves.sidebar.collapsedUnread.other",
    params
  );
};

export const CollapsedWave = ({
  formattedWaveName,
  haveNewDrops,
  href,
  isActive,
  isAnnouncement = false,
  isDropWave,
  onMouseEnter,
  onMouseLeave,
  onClick,
  showTooltip,
  tooltipId,
  tooltipPlacement,
  wave,
  hasUnreadSubwaves = false,
}: CollapsedWaveProps) => {
  const locale = useBrowserLocale();
  const linkLabel = getCollapsedWaveLinkLabel(locale, {
    formattedWaveName,
    haveNewDrops,
    isActive,
    hasUnreadSubwaves,
    wave,
  });

  return (
    <div
      className={`tw-group tw-flex tw-h-full tw-min-h-11 tw-items-center tw-justify-center tw-transition-colors tw-duration-200 tw-ease-out ${
        isActive
          ? "tw-bg-iron-700/60 desktop-hover:hover:tw-bg-iron-700/70"
          : "desktop-hover:hover:tw-bg-iron-900/70"
      }`}
    >
      <Link
        href={href}
        prefetch={false}
        aria-label={linkLabel}
        {...(onMouseEnter ? { onMouseEnter } : {})}
        {...(onMouseLeave ? { onMouseLeave } : {})}
        onClick={onClick}
        className="tw-flex tw-size-11 tw-items-center tw-justify-center tw-no-underline focus-visible:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-inset focus-visible:tw-ring-primary-400"
        {...(showTooltip ? { "data-tooltip-id": tooltipId } : {})}
      >
        <div className="tw-relative">
          <WaveAvatar
            isActive={isActive}
            isAnnouncement={isAnnouncement}
            isDropWave={isDropWave}
            showNewDropsBadge={!isActive && haveNewDrops}
            wave={wave}
          />
          {hasUnreadSubwaves && (
            <span
              aria-hidden="true"
              className="tw-absolute tw-right-[-3px] tw-top-[-3px] tw-size-2.5 tw-rounded-full tw-border tw-border-solid tw-border-iron-950 tw-bg-primary-400"
            />
          )}
        </div>
      </Link>
      {showTooltip && (
        <WaveTooltip id={tooltipId} place={tooltipPlacement}>
          {formattedWaveName}
        </WaveTooltip>
      )}
    </div>
  );
};
