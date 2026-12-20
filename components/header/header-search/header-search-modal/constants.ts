import PlusIcon from "@heroicons/react/24/outline/PlusIcon";
import ComputerDesktopIcon from "@heroicons/react/24/outline/ComputerDesktopIcon";

import BellIcon from "@/components/common/icons/BellIcon";
import ChatBubbleIcon from "@/components/common/icons/ChatBubbleIcon";
import HomeIcon from "@/components/common/icons/HomeIcon";
import type { CommunityMemberMinimal } from "@/entities/IProfile";
import { DEFAULT_LOCALE, type MessageLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import type { SidebarPageEntry } from "@/hooks/useSidebarSections";

import type { NFTSearchResult } from "../HeaderSearchModalItem";

export enum STATE {
  INITIAL = "INITIAL",
  LOADING = "LOADING",
  ERROR = "ERROR",
  NO_RESULTS = "NO_RESULTS",
  SUCCESS = "SUCCESS",
}

export enum CATEGORY {
  ALL = "ALL",
  PROFILES = "PROFILES",
  NFTS = "NFTS",
  WAVES = "WAVES",
  PAGES = "PAGES",
  MESSAGES = "MESSAGES",
}

export type FilterableCategory = Exclude<
  CATEGORY,
  CATEGORY.ALL | CATEGORY.MESSAGES
>;

export const FILTERABLE_CATEGORIES: FilterableCategory[] = [
  CATEGORY.PAGES,
  CATEGORY.NFTS,
  CATEGORY.PROFILES,
  CATEGORY.WAVES,
];

export const isFilterableCategory = (
  category: CATEGORY
): category is FilterableCategory =>
  category !== CATEGORY.ALL && category !== CATEGORY.MESSAGES;

export const CATEGORY_PREVIEW_LIMIT = 3;

export function getPageNavigation(locale: MessageLocale) {
  const labels = {
    about: t(locale, "navigation.primary.about"),
    account: t(locale, "navigation.section.account"),
    developerOpenData: t(locale, "navigation.subsection.developerOpenData"),
    dms: t(locale, "navigation.primary.dms"),
    home: t(locale, "navigation.primary.home"),
    join6529: t(locale, "navigation.primary.join6529"),
    main: t(locale, "navigation.section.main"),
    networkData: t(locale, "navigation.subsection.networkData"),
    nfts: t(locale, "navigation.primary.nfts"),
    notifications: t(locale, "navigation.account.notifications"),
    utility: t(locale, "navigation.section.utility"),
    waves: t(locale, "navigation.primary.waves"),
  } as const;

  const directPages: SidebarPageEntry[] = [
    {
      name: labels.dms,
      href: "/messages",
      section: labels.main,
      icon: ChatBubbleIcon,
    },
  ];

  const searchOnlyPages: SidebarPageEntry[] = [
    {
      name: t(locale, "apps.newDesktop.title"),
      href: "/desktop",
      section: labels.about,
      icon: ComputerDesktopIcon,
    },
    {
      name: t(locale, "waves.sidebar.createWave"),
      href: "/waves/create",
      section: labels.waves,
      icon: PlusIcon,
    },
    {
      name: labels.home,
      href: "/",
      section: labels.utility,
      icon: HomeIcon,
    },
    {
      name: labels.notifications,
      href: "/notifications",
      section: labels.account,
      icon: BellIcon,
    },
  ];

  return { labels, directPages, searchOnlyPages };
}

// Keep the source index available for English lookups and static metadata.
export const {
  labels: HEADER_SEARCH_LABELS,
  directPages: DIRECT_NAVIGATION_PAGES,
  searchOnlyPages: SEARCH_ONLY_PAGES,
} = getPageNavigation(DEFAULT_LOCALE);

export const MIN_SEARCH_LENGTH = 3;
export const NFT_SEARCH_MIN_LENGTH = 3;
export const HEADER_SEARCH_RESULTS_PANEL_ID = "header-search-results-panel";
export const HEADER_SEARCH_RESULTS_LISTBOX_ID = "header-search-results-listbox";
export const EMPTY_PROFILE_RESULTS: CommunityMemberMinimal[] = [];
export const EMPTY_NFT_RESULTS: NFTSearchResult[] = [];
