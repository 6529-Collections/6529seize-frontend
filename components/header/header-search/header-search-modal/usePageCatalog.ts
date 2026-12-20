"use client";

import { useMemo } from "react";
import PlusIcon from "@heroicons/react/24/outline/PlusIcon";
import ComputerDesktopIcon from "@heroicons/react/24/outline/ComputerDesktopIcon";

import BellIcon from "@/components/common/icons/BellIcon";
import ChatBubbleIcon from "@/components/common/icons/ChatBubbleIcon";
import HomeIcon from "@/components/common/icons/HomeIcon";
import { useAppWallets } from "@/components/app-wallets/AppWalletsContext";
import DropForgeCraftIcon from "@/components/common/icons/DropForgeCraftIcon";
import DropForgeIcon from "@/components/common/icons/DropForgeIcon";
import DropForgeLaunchIcon from "@/components/common/icons/DropForgeLaunchIcon";
import {
  DROP_FORGE_PATH,
  DROP_FORGE_SECTIONS,
  DROP_FORGE_TITLE,
} from "@/components/drop-forge/drop-forge.constants";
import { AI_NAVIGATION } from "@/components/navigation/aiNavigation";
import { useDropForgePermissions } from "@/hooks/useDropForgePermissions";
import { useMembershipNavigation } from "@/hooks/useMembershipNavigation";
import { useNftPurchasingVisibility } from "@/hooks/useNftPurchasingVisibility";
import {
  mapSidebarSectionsToPages,
  type SidebarPageEntry,
  useSidebarSections,
} from "@/hooks/useSidebarSections";
import { DEFAULT_LOCALE, type MessageLocale } from "@/i18n/locales";
import { getMessageLocale, t, type MessageKey } from "@/i18n/messages";
import type { PageSearchResult } from "../HeaderSearchModalItem";
import {
  getCompositePageSearchValues,
  PAGE_SEARCH_ALIASES_BY_HREF,
} from "./pageSearch";

function getBreadcrumbs(entry: SidebarPageEntry) {
  return [entry.section, entry.subsection].filter((value): value is string =>
    Boolean(value)
  );
}

function getPageSearchTerms(locale: MessageLocale, source: SidebarPageEntry) {
  const aliases = PAGE_SEARCH_ALIASES_BY_HREF[source.href] ?? [];
  if (locale === DEFAULT_LOCALE) return aliases;
  const english = getBreadcrumbs(source);
  return [
    ...new Set([
      ...aliases,
      source.name,
      ...english,
      ...getCompositePageSearchValues(source.name, english, aliases),
    ]),
  ];
}

// Use href for identity. Keep the same English titles, breadcrumbs and
// compound queries searchable without adding a second result per page.
function localizePageIndex(
  locale: MessageLocale,
  pages: SidebarPageEntry[],
  sourcePages: SidebarPageEntry[]
): PageSearchResult[] {
  const sourceByHref = new Map<string, SidebarPageEntry>();
  for (const source of sourcePages) {
    if (!sourceByHref.has(source.href)) sourceByHref.set(source.href, source);
  }
  const results: PageSearchResult[] = [];
  for (const entry of pages) {
    const source = sourceByHref.get(entry.href);
    if (!source) continue;
    sourceByHref.delete(entry.href);
    const breadcrumbs = getBreadcrumbs(entry);
    results.push({
      type: "PAGE",
      title: entry.name,
      href: entry.href,
      searchTerms: getPageSearchTerms(locale, source),
      breadcrumbs,
      titleLocale: entry.titleLocale ?? locale,
      breadcrumbLocale: entry.sectionLocale ?? locale,
      ...(entry.subsection
        ? { subsectionLocale: entry.subsectionLocale ?? locale }
        : {}),
      ...(entry.icon ? { icon: entry.icon } : {}),
    });
  }
  return results;
}

function pageLabels(
  locale: MessageLocale,
  title: MessageKey,
  section: MessageKey
) {
  return {
    name: t(locale, title),
    titleLocale: getMessageLocale(locale, title),
    section: t(locale, section),
    sectionLocale: getMessageLocale(locale, section),
  };
}

function forgePages(
  locale: MessageLocale,
  canAccessCraft: boolean,
  canAccessLaunch: boolean
): SidebarPageEntry[] {
  const common = {
    titleLocale: DEFAULT_LOCALE,
    section: t(locale, "navigation.primary.about"),
    sectionLocale: getMessageLocale(locale, "navigation.primary.about"),
  };
  const pages: SidebarPageEntry[] = [
    {
      ...common,
      name: DROP_FORGE_TITLE,
      href: DROP_FORGE_PATH,
      subsection: t(locale, "navigation.subsection.developerOpenData"),
      subsectionLocale: getMessageLocale(
        locale,
        "navigation.subsection.developerOpenData"
      ),
      icon: DropForgeIcon,
    },
  ];
  const child = {
    ...common,
    subsection: DROP_FORGE_TITLE,
    subsectionLocale: DEFAULT_LOCALE,
  };
  if (canAccessCraft) {
    pages.push({
      ...child,
      name: DROP_FORGE_SECTIONS.CRAFT.title,
      href: DROP_FORGE_SECTIONS.CRAFT.path,
      icon: DropForgeCraftIcon,
    });
  }
  if (canAccessLaunch) {
    pages.push({
      ...child,
      name: DROP_FORGE_SECTIONS.LAUNCH.title,
      href: DROP_FORGE_SECTIONS.LAUNCH.path,
      icon: DropForgeLaunchIcon,
    });
  }
  return pages;
}

export function usePageCatalog(pageLocale: MessageLocale): PageSearchResult[] {
  const { appWalletsSupported } = useAppWallets();
  const { hideNftPurchasing } = useNftPurchasingVisibility();
  const sections = useSidebarSections(
    appWalletsSupported,
    hideNftPurchasing,
    pageLocale
  );
  const sourceSections = useSidebarSections(
    appWalletsSupported,
    hideNftPurchasing,
    DEFAULT_LOCALE
  );
  const { canAccessLanding, canAccessCraft, canAccessLaunch } =
    useDropForgePermissions();
  const membershipNavigation = useMembershipNavigation();
  return useMemo<PageSearchResult[]>(() => {
    const pagesFor = (language: MessageLocale, groups: typeof sections) => {
      const pages: SidebarPageEntry[] = [
        {
          ...pageLabels(
            language,
            "navigation.primary.dms",
            "navigation.section.main"
          ),
          href: "/messages",
          icon: ChatBubbleIcon,
        },
      ];
      if (!membershipNavigation.isPending) {
        pages.push({
          ...pageLabels(
            language,
            membershipNavigation.labelKey,
            "navigation.section.main"
          ),
          href: membershipNavigation.href,
          icon: membershipNavigation.icon,
        });
      }
      pages.push(
        {
          ...pageLabels(
            language,
            "navigation.primary.ai",
            "navigation.section.main"
          ),
          href: AI_NAVIGATION.href,
          icon: AI_NAVIGATION.icon,
        },
        {
          ...pageLabels(
            language,
            "apps.newDesktop.title",
            "navigation.primary.about"
          ),
          href: "/desktop",
          icon: ComputerDesktopIcon,
        },
        {
          ...pageLabels(
            language,
            "waves.sidebar.createWave",
            "navigation.primary.waves"
          ),
          href: "/waves/create",
          icon: PlusIcon,
        },
        {
          ...pageLabels(
            language,
            "navigation.primary.home",
            "navigation.section.utility"
          ),
          href: "/",
          icon: HomeIcon,
        },
        {
          ...pageLabels(
            language,
            "navigation.account.notifications",
            "navigation.section.account"
          ),
          href: "/notifications",
          icon: BellIcon,
        },
        ...mapSidebarSectionsToPages(groups)
      );
      if (canAccessLanding) {
        pages.push(...forgePages(language, canAccessCraft, canAccessLaunch));
      }
      return pages;
    };

    const pages = pagesFor(pageLocale, sections);
    const sourcePages =
      pageLocale === DEFAULT_LOCALE
        ? pages
        : pagesFor(DEFAULT_LOCALE, sourceSections);
    return localizePageIndex(pageLocale, pages, sourcePages);
  }, [
    canAccessCraft,
    canAccessLanding,
    canAccessLaunch,
    membershipNavigation,
    pageLocale,
    sections,
    sourceSections,
  ]);
}
