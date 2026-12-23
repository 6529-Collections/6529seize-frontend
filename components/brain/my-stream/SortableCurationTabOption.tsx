import "@/i18n/namespaces/wave-stream-controls";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import type { CSSProperties } from "react";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import MyStreamActionTooltip from "./MyStreamActionTooltip";
import {
  DesktopTabButton,
  type DesktopTabButtonProps,
} from "./MyStreamWaveTabOption";

function ReorderHandleIcon({
  className,
}: {
  readonly className?: string | undefined;
}) {
  return (
    <svg
      aria-hidden="true"
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
    >
      <circle cx="9" cy="6" r="1.5" />
      <circle cx="15" cy="6" r="1.5" />
      <circle cx="9" cy="12" r="1.5" />
      <circle cx="15" cy="12" r="1.5" />
      <circle cx="9" cy="18" r="1.5" />
      <circle cx="15" cy="18" r="1.5" />
    </svg>
  );
}

export function SortableCurationTabOption({
  option,
  activeKey,
  inactiveTone,
  isSortingDisabled,
  tabProps,
  onSelect,
}: DesktopTabButtonProps & {
  readonly isSortingDisabled: boolean;
}) {
  const locale = useBrowserLocale();
  const {
    attributes,
    isDragging,
    listeners,
    setActivatorNodeRef,
    setNodeRef,
    transform,
    transition,
  } = useSortable({
    id: option.key,
    disabled: isSortingDisabled,
  });
  const style: CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    zIndex: isDragging ? 10 : undefined,
    opacity: isDragging ? 0.85 : undefined,
  };
  const reorderTooltipId = `${option.key}-reorder-tooltip`;

  return (
    <div ref={setNodeRef} style={style} className="tw-flex tw-items-center">
      <button
        ref={setActivatorNodeRef}
        type="button"
        disabled={isSortingDisabled}
        aria-label={t(locale, "waves.streamControls.dragCurationTab", {
          label: option.label,
        })}
        data-tooltip-id={reorderTooltipId}
        data-tooltip-content={t(
          locale,
          "waves.streamControls.reorder.dragTooltip"
        )}
        className="tw-inline-flex tw-h-8 tw-w-4 tw-flex-shrink-0 tw-items-center tw-justify-center tw-border-0 tw-bg-transparent tw-text-iron-600 tw-transition hover:tw-text-iron-300 disabled:tw-cursor-not-allowed disabled:tw-opacity-40"
        {...attributes}
        {...listeners}
      >
        <ReorderHandleIcon className="tw-block tw-size-4 tw-flex-shrink-0" />
      </button>
      <MyStreamActionTooltip id={reorderTooltipId} />
      <DesktopTabButton
        option={option}
        activeKey={activeKey}
        inactiveTone={inactiveTone}
        onSelect={onSelect}
        tabProps={tabProps}
      />
      {option.leadingIconTooltipId !== undefined && (
        <MyStreamActionTooltip id={option.leadingIconTooltipId} />
      )}
      {option.action !== undefined && option.action !== null && (
        <div className="tw-border-x-0 tw-border-b-2 tw-border-t-0 tw-border-solid tw-border-transparent">
          {option.action}
        </div>
      )}
    </div>
  );
}
