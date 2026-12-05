import clsx from "clsx";
import { t } from "@/i18n/messages";
import type { SupportedLocale } from "@/i18n/locales";
import { useCallback, useId, useState, type ReactNode } from "react";

interface MobileExpandableDescriptionProps {
  readonly children: ReactNode;
  readonly locale: SupportedLocale;
  readonly className?: string | undefined;
  readonly contentClassName: string;
}

export default function MobileExpandableDescription({
  children,
  locale,
  className,
  contentClassName,
}: MobileExpandableDescriptionProps) {
  const [expanded, setExpanded] = useState(false);
  const [hasOverflow, setHasOverflow] = useState(false);
  const id = useId();

  const observeContent = useCallback((element: HTMLDivElement | null) => {
    if (!element || typeof ResizeObserver === "undefined") return;
    const measure = () => {
      // scrollHeight also includes lines concealed by the clamp.
      const lineHeight = Number.parseFloat(
        getComputedStyle(element).lineHeight
      );
      setHasOverflow(element.scrollHeight > lineHeight * 5 + 1);
    };

    const resize = new ResizeObserver(measure);
    resize.observe(element);
    // A text update can change overflow without resizing the clamped box.
    const mutation = new MutationObserver(measure);
    mutation.observe(element, {
      childList: true,
      characterData: true,
      subtree: true,
    });
    return () => {
      resize.disconnect();
      mutation.disconnect();
    };
  }, []);

  return (
    <div className={className}>
      <div
        ref={observeContent}
        id={id}
        onFocusCapture={() => setExpanded(true)}
        className={clsx(
          contentClassName,
          !expanded && "tw-line-clamp-5 sm:tw-line-clamp-none"
        )}
      >
        {children}
      </div>
      {hasOverflow && (
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={id}
          onClick={() => setExpanded((previous) => !previous)}
          className="tw-min-h-11 tw-border-0 tw-bg-transparent tw-px-0 tw-text-sm tw-font-semibold tw-text-iron-100 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-400 sm:tw-hidden"
        >
          {t(
            locale,
            expanded
              ? "theMemes.detail.mobile.showLess"
              : "theMemes.detail.mobile.readMore"
          )}
        </button>
      )}
    </div>
  );
}
