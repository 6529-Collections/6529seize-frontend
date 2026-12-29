"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type Ref,
} from "react";
import { ChevronDownIcon } from "@heroicons/react/24/outline";
import { useHorizontalTabs } from "@/components/common/useHorizontalTabs";
import { TabCountBadge } from "@/components/common/TabCountBadge";
import TabButton from "@/components/common/TabButton";
import {
  getUnderlineTabClasses,
  UNDERLINE_TAB_INDICATOR_CLASSES,
  type UnderlineTabInactiveTone,
} from "@/components/common/underlineTabStyles";
import MobileWrapperDialog from "@/components/mobile-wrapper-dialog/MobileWrapperDialog";
import { useSeizeSettingsOptional } from "@/contexts/SeizeSettingsContext";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/wave-thread";
import { t } from "@/i18n/messages";
import MobileTabsScrollControls from "../MobileTabsScrollControls";

const TAB_LAYOUT =
  "tw-flex tw-min-h-11 tw-min-w-11 tw-flex-none tw-items-center tw-justify-center tw-gap-1 tw-px-2 tw-text-center tw-text-sm tw-leading-4";
const TAB_LABEL =
  "tw-inline-flex tw-items-center tw-self-stretch tw-whitespace-nowrap";

export interface PhoneWaveTab {
  readonly key: string;
  readonly curationId?: string | undefined;
  readonly label: string;
  readonly badgeCount?: number | null | undefined;
  readonly badge?: ReactNode;
  readonly leadingIcon?: ReactNode;
  readonly action?: ReactNode;
  readonly panelId?: string | undefined;
  readonly onIntent?: (() => void) | undefined;
  readonly onSelect: () => void;
}

interface PhoneWaveTabsProps {
  readonly tabs: readonly PhoneWaveTab[];
  readonly primaryKeys: readonly string[];
  readonly activeKey: string;
  readonly pendingKey?: string | undefined;
  readonly inactiveTone?: UnderlineTabInactiveTone | undefined;
  readonly trailingAction?: ReactNode;
  readonly settingsRef?: Ref<HTMLButtonElement> | undefined;
  readonly settingsKey?: string | undefined;
}

function useRetryFocus() {
  const pending = useRef(false);
  return useMemo(
    () => ({
      remember(button: HTMLButtonElement) {
        pending.current = document.activeElement === button;
      },
      take() {
        const shouldRestore = pending.current;
        pending.current = false;
        return shouldRestore;
      },
    }),
    []
  );
}

interface WaveSectionsOpen {
  readonly isOpen: boolean;
  readonly setIsOpen: (open: boolean) => void;
  readonly restoreRetryFocus: ReturnType<typeof useRetryFocus>;
}

const WaveSectionsOpenContext = createContext<WaveSectionsOpen | null>(null);

/**
 * Whether the "Wave sections" sheet is open, held above a row that can be
 * swapped for another while it is open: a wave's tabs change from the
 * default row to the competition row once the competition loads, and the
 * new row keeps the sheet open. Rows under no provider keep their own.
 */
export function WaveSectionsOpenProvider({
  children,
}: {
  readonly children: ReactNode;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const restoreRetryFocus = useRetryFocus();
  const value = useMemo(
    () => ({ isOpen, setIsOpen, restoreRetryFocus }),
    [isOpen, restoreRetryFocus]
  );
  return (
    <WaveSectionsOpenContext.Provider value={value}>
      {children}
    </WaveSectionsOpenContext.Provider>
  );
}

/** Resets shared sheet state when the caller stops rendering PhoneWaveTabs. */
export function useResetWaveSectionsOpen(reset: boolean) {
  const shared = useContext(WaveSectionsOpenContext);
  const isOpen = shared?.isOpen ?? false;
  const setIsOpen = shared?.setIsOpen;
  useEffect(() => {
    if (reset && isOpen) {
      setIsOpen?.(false);
    }
  }, [reset, isOpen, setIsOpen]);
}

function TabBadge({ tab }: { readonly tab: PhoneWaveTab }) {
  return tab.badge ?? <TabCountBadge count={tab.badgeCount} variant="wave" />;
}

function positionIndicator(
  indicator: HTMLSpanElement,
  row: HTMLDivElement,
  label: HTMLElement | null | undefined
) {
  const bounds = label?.getBoundingClientRect();
  if (!bounds || bounds.width <= 0) {
    indicator.style.opacity = "0";
    indicator.style.removeProperty("transform");
    return;
  }
  const { left, width } = bounds;
  const offset = left - row.getBoundingClientRect().left + row.scrollLeft;
  const transform = `translateX(${offset}px) scaleX(${width})`;
  if (indicator.style.transform !== transform) {
    // The line starts under the selected label on the first paint.
    indicator.style.transitionProperty = indicator.style.transform
      ? ""
      : "none";
    indicator.style.transform = transform;
  }
  indicator.style.opacity = "1";
}

/** Small waves show every section; larger waves keep everyday destinations first. */
export default function PhoneWaveTabs({
  tabs,
  primaryKeys,
  activeKey,
  pendingKey,
  inactiveTone = "emphasized",
  trailingAction,
  settingsRef,
  settingsKey,
}: PhoneWaveTabsProps) {
  const shared = useContext(WaveSectionsOpenContext);
  const [ownOpen, setOwnOpen] = useState(false);
  const [reserveControls, setReserveControls] = useState(false);
  const setIsOpen = shared?.setIsOpen ?? setOwnOpen;
  const rowRef = useRef<HTMLDivElement>(null);
  const indicatorRef = useRef<HTMLSpanElement>(null);
  const dialogId = useId();
  const locale = useBrowserLocale();
  const more = t(locale, "wave.navigation.more");
  const sections = t(locale, "wave.navigation.waveSections");
  const retry = useSeizeSettingsOptional()?.initialLoadRetry;
  // A successful settings read can swap the entire row for Main Stage.
  // Ref cleanup sees the focused button immediately before its removal.
  const ownRetryFocus = useRetryFocus();
  const restoreRetryFocus = shared?.restoreRetryFocus ?? ownRetryFocus;
  const retryRef = useCallback(
    (button: HTMLButtonElement | null) => {
      if (!button) return;
      return () => {
        restoreRetryFocus.remember(button);
      };
    },
    [restoreRetryFocus]
  );
  useLayoutEffect(() => {
    if (!restoreRetryFocus.take()) return;
    const row = rowRef.current;
    if (retry || !row || document.activeElement !== document.body) return;
    const target =
      row.querySelector<HTMLButtonElement>(
        '[aria-selected="true"], [aria-current="true"]'
      ) ??
      row.querySelector<HTMLButtonElement>("[data-wave-phone-more]") ??
      row.querySelector<HTMLButtonElement>("[data-wave-tab-value]");
    target?.focus();
  }, [restoreRetryFocus, retry]);

  const everyday = primaryKeys.flatMap((key) => {
    const tab = tabs.find((option) => option.key === key);
    return tab ? [tab] : [];
  });
  everyday.push(
    ...tabs.filter(
      (tab) =>
        (tab.curationId !== undefined || tab.key.startsWith("curation:")) &&
        !primaryKeys.includes(tab.key)
    )
  );
  const everydayKeys = new Set(everyday.map((tab) => tab.key));
  const reference = tabs.filter((tab) => !everydayKeys.has(tab.key));
  const showAll = tabs.length <= 5;
  const primary = showAll ? [...everyday, ...reference] : everyday.slice(0, 4);
  const secondary = showAll ? [] : [...everyday.slice(4), ...reference];
  // No sections to show: the sheet closes, so it doesn't come back open when
  // sections return. A row's own state closes as it renders; the shared one
  // belongs to the provider, so it closes once this render is in.
  if (!shared && ownOpen && secondary.length === 0) setOwnOpen(false);
  const sharedOpen = shared?.isOpen ?? false;
  const closeShared = shared?.setIsOpen;
  useEffect(() => {
    if (sharedOpen && secondary.length === 0) closeShared?.(false);
  }, [sharedOpen, secondary.length, closeShared]);
  const isOpen = (shared ? sharedOpen : ownOpen) && secondary.length > 0;
  const activeSecondary = secondary.find((tab) => tab.key === activeKey);
  const tabProps = useHorizontalTabs(
    activeSecondary ? [...primary, activeSecondary] : primary,
    activeKey
  );
  const overflowTabId = activeSecondary?.panelId
    ? `${dialogId}-tab`
    : undefined;
  const overflowControls =
    [activeSecondary?.panelId, isOpen ? dialogId : undefined]
      .filter(Boolean)
      .join(" ") || undefined;
  const rowLayout = JSON.stringify(
    primary.map((tab) => [
      tab.key,
      tab.label,
      tab.badgeCount,
      Boolean(tab.action),
      Boolean(tab.leadingIcon),
    ])
  );
  const hasTabPanels = tabs.some((tab) => tab.panelId);
  useEffect(() => {
    const row = rowRef.current;
    const indicator = indicatorRef.current;
    if (!row || !indicator) return;
    const active = row.querySelector<HTMLElement>(
      '[aria-selected="true"], [aria-current="true"]'
    );
    const label = active?.querySelector<HTMLElement>("[data-wave-tab-label]");
    const revealTab = () => {
      // Keyboard focus can move ahead of selection. Keep it in view on reflow.
      const target = row.querySelector<HTMLElement>(":focus-visible") ?? active;
      target?.scrollIntoView({ block: "nearest", inline: "nearest" });
      positionIndicator(indicator, row, label);
    };
    revealTab();
    const observer = new ResizeObserver(() => {
      // Measure the whole strip so the buttons never cause their own overflow.
      if (row.parentElement) {
        setReserveControls(
          hasTabPanels && row.scrollWidth > row.parentElement.clientWidth + 2
        );
      }
      revealTab();
    });
    observer.observe(row);
    if (label) observer.observe(label);
    row
      .querySelectorAll<HTMLElement>(
        "[data-wave-tab-value], [data-wave-phone-more]"
      )
      .forEach((tab) => observer.observe(tab));
    return () => observer.disconnect();
  }, [activeKey, activeSecondary?.label, hasTabPanels, rowLayout]);

  return (
    <div className="tw-flex tw-w-full tw-min-w-0 tw-items-center tw-gap-1">
      <span id={`${dialogId}-description`} hidden>
        {sections}
      </span>
      <div className="tw-relative tw-flex tw-min-w-0 tw-flex-1">
        <div
          ref={rowRef}
          className={`tw-relative tw-flex tw-min-w-0 tw-flex-1 tw-scroll-px-px tw-items-stretch tw-gap-1 tw-overflow-x-auto tw-overflow-y-hidden tw-overscroll-x-contain tw-pr-px tw-scrollbar-none ${reserveControls ? "tw-mx-11" : ""}`}
          data-wave-phone-tabs=""
        >
          <div
            className="tw-flex tw-flex-none tw-items-stretch tw-gap-1"
            role={hasTabPanels ? "tablist" : undefined}
            aria-label={hasTabPanels ? sections : undefined}
            aria-owns={overflowTabId}
          >
            {primary.map((tab) => {
              const selected = tab.key === activeKey;
              const hasAction =
                tab.action !== null &&
                tab.action !== undefined &&
                tab.action !== false;
              const button = (
                <TabButton
                  key={tab.key}
                  ref={tab.key === settingsKey ? settingsRef : undefined}
                  type="button"
                  role={tab.panelId ? "tab" : undefined}
                  aria-selected={tab.panelId ? selected : undefined}
                  aria-controls={tab.panelId}
                  aria-busy={pendingKey === tab.key || undefined}
                  aria-current={!tab.panelId && selected ? "true" : undefined}
                  data-wave-tab-value={tab.key.toLowerCase()}
                  data-curation-id={tab.curationId}
                  className={`${TAB_LAYOUT} ${getUnderlineTabClasses({ active: selected, externalIndicator: true, inactiveTone })}`}
                  onClick={tab.onSelect}
                  onPointerEnter={tab.onIntent}
                  {...(tab.panelId
                    ? tabProps(tab.key, tab.onIntent)
                    : { onFocus: tab.onIntent })}
                >
                  {tab.leadingIcon}
                  <span className={TAB_LABEL} data-wave-tab-label="">
                    {tab.label}
                  </span>
                  <TabBadge tab={tab} />
                </TabButton>
              );
              return hasAction ? (
                <div
                  key={tab.key}
                  className="tw-flex tw-flex-none tw-items-center"
                >
                  {button}
                  {tab.action}
                </div>
              ) : (
                button
              );
            })}
          </div>
          {secondary.length > 0 && (
            <button
              id={overflowTabId}
              ref={settingsRef}
              type="button"
              role={overflowTabId ? "tab" : undefined}
              {...(overflowTabId && activeSecondary
                ? tabProps(activeSecondary.key)
                : {})}
              aria-selected={overflowTabId ? true : undefined}
              aria-haspopup="dialog"
              aria-describedby={`${dialogId}-description`}
              aria-expanded={overflowTabId ? undefined : isOpen}
              aria-current={activeSecondary ? "true" : undefined}
              aria-controls={overflowControls}
              data-wave-phone-more=""
              className={`${TAB_LAYOUT} ${getUnderlineTabClasses({ active: Boolean(activeSecondary), externalIndicator: true, inactiveTone })}`}
              onClick={() => setIsOpen(true)}
            >
              <span className={TAB_LABEL} data-wave-tab-label="">
                {activeSecondary?.label ?? more}
              </span>
              {activeSecondary && <TabBadge tab={activeSecondary} />}
              <ChevronDownIcon
                aria-hidden="true"
                className="tw-size-3 tw-shrink-0"
              />
            </button>
          )}
          <span
            ref={indicatorRef}
            aria-hidden="true"
            className={UNDERLINE_TAB_INDICATOR_CLASSES}
            data-testid="wave-tab-indicator"
            style={{ opacity: 0 }}
          />
        </div>
        {hasTabPanels && <MobileTabsScrollControls scrollerRef={rowRef} />}
      </div>
      {retry && (
        <button
          ref={retryRef}
          type="button"
          aria-busy={retry.pending}
          aria-disabled={retry.pending}
          className="tw-min-h-11 tw-min-w-11 tw-max-w-[40%] tw-break-words tw-rounded-md tw-px-2 tw-text-sm tw-font-medium tw-text-iron-100 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-400"
          onClick={retry.onRetry}
        >
          <bdi dir="auto" className="tw-block tw-text-xs tw-text-iron-300">
            {sections}
          </bdi>{" "}
          <bdi dir="auto" className="tw-block">
            {retry.pending
              ? t(locale, "common.loading")
              : t(locale, "common.retry")}
          </bdi>
        </button>
      )}
      {trailingAction}
      {secondary.length > 0 && (
        <MobileWrapperDialog
          id={dialogId}
          title={sections}
          isOpen={isOpen}
          onClose={() => setIsOpen(false)}
          showHeaderCloseButton
        >
          <div className="tw-flex tw-flex-col tw-gap-0.5 tw-px-4">
            {secondary.map((tab) => {
              const selected = tab.key === activeKey;
              return (
                <div key={tab.key} className="tw-flex tw-items-center tw-gap-1">
                  <TabButton
                    type="button"
                    aria-current={selected ? "true" : undefined}
                    aria-busy={pendingKey === tab.key || undefined}
                    data-wave-tab-value={tab.key.toLowerCase()}
                    data-curation-id={tab.curationId}
                    className={`tw-flex tw-min-h-12 tw-min-w-0 tw-flex-1 tw-items-center tw-gap-2 tw-rounded-lg tw-border-0 tw-px-3 tw-py-2 tw-text-left tw-text-base focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-400 ${selected ? "tw-bg-primary-500/10 tw-text-primary-300" : "tw-bg-transparent tw-text-iron-200 active:tw-bg-iron-800"}`}
                    onClick={() => {
                      setIsOpen(false);
                      tab.onSelect();
                    }}
                  >
                    {tab.leadingIcon}
                    <span className="tw-min-w-0 tw-flex-1 tw-break-words">
                      {tab.label}
                    </span>
                    <TabBadge tab={tab} />
                  </TabButton>
                  {tab.action}
                </div>
              );
            })}
          </div>
        </MobileWrapperDialog>
      )}
    </div>
  );
}
