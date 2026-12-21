"use client";

import "@/i18n/namespaces/wave-drop-controls";
import BodyPortalTooltip from "@/components/utils/tooltip/BodyPortalTooltip";
import { TOOLTIP_STYLES } from "@/helpers/tooltip.helpers";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import useLongPressInteraction from "@/hooks/useLongPressInteraction";
import { formatInteger } from "@/i18n/format";
import { t, tRich } from "@/i18n/messages";
import Link from "next/link";
import { useEffect, useRef, type ReactNode } from "react";

export interface ReactionParticipant {
  readonly id: string;
  readonly handle?: string | null | undefined;
  readonly pfp?: string | null | undefined;
  readonly name?: string | undefined;
}

interface ReactionChipProps {
  readonly tooltipId: string;
  readonly isTouchDevice: boolean;
  readonly canReact: boolean;
  readonly inspectWhenReadOnly?: boolean;
  readonly selected: boolean;
  readonly count: number;
  readonly profiles: readonly ReactionParticipant[];
  readonly isDetailsLoading?: boolean;
  readonly tooltipEmoji?: ReactNode;
  readonly label?: string;
  readonly className: string;
  readonly children: ReactNode;
  readonly onToggle: () => void | Promise<void>;
  readonly onOpenDetails: () => void;
  readonly onTooltipOpenChange?: (isOpen: boolean) => void;
}

export default function ReactionChip({
  tooltipId,
  isTouchDevice,
  canReact,
  inspectWhenReadOnly = false,
  selected,
  count,
  profiles,
  isDetailsLoading = false,
  tooltipEmoji,
  label,
  className,
  children,
  onToggle,
  onOpenDetails,
  onTooltipOpenChange,
}: ReactionChipProps) {
  const suppressClick = useRef(false);
  const canInspect = canReact || inspectWhenReadOnly;
  const { touchHandlers } = useLongPressInteraction({
    hasTouchScreen: isTouchDevice,
    longPressDuration: 400,
    preventDefault: false,
    onInteractionStart: () => {
      suppressClick.current = true;
      onOpenDetails();
    },
  });

  useEffect(() => {
    if (isTouchDevice) return;
    return () => onTooltipOpenChange?.(false);
  }, [isTouchDevice, onTooltipOpenChange]);

  return (
    <>
      <button
        type="button"
        className={className}
        aria-label={label}
        aria-pressed={selected}
        aria-disabled={!canReact}
        aria-keyshortcuts={canInspect ? "ArrowDown" : undefined}
        disabled={!canInspect}
        data-text-selection-exclude="true"
        {...(!isTouchDevice && { "data-tooltip-id": tooltipId })}
        onClick={(event) => {
          if (event.detail !== 0 && suppressClick.current) {
            suppressClick.current = false;
            return;
          }
          if (canReact) void onToggle();
        }}
        onKeyDown={(event) => {
          if (event.key !== "ArrowDown" || !canInspect) return;
          event.preventDefault();
          event.stopPropagation();
          onOpenDetails();
        }}
        onTouchStart={(event) => {
          event.stopPropagation();
          suppressClick.current = false;
          touchHandlers.onTouchStart(event);
        }}
        onTouchMove={(event) => {
          event.stopPropagation();
          touchHandlers.onTouchMove(event);
        }}
        onTouchEnd={(event) => {
          event.stopPropagation();
          touchHandlers.onTouchEnd();
        }}
        onTouchCancel={(event) => {
          event.stopPropagation();
          touchHandlers.onTouchCancel();
        }}
        onContextMenu={(event) => {
          if (isTouchDevice) event.preventDefault();
        }}
      >
        {children}
      </button>
      {!isTouchDevice && (
        <BodyPortalTooltip
          id={tooltipId}
          {...(onTooltipOpenChange && { setIsOpen: onTooltipOpenChange })}
          className="tailwind-scope tw-max-w-[min(24rem,calc(100vw-2rem))] tw-break-words"
          delayShow={250}
          place="bottom"
          opacity={1}
          clickable
          style={{ ...TOOLTIP_STYLES, zIndex: 999, pointerEvents: "auto" }}
          globalCloseEvents={{ escape: true, scroll: true, resize: true }}
        >
          <div className="tw-flex tw-items-center tw-gap-2">
            {tooltipEmoji}
            <ReactionPreview
              count={count}
              profiles={profiles}
              isLoading={isDetailsLoading}
              showShortcutHint={canInspect}
              onOpenDetails={onOpenDetails}
            />
          </div>
        </BodyPortalTooltip>
      )}
    </>
  );
}

function ReactionPreview({
  count,
  profiles,
  isLoading,
  showShortcutHint,
  onOpenDetails,
}: {
  readonly count: number;
  readonly profiles: readonly ReactionParticipant[];
  readonly isLoading: boolean;
  readonly showShortcutHint: boolean;
  readonly onOpenDetails: () => void;
}) {
  const locale = useBrowserLocale();

  if (profiles.length === 0) {
    if (isLoading) {
      return t(
        locale,
        "waves.dropControls.dropReactions.loadingReactionsStatus"
      );
    }
    return t(
      locale,
      count === 1
        ? "waves.dropControls.dropReactions.countOne"
        : "waves.dropControls.dropReactions.countOther",
      { count: formatInteger(locale, count) }
    );
  }

  const previewProfiles = profiles.slice(0, 3);
  const moreCount = count - previewProfiles.length;
  const parts = new Intl.ListFormat(locale, {
    type: moreCount > 0 ? "unit" : "conjunction",
  }).formatToParts(
    previewProfiles.map(({ name, handle, id }) => name ?? handle ?? id)
  );
  let profileIndex = 0;
  const names = parts.map(({ type, value }) => {
    if (type === "literal") return value;
    const profile = previewProfiles[profileIndex++];
    if (!profile?.handle) return value;
    return (
      <Link
        key={profile.id}
        href={`/${profile.handle}`}
        prefetch={false}
        className="tw-text-primary-400 tw-no-underline hover:tw-text-primary-300 hover:tw-underline"
        onClick={(event) => event.stopPropagation()}
      >
        {value}
      </Link>
    );
  });

  return (
    <div className="tw-min-w-0">
      {tRich(locale, "waves.dropControls.dropReactions.by", { names })}
      {moreCount > 0 && (
        <>
          {" "}
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              onOpenDetails();
            }}
            className="tw-cursor-pointer tw-border-0 tw-bg-transparent tw-p-0 tw-text-primary-400 tw-underline hover:tw-text-primary-300"
          >
            {t(
              locale,
              moreCount === 1
                ? "waves.dropControls.dropReactions.moreOne"
                : "waves.dropControls.dropReactions.moreOther",
              { count: formatInteger(locale, moreCount) }
            )}
          </button>
        </>
      )}
      {showShortcutHint && (
        <span className="tw-mt-1 tw-block tw-text-xs tw-text-iron-200">
          {t(locale, "waves.dropControls.dropReactions.keyboardDetailsHint")}
        </span>
      )}
    </div>
  );
}
