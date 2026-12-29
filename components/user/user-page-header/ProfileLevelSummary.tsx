import { ChevronRightIcon } from "@heroicons/react/24/outline";
import { useId, useState, type ReactNode } from "react";
import MobileWrapperDialog from "@/components/mobile-wrapper-dialog/MobileWrapperDialog";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/identity-page";
import ProfileAscent from "./ProfileAscent";
import type { LevelChart } from "./ProfileLevelScale";

const compareClass =
  "tw-mt-[5px] tw-flex tw-min-h-11 tw-w-full tw-items-center tw-justify-between tw-gap-1 tw-border-0 tw-bg-transparent tw-p-0 tw-text-[13px] tw-leading-[21px] tw-text-iron-50 focus-visible:tw-outline focus-visible:tw-outline-primary-300 active:tw-text-primary-300 data-[pressed=true]:tw-text-primary-300";

export default function ProfileLevelSummary({
  title,
  total,
  children,
  chart,
}: {
  readonly title: string;
  readonly total: ReactNode;
  readonly children: ReactNode;
  readonly chart: LevelChart;
}) {
  const locale = useBrowserLocale();
  const panel = useId();
  const [open, setOpen] = useState(false);
  // Touch browsers can defer :active until the finger lifts.
  const [pressed, setPressed] = useState(false);
  const clearPressed = () => setPressed(false);
  const compareLabel = t(locale, "identityPage.scale.explore");
  const showLevel = () => setOpen(true);
  return (
    <div
      data-profile-level=""
      className="tw-mt-[21px] tw-min-w-0 tw-rounded-xl tw-bg-iron-950 tw-px-4 tw-pb-0 tw-pt-4 tw-text-[13px] tw-tabular-nums tw-leading-[21px] tw-text-iron-400 [overflow-wrap:anywhere]"
    >
      <div className="tw-flex tw-flex-wrap tw-items-baseline tw-justify-between tw-gap-x-2">
        <button
          type="button"
          aria-haspopup="dialog"
          className="-tw-my-1 tw-min-h-8 tw-border-0 tw-bg-transparent tw-p-0 tw-text-xl tw-font-semibold tw-leading-6 tw-tracking-tight tw-text-iron-50 focus-visible:tw-outline focus-visible:tw-outline-primary-300"
          onClick={showLevel}
        >
          {title}
        </button>
        {total}
      </div>
      {children}
      <button
        type="button"
        aria-haspopup="dialog"
        className={compareClass}
        data-pressed={pressed || undefined}
        onPointerDown={(event) => {
          if (event.pointerType === "touch") setPressed(true);
        }}
        onPointerUp={clearPressed}
        onPointerCancel={clearPressed}
        onLostPointerCapture={clearPressed}
        onClick={showLevel}
      >
        {compareLabel}
        <ChevronRightIcon
          aria-hidden="true"
          className="tw-size-3.5 tw-shrink-0 tw-stroke-2 rtl:tw-rotate-180"
        />
      </button>
      <MobileWrapperDialog
        isOpen={open}
        title={compareLabel}
        titleClassName="!tw-text-lg tw-tracking-tight"
        onClose={() => setOpen(false)}
        focusTitleOnOpen
        showHeaderCloseButton
        enableDragToClose
        showDragHandle
        tall
        showScrollbar
        surfaceClassName="tw-bg-iron-950"
      >
        <div
          data-level-detail=""
          className="tw-min-w-0 tw-px-4 tw-pt-4 tw-text-sm tw-tabular-nums tw-text-iron-50 tw-@container [overflow-wrap:anywhere] sm:tw-px-6"
        >
          <ProfileAscent {...chart} inSheet panel={panel} />
        </div>
      </MobileWrapperDialog>
    </div>
  );
}
