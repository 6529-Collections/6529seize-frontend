"use client";

import type React from "react";
import type { useHorizontalTabs } from "@/components/common/useHorizontalTabs";
import { TabCountBadge } from "@/components/common/TabCountBadge";
import UnderlineTab from "@/components/common/UnderlineTab";
import type { UnderlineTabInactiveTone } from "@/components/common/underlineTabStyles";
import MyStreamActionTooltip from "./MyStreamActionTooltip";

export interface TabOption {
  readonly key: string;
  readonly label: string;
  readonly panelId: string;
  readonly badgeCount?: number | null | undefined;
  readonly badge?: React.ReactNode;
  readonly leadingIcon?: React.ReactNode | undefined;
  readonly leadingIconTooltipId?: string | undefined;
  readonly hasIndicator?: boolean | undefined;
  readonly action?: React.ReactNode | undefined;
  readonly onIntent?: (() => void) | undefined;
}

export interface DesktopTabButtonProps {
  readonly option: TabOption;
  readonly activeKey: string;
  readonly inactiveTone?: UnderlineTabInactiveTone | undefined;
  readonly tabProps: ReturnType<typeof useHorizontalTabs>;
  readonly onSelect: (key: string) => void;
}

export function DesktopTabButton({
  option,
  activeKey,
  inactiveTone = "emphasized",
  onSelect,
  tabProps,
}: DesktopTabButtonProps) {
  return (
    <UnderlineTab
      active={activeKey === option.key}
      size="sm"
      transition
      inactiveTone={inactiveTone}
      onClick={() => onSelect(option.key)}
      onPointerEnter={option.onIntent}
      {...tabProps(option.key, option.onIntent)}
      role="tab"
      data-wave-tab-value={option.key.toLowerCase()}
      aria-selected={activeKey === option.key}
      aria-controls={option.panelId}
      className="tw-py-3"
    >
      <span className="tw-inline-flex tw-h-5 tw-items-center tw-gap-1 tw-align-middle tw-leading-5">
        <span className="tw-leading-5">{option.label}</span>
        {option.badge ?? (
          <TabCountBadge count={option.badgeCount} variant="wave" />
        )}
        {option.leadingIcon}
      </span>
      {option.hasIndicator && (
        <div className="tw-absolute -tw-right-1 tw-top-1 tw-h-2 tw-w-2 tw-rounded-full tw-bg-red"></div>
      )}
    </UnderlineTab>
  );
}

export function DesktopTabOption({
  option,
  activeKey,
  inactiveTone,
  onSelect,
  tabProps,
}: DesktopTabButtonProps) {
  return (
    <div className="tw-flex tw-items-center">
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
