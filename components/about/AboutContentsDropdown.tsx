"use client";

import { getDropdownTriggerClasses } from "@/components/utils/select/dropdown/dropdownTriggerStyles";
import useCapacitor from "@/hooks/useCapacitor";
import { useNftPurchasingVisibility } from "@/hooks/useNftPurchasingVisibility";
import { useAppWallets } from "@/components/app-wallets/AppWalletsContext";
import { useLayout } from "@/components/brain/my-stream/layout/LayoutContext";
import { CompactMenu, type CompactMenuItem } from "@/components/compact-menu";
import { DEFAULT_ITEM_CLASSES } from "@/components/compact-menu/constants";
import { useOptionalHeaderContext } from "@/contexts/HeaderContext";
import { useHasHydrated } from "@/hooks/useHasHydrated";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import type { AboutSection } from "@/types/enums";
import { CheckIcon, ChevronDownIcon } from "@heroicons/react/24/outline";
import clsx from "clsx";
import type { CSSProperties, ReactNode } from "react";
import {
  ABOUT_CONTENT_SURFACE_CLASS_NAME,
  ABOUT_SECTION_DIVIDER_CLASS_NAME,
} from "./AboutLayout";
import {
  getAboutNavItemHref,
  getAboutNavItemId,
  getAboutSectionLabel,
  getVisibleAboutNavGroups,
  isAboutSectionNavItem,
} from "./about.routes";

type AboutContentsDropdownProps = {
  readonly currentSection?: AboutSection | undefined;
  readonly currentHref?: string | undefined;
  readonly className?: string | undefined;
  readonly desktopFlush?: boolean | undefined;
  readonly flushBottom?: boolean | undefined;
  readonly locale?: SupportedLocale | undefined;
  readonly leadingAction?: ReactNode;
  readonly withDivider?: boolean | undefined;
};

type AboutContentsDropdownStyle = CSSProperties & {
  "--about-contents-sticky-top": string;
};

export function AboutContentsDropdown({
  currentSection,
  currentHref,
  className,
  desktopFlush = true,
  flushBottom = false,
  locale: localeOverride,
  leadingAction,
  withDivider = true,
}: AboutContentsDropdownProps) {
  const browserLocale = useBrowserLocale();
  const locale = localeOverride ?? browserLocale;
  const capacitor = useCapacitor();
  const hasHydrated = useHasHydrated();
  const hasLeadingAction = Boolean(leadingAction);
  const headerContext = useOptionalHeaderContext();
  const { appWalletsSupported } = useAppWallets();
  const { spaces } = useLayout();
  const stickyTop = headerContext?.refState ? spaces.headerSpace : 0;
  const stickyStyle: AboutContentsDropdownStyle = {
    "--about-contents-sticky-top": `${stickyTop}px`,
  };
  const { hideNftPurchasing: hideSubscriptions } = useNftPurchasingVisibility();
  const groups = getVisibleAboutNavGroups({
    hideSubscriptions,
    appWalletsSupported,
    inNativeApp: capacitor.isCapacitor,
  });
  const normalizedCurrentHref = normalizeAboutHref(currentHref);
  const currentItem = groups
    .flatMap((group) => group.items)
    .find((item) => {
      if (isAboutSectionNavItem(item)) {
        return currentSection === item.section;
      }

      return (
        normalizedCurrentHref === normalizeAboutHref(getAboutNavItemHref(item))
      );
    });
  const currentLabel =
    currentItem === undefined
      ? getAboutSectionLabel(currentSection, locale)
      : t(locale, currentItem.labelKey);
  const activeItemId =
    currentItem === undefined ? currentSection : getAboutNavItemId(currentItem);
  const items: CompactMenuItem[] = groups.flatMap((group) => [
    {
      id: `group-${group.id}`,
      kind: "section" as const,
      label: t(locale, group.labelKey),
    },
    ...group.items.map((item): CompactMenuItem => {
      const label = t(locale, item.labelKey);
      const itemHref = getAboutNavItemHref(item);
      const isCurrent = isAboutSectionNavItem(item)
        ? currentSection === item.section
        : normalizedCurrentHref === normalizeAboutHref(itemHref);

      return {
        id: getAboutNavItemId(item),
        label,
        href: itemHref,
        icon: isCurrent ? (
          <CheckIcon
            className="tw-size-4 tw-flex-shrink-0"
            aria-hidden="true"
          />
        ) : (
          <span className="tw-size-4 tw-flex-shrink-0" aria-hidden="true" />
        ),
        active: isCurrent,
        ariaLabel: isCurrent
          ? t(locale, "about.contents.currentItemAriaLabel", {
              page: label,
            })
          : t(locale, "about.contents.itemAriaLabel", {
              page: label,
            }),
      };
    }),
  ]);

  return (
    <div
      style={stickyStyle}
      className={clsx(
        `tw-sticky tw-top-[var(--about-contents-sticky-top)] tw-z-30 tw-flex tw-flex-col tw-gap-2 ${ABOUT_CONTENT_SURFACE_CLASS_NAME}`,
        desktopFlush && !capacitor.isCapacitor && "lg:tw-top-0",
        !flushBottom && "tw-mb-4",
        !withDivider && "tw-py-2",
        hasLeadingAction
          ? "sm:tw-flex-row sm:tw-items-center sm:tw-justify-between"
          : "tw-items-end sm:tw-flex-row sm:tw-justify-end",
        withDivider &&
          `tw-h-16 tw-justify-center tw-border-0 tw-border-b tw-border-solid ${ABOUT_SECTION_DIVIDER_CLASS_NAME} tw-py-0 sm:tw-items-center`,
        className
      )}
    >
      <div
        className={clsx(
          "tw-order-1 tw-flex tw-justify-end",
          hasLeadingAction && "sm:tw-order-2"
        )}
        lang={locale}
        data-testid="about-contents-menu-trigger"
      >
        <CompactMenu
          disabled={!hasHydrated}
          aria-label={t(locale, "about.contents.triggerAriaLabel", {
            page: currentLabel,
          })}
          unstyledTrigger
          unstyledItems
          triggerClassName={`${getDropdownTriggerClasses({ variant: "form", metrics: { minHeight: 40, x: 12, y: 8 } })} tw-inline-flex tw-max-w-full tw-items-center tw-gap-2 tw-text-left`}
          trigger={<AboutContentsDropdownTrigger currentLabel={currentLabel} />}
          items={items}
          activeItemId={activeItemId}
          anchor={{ to: "bottom end", gap: 8, padding: 16 }}
          menuWidthClassName="tw-w-72 tw-max-w-[calc(100vw-2rem)] sm:tw-w-80"
          header={<AboutContentsDropdownHeader locale={locale} />}
          headerClassName="tw-mb-1 tw-flex tw-min-h-14 tw-items-center tw-px-3 tw-py-2"
          itemsWrapperClassName="tw-pr-2"
          menuClassName="tw-[scrollbar-gutter:stable] tw-max-h-80 tw-overflow-y-auto tw-overflow-x-hidden tw-border tw-border-solid tw-border-white/10 tw-bg-iron-950 tw-p-2 tw-pr-3 tw-shadow-2xl tw-scrollbar-thin tw-scrollbar-track-transparent tw-scrollbar-thumb-iron-700/70 desktop-hover:hover:tw-scrollbar-thumb-iron-500 sm:tw-max-h-96"
          itemClassName={`${DEFAULT_ITEM_CLASSES} !tw-no-underline hover:!tw-no-underline focus:!tw-no-underline tw-px-3 tw-py-2.5`}
          activeItemClassName="tw-bg-transparent tw-text-primary-300"
          inactiveItemClassName="tw-text-iron-200 hover:tw-bg-iron-900 hover:tw-text-iron-50"
          focusItemClassName="tw-bg-iron-900 tw-text-iron-50"
        />
      </div>
      {hasLeadingAction && (
        <div
          className="tw-order-2 tw-flex tw-justify-start sm:tw-order-1"
          data-testid="about-contents-leading-action"
        >
          {leadingAction}
        </div>
      )}
    </div>
  );
}

function normalizeAboutHref(href: string | undefined): string | undefined {
  if (href === undefined) {
    return undefined;
  }

  let path = href.slice(0, getPathEndIndex(href));
  while (path.length > 1 && path.endsWith("/")) {
    path = path.slice(0, -1);
  }

  return path === "" ? "/" : path;
}

function getPathEndIndex(href: string): number {
  const queryIndex = href.indexOf("?");
  const hashIndex = href.indexOf("#");

  if (queryIndex === -1) {
    return hashIndex === -1 ? href.length : hashIndex;
  }

  if (hashIndex === -1) {
    return queryIndex;
  }

  return Math.min(queryIndex, hashIndex);
}

function AboutContentsDropdownHeader({
  locale,
}: {
  readonly locale: SupportedLocale;
}) {
  return (
    <div className="tw-text-lg tw-font-semibold tw-leading-6 tw-text-iron-50">
      {t(locale, "about.contents.menuHeading")}
    </div>
  );
}

function AboutContentsDropdownTrigger({
  currentLabel,
}: {
  readonly currentLabel: string;
}) {
  return (
    <>
      <span className="tw-min-w-0 tw-truncate tw-text-sm tw-font-medium tw-leading-5 tw-text-iron-300">
        {currentLabel}
      </span>
      <ChevronDownIcon
        className="tw-size-4 tw-flex-shrink-0 tw-text-iron-400"
        aria-hidden="true"
      />
    </>
  );
}
