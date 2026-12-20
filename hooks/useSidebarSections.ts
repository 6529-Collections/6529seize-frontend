import CollectionsMenuIcon from "@/components/common/icons/CollectionsMenuIcon";
import WavesIcon from "@/components/common/icons/WavesIcon";
import type { SidebarSection } from "@/components/navigation/navTypes";
import {
  getAboutNavItemActivePathPrefixes,
  getAboutNavItemHref,
  getAboutNavItemLabel,
  getVisibleAboutNavGroups,
} from "@/components/about/about.routes";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import type { SupportedLocale } from "@/i18n/locales";
import { t, type MessageKey } from "@/i18n/messages";
import {
  BuildingLibraryIcon,
  DocumentTextIcon,
} from "@heroicons/react/24/outline";
import { useMemo, type ComponentType } from "react";
import useCapacitor from "./useCapacitor";

type SidebarSubsection = NonNullable<SidebarSection["subsections"]>[number];
type SidebarNavItem = SidebarSubsection["items"][number];

function mapAboutNavItemToSidebarItem(
  item: ReturnType<typeof getVisibleAboutNavGroups>[number]["items"][number],
  locale: SupportedLocale
): SidebarNavItem {
  const activePathPrefixes = getAboutNavItemActivePathPrefixes(item);
  const sidebarItem = {
    name: getAboutNavItemLabel(item, locale),
    href: getAboutNavItemHref(item),
  };

  return activePathPrefixes === undefined
    ? sidebarItem
    : { ...sidebarItem, activePathPrefixes };
}

function mapAboutNavGroupToSubsection(
  group: ReturnType<typeof getVisibleAboutNavGroups>[number],
  locale: SupportedLocale
): SidebarSubsection {
  return {
    key: group.id,
    name: t(locale, group.labelKey),
    items: group.items.map((item) =>
      mapAboutNavItemToSidebarItem(item, locale)
    ),
  };
}

function getWavesSection(locale: SupportedLocale): SidebarSection {
  return {
    key: "waves",
    name: t(locale, "navigation.primary.waves"),
    icon: WavesIcon,
    items: [
      {
        name: t(locale, "navigation.primary.waves"),
        href: "/waves",
        activePathPrefixes: ["/waves/"],
      },
      {
        name: t(locale, "navigation.waves.discover"),
        href: "/discover",
      },
    ],
    subsections: [],
  };
}

function getMuseumSection(locale: SupportedLocale): SidebarSection {
  return {
    key: "museum",
    name: t(locale, "navigation.primary.museum"),
    icon: BuildingLibraryIcon,
    items: [
      {
        name: t(locale, "navigation.primary.museum"),
        href: "/museum/network",
        activePathPrefixes: ["/museum/network/"],
      },
    ],
    subsections: [],
  };
}

// NFTs rows that also stay active on their nested pages, in menu order.
const NFT_SECTION_ROUTES: ReadonlyArray<readonly [MessageKey, string]> = [
  ["collect.menuLabel", "/collect"],
  ["navigation.nfts.theMemes", "/the-memes"],
  ["navigation.nfts.gradient", "/6529-gradient"],
  ["navigation.nfts.nextGen", "/nextgen"],
  ["navigation.nfts.memeLab", "/meme-lab"],
  ["navigation.nfts.rememes", "/rememes"],
  ["navigation.nfts.stream", "/stream"],
];

function getNftsSection(
  hideNftPurchasing: boolean,
  locale: SupportedLocale
): SidebarSection {
  return {
    key: "nfts",
    name: t(locale, "navigation.primary.nfts"),
    icon: CollectionsMenuIcon,
    items: [
      ...NFT_SECTION_ROUTES.filter(
        ([, href]) => !hideNftPurchasing || href !== "/collect"
      ).map(([nameKey, href]) => ({
        name: t(locale, nameKey),
        href,
        activePathPrefixes: [`${href}/`],
      })),
      {
        name: t(locale, "navigation.nfts.activity"),
        href: "/nft-activity",
      },
      {
        name: t(locale, "navigation.nfts.memesCalendar"),
        href: "/meme-calendar",
      },
    ],
    subsections: [],
  };
}

function getAboutSection(
  appWalletsSupported: boolean,
  hideSubscriptions: boolean,
  inNativeApp: boolean,
  locale: SupportedLocale
): SidebarSection {
  const aboutGroups = getVisibleAboutNavGroups({
    hideSubscriptions,
    appWalletsSupported,
    inNativeApp,
  });

  return {
    key: "about",
    name: t(locale, "navigation.primary.about"),
    icon: DocumentTextIcon,
    items: [
      {
        name: t(locale, "navigation.about.overview"),
        href: "/about",
        activePathPrefixes: ["/about/"],
      },
    ],
    subsections: aboutGroups.map((group) =>
      mapAboutNavGroupToSubsection(group, locale)
    ),
  };
}

function buildSidebarSections(
  appWalletsSupported: boolean,
  hideSubscriptions: boolean,
  inNativeApp: boolean,
  locale: SupportedLocale
): SidebarSection[] {
  return [
    getNftsSection(hideSubscriptions, locale),
    getMuseumSection(locale),
    getWavesSection(locale),
    getAboutSection(
      appWalletsSupported,
      hideSubscriptions,
      inNativeApp,
      locale
    ),
  ];
}

export function useSidebarSections(
  appWalletsSupported: boolean,
  hideSubscriptions: boolean,
  localeOverride?: SupportedLocale
): SidebarSection[] {
  const browserLocale = useBrowserLocale();
  const locale = localeOverride ?? browserLocale;
  // The 6529 Mobile app leaves out browser-only pages, such as the API docs.
  const { isCapacitor: inNativeApp } = useCapacitor();
  return useMemo(
    () =>
      buildSidebarSections(
        appWalletsSupported,
        hideSubscriptions,
        inNativeApp,
        locale
      ),
    [appWalletsSupported, hideSubscriptions, inNativeApp, locale]
  );
}

export function useSectionMap(sections: SidebarSection[]) {
  return useMemo(
    () => new Map(sections.map((section) => [section.key, section])),
    [sections]
  );
}

export interface SidebarPageEntry {
  name: string;
  href: string;
  section: string;
  subsection?: string | undefined;
  icon?: ComponentType<{ className?: string | undefined }> | undefined;
}

export function mapSidebarSectionsToPages(
  sections: SidebarSection[]
): SidebarPageEntry[] {
  return sections.flatMap((section) => {
    const sectionIcon = section.icon;
    const sectionItems: SidebarPageEntry[] = section.items.map((item) => ({
      name: item.name,
      href: item.href,
      section: section.name,
      icon: sectionIcon,
    }));

    const subsectionItems =
      section.subsections?.flatMap((subsection) =>
        subsection.items.map((item) => ({
          name: item.name,
          href: item.href,
          section: section.name,
          subsection: subsection.name,
          icon: sectionIcon,
        }))
      ) ?? [];

    return [...sectionItems, ...subsectionItems];
  });
}
