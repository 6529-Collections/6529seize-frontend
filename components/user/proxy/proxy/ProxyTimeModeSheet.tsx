"use client";

import {
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEventHandler,
  type ReactNode,
} from "react";
import MobileWrapperDialog from "@/components/mobile-wrapper-dialog/MobileWrapperDialog";
import CommonDropdownItem from "@/components/utils/select/dropdown/CommonDropdownItem";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/profile-proxy";
import {
  getTimeModeItems,
  type TimeMode,
} from "@/components/utils/time/common-time-select.helpers";

function handleTimeModeKeyDown(event: KeyboardEvent<HTMLUListElement>) {
  const items = Array.from(
    event.currentTarget.querySelectorAll<HTMLButtonElement>(
      'button[role="menuitem"]'
    )
  );
  const currentIndex = items.findIndex((item) => item === event.target);
  if (currentIndex === -1) return;

  let nextIndex: number;
  switch (event.key) {
    case "ArrowDown":
      nextIndex = (currentIndex + 1) % items.length;
      break;
    case "ArrowUp":
      nextIndex = (currentIndex + items.length - 1) % items.length;
      break;
    case "Home":
      nextIndex = 0;
      break;
    case "End":
      nextIndex = items.length - 1;
      break;
    default:
      return;
  }

  event.preventDefault();
  items[nextIndex]?.focus();
}

export function useProxyTimeModeSheet(isOpen: boolean) {
  const [timeModeHeight, setTimeModeHeight] = useState<number | null>(null);
  const formRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLUListElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const isTimeModeView = timeModeHeight !== null;

  useLayoutEffect(() => {
    if (!isOpen) return;
    if (isTimeModeView) {
      menuRef.current
        ?.querySelector<HTMLButtonElement>('[aria-current="true"]')
        ?.focus();
    } else {
      triggerRef.current?.focus({ preventScroll: true });
      triggerRef.current = null;
    }
  }, [isOpen, isTimeModeView]);

  const showForm = () => setTimeModeHeight(null);
  const openTimeMode: MouseEventHandler<HTMLButtonElement> = (event) => {
    triggerRef.current = event.currentTarget;
    setTimeModeHeight(formRef.current?.offsetHeight ?? 0);
  };
  const reset = () => {
    triggerRef.current = null;
    showForm();
  };

  return { timeModeHeight, formRef, menuRef, openTimeMode, showForm, reset };
}

export default function ProxyTimeModeSheet({
  title,
  isOpen,
  busy,
  onClose,
  onAfterLeave,
  timeMode,
  onTimeModeChange,
  view,
  children,
}: {
  readonly title: string;
  readonly isOpen: boolean;
  readonly busy: boolean;
  readonly onClose: () => void;
  readonly onAfterLeave?: (() => void) | undefined;
  readonly timeMode: TimeMode;
  readonly onTimeModeChange: (mode: TimeMode) => void;
  readonly view: ReturnType<typeof useProxyTimeModeSheet>;
  readonly children: ReactNode;
}) {
  const { timeModeHeight, formRef, menuRef, showForm, reset } = view;
  const isTimeModeView = timeModeHeight !== null;
  const locale = useBrowserLocale();
  const timeModeItems = useMemo(() => getTimeModeItems(locale), [locale]);
  const timeModeTitle = t(locale, "user.proxy.timeMode");

  return (
    <MobileWrapperDialog
      isOpen={isOpen}
      title={isTimeModeView ? timeModeTitle : title}
      onClose={onClose}
      onBack={isTimeModeView ? showForm : undefined}
      onAfterLeave={() => {
        reset();
        onAfterLeave?.();
      }}
      showCloseButton={false}
      showHeaderDivider={false}
      headerClassName="tw-flex tw-min-h-10 tw-flex-col tw-justify-center"
      busy={busy}
    >
      <div
        className="tw-flow-root tw-min-h-[var(--proxy-sheet-h,0px)]"
        style={
          isTimeModeView
            ? ({ "--proxy-sheet-h": `${timeModeHeight}px` } as CSSProperties)
            : undefined
        }
      >
        <div ref={formRef} hidden={isTimeModeView}>
          {children}
        </div>
        {isTimeModeView && (
          <ul
            ref={menuRef}
            role="menu"
            aria-label={timeModeTitle}
            onKeyDown={handleTimeModeKeyDown}
            className="tw-mx-0 tw-mb-0 tw-mt-3.5 tw-flex tw-list-none tw-flex-col tw-gap-0.5 tw-px-3 tw-pb-5"
          >
            {timeModeItems.map((item, index) => (
              <CommonDropdownItem
                key={item.key}
                item={item}
                itemIdx={index}
                totalItems={timeModeItems.length}
                activeItem={timeMode}
                ariaCurrent={item.value === timeMode || undefined}
                isMobile
                setSelected={(mode) => {
                  onTimeModeChange(mode);
                  showForm();
                }}
              />
            ))}
          </ul>
        )}
      </div>
    </MobileWrapperDialog>
  );
}
