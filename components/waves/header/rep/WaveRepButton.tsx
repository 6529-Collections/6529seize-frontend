"use client";

import MyStreamActionTooltip from "@/components/brain/my-stream/MyStreamActionTooltip";
import Button from "@/components/utils/button/Button";
import {
  COMPACT_ACTION_BUTTON_SIZE_CLASS,
  COMPACT_ACTION_ICON_CLASS,
  COMPACT_ACTION_ICON_STROKE_WIDTH,
  COMPACT_ACTION_TOUCH_TARGET_CLASS,
} from "@/components/utils/button/compactActionButtonStyles";
import type { ApiWave } from "@/generated/models/ApiWave";
import useIsTouchDevice from "@/hooks/useIsTouchDevice";
import { formatNumber } from "@/i18n/format";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import type { MessageLocale } from "@/i18n/locales";
import "@/i18n/namespaces/wave-thread";
import { t } from "@/i18n/messages";
import { ScaleIcon } from "@heroicons/react/24/outline";
import { useState } from "react";
import clsx from "clsx";
import WaveRepRatingModal from "./WaveRepRatingModal";

const formatCompactRep = (locale: MessageLocale, value: number): string =>
  formatNumber(locale, value, {
    notation: "compact",
    maximumFractionDigits: 1,
  });

type WaveRepButtonVariant = "default" | "compact";

export default function WaveRepButton({
  wave,
  variant = "default",
  iconOnly = false,
}: {
  readonly wave: ApiWave;
  readonly variant?: WaveRepButtonVariant | undefined;
  readonly iconOnly?: boolean;
}) {
  const locale = useBrowserLocale();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const isTouchDevice = useIsTouchDevice();
  const authenticatedUserContribution =
    wave.wave_rep?.authenticated_user_contribution ?? 0;
  const hasUserContribution = authenticatedUserContribution !== 0;
  const actionText = hasUserContribution
    ? t(locale, "waves.rep.action.edit")
    : t(locale, "waves.rep.action.add");
  const label = hasUserContribution
    ? t(locale, "waves.rep.action.editAriaLabel", {
        contribution: formatCompactRep(locale, authenticatedUserContribution),
      })
    : t(locale, "waves.rep.action.addAriaLabel");
  const tooltipContent = t(locale, "waves.rep.action.tooltip");
  const tooltipId = `wave-rep-rating-${wave.id}`;
  const showTooltip = !isTouchDevice && !isModalOpen;
  return (
    <>
      <Button
        type="button"
        aria-label={label}
        data-wave-typography="preserve"
        {...(showTooltip
          ? {
              "data-tooltip-id": tooltipId,
              "data-tooltip-content": tooltipContent,
            }
          : {})}
        onClick={() => setIsModalOpen(true)}
        variant={variant === "compact" ? "tertiaryOutline" : "tertiaryStrong"}
        size={null}
        className={clsx(
          COMPACT_ACTION_TOUCH_TARGET_CLASS,
          iconOnly
            ? "tw-size-8 tw-p-0 tw-text-xs"
            : COMPACT_ACTION_BUTTON_SIZE_CLASS
        )}
      >
        <ScaleIcon
          className={COMPACT_ACTION_ICON_CLASS}
          strokeWidth={COMPACT_ACTION_ICON_STROKE_WIDTH}
          aria-hidden="true"
        />
        <span className={iconOnly ? "tw-sr-only" : undefined}>
          {actionText}
        </span>
      </Button>
      {showTooltip && (
        <MyStreamActionTooltip id={tooltipId} place="bottom-end" />
      )}
      {isModalOpen && (
        <WaveRepRatingModal wave={wave} onClose={() => setIsModalOpen(false)} />
      )}
    </>
  );
}
