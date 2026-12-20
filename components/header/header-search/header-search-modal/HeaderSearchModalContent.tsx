"use client";

import IconButton from "@/components/utils/button/IconButton";

import { useNftPurchasingVisibility } from "@/hooks/useNftPurchasingVisibility";
import { ChevronLeftIcon, XMarkIcon } from "@heroicons/react/24/outline";
import { useQuery } from "@tanstack/react-query";
import { FocusTrap } from "focus-trap-react";
import { usePathname, useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import { getWaveRoute } from "@/helpers/navigation.helpers";
import { useMessageSearch } from "@/hooks/useMessageSearch";
import { useMembershipNavigation } from "@/hooks/useMembershipNavigation";
import { AI_NAVIGATION } from "@/components/navigation/aiNavigation";
import AdvancedWaveSearchInput from "@/components/waves/drops/search/AdvancedWaveSearchInput";
import HeaderSearchInput from "./HeaderSearchInput";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { createPortal } from "react-dom";
import { useClickAway, useDebounce, useKeyPressEvent } from "react-use";

import { useAppWallets } from "@/components/app-wallets/AppWalletsContext";
import { useLayoutViewportLock } from "@/components/brain/my-stream/layout/LayoutContext";
import { useAuth } from "@/components/auth/Auth";
import { useMyStreamOptional } from "@/contexts/wave/MyStreamContext";
import DropForgeCraftIcon from "@/components/common/icons/DropForgeCraftIcon";
import DropForgeIcon from "@/components/common/icons/DropForgeIcon";
import DropForgeLaunchIcon from "@/components/common/icons/DropForgeLaunchIcon";
import {
  DROP_FORGE_PATH,
  DROP_FORGE_SECTIONS,
  DROP_FORGE_TITLE,
} from "@/components/drop-forge/drop-forge.constants";
import { QueryKey } from "@/components/react-query-wrapper/ReactQueryWrapper";
import type { CommunityMemberMinimal } from "@/entities/IProfile";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import type { ApiWave } from "@/generated/models/ApiWave";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import useBodyScrollLock from "@/hooks/useBodyScrollLock";
import { useAndroidBackLayer } from "@/hooks/useAndroidBackLayer";
import { useDropForgePermissions } from "@/hooks/useDropForgePermissions";
import useLocalPreference from "@/hooks/useLocalPreference";
import {
  mapSidebarSectionsToPages,
  type SidebarPageEntry,
  useSidebarSections,
} from "@/hooks/useSidebarSections";
import { DEFAULT_LOCALE, type MessageLocale } from "@/i18n/locales";
import { getMessageLocale, t } from "@/i18n/messages";
import { commonApiFetch } from "@/services/api/common-api";

import type {
  HeaderSearchModalItemType,
  NFTSearchResult,
  PageSearchResult,
} from "../HeaderSearchModalItem";
import {
  CATEGORY,
  EMPTY_NFT_RESULTS,
  EMPTY_PROFILE_RESULTS,
  FILTERABLE_CATEGORIES,
  MIN_SEARCH_LENGTH,
  NFT_SEARCH_MIN_LENGTH,
  getPageNavigation,
  STATE,
  isFilterableCategory,
  type FilterableCategory,
} from "./constants";
import { HeaderSearchSiteResults } from "./HeaderSearchSiteResults";
import { useHeaderSearchWaves } from "./useHeaderSearchWaves";
import {
  getCompositePageSearchValues,
  getPageMatchPriority,
  getPageSearchTokens,
  PAGE_SEARCH_ALIASES_BY_HREF,
  pageMatchesQuery,
  type RankedPageMatch,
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
    const sourceTitle = locale === "en-GB" && entry.name === source.name;
    const forge =
      entry.href === DROP_FORGE_PATH ||
      entry.href.startsWith(`${DROP_FORGE_PATH}/`);
    results.push({
      type: "PAGE",
      title: entry.name,
      href: entry.href,
      searchTerms: getPageSearchTerms(locale, source),
      breadcrumbs,
      titleLocale: forge || sourceTitle ? DEFAULT_LOCALE : locale,
      breadcrumbLocale:
        locale === "en-GB" &&
        entry.section === source.section &&
        entry.subsection === source.subsection
          ? DEFAULT_LOCALE
          : locale,
      ...(entry.icon ? { icon: entry.icon } : {}),
    });
  }
  return results;
}

const HEADER_SEARCH_DIALOG_TITLE_ID = "header-search-dialog-title";
const MessageSearchResults = dynamic(
  () => import("@/components/waves/drops/search/MessageSearchResults")
);
const HEADER_SEARCH_SESSION_QUERY_KEY = "headerSearchLastQuery";
const HEADER_SEARCH_RECENT_QUERIES_KEY = "headerSearchRecentQueries";
const MAX_RECENT_SEARCHES = 5;

const getScopedStorageKey = (key: string, scope: string): string =>
  `${key}:${scope}`;

const readSessionQuery = (storageKey: string): string => {
  if (typeof window === "undefined") return "";
  try {
    return sessionStorage.getItem(storageKey) ?? "";
  } catch {
    return "";
  }
};

const readRecentSearches = (storageKey: string): string[] => {
  if (typeof window === "undefined") return [];
  try {
    const savedRecent = sessionStorage.getItem(storageKey);
    if (!savedRecent) return [];
    const parsed: unknown = JSON.parse(savedRecent);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((value): value is string => typeof value === "string")
      .slice(0, MAX_RECENT_SEARCHES);
  } catch {
    return [];
  }
};

const getSearchStorageScope = (
  connectedProfile: ApiIdentity | null,
  locale: MessageLocale
): string => {
  const connectedProfileId = connectedProfile?.id?.trim();
  if (connectedProfileId) return connectedProfileId;
  if (!connectedProfile) return "anonymous";

  // Defend against incomplete runtime payloads even though codegen marks this string-only.
  const primaryWallet = (
    connectedProfile.primary_wallet as string | null | undefined
  )?.trim();
  return primaryWallet ? primaryWallet.toLocaleLowerCase(locale) : "anonymous";
};

const rankPageResults = ({
  locale,
  pageCatalog,
  query,
}: {
  readonly locale: string;
  readonly pageCatalog: readonly PageSearchResult[];
  readonly query: string;
}): PageSearchResult[] => {
  const normalizedQuery = query.toLocaleLowerCase(locale);
  if (!normalizedQuery) return [];
  const canonicalQueryTokens = getPageSearchTokens(query);

  const rankedMatches = pageCatalog.reduce<RankedPageMatch[]>(
    (accumulator, page) => {
      const normalizedTitle = page.title.toLocaleLowerCase(locale);
      const normalizedHref = page.href.toLocaleLowerCase(locale);
      const normalizedBreadcrumbs = page.breadcrumbs.map((value) =>
        value.toLocaleLowerCase(locale)
      );
      const normalizedSearchTerms = (page.searchTerms ?? []).map((value) =>
        value.toLocaleLowerCase(locale)
      );
      const compositeValues = getCompositePageSearchValues(
        normalizedTitle,
        normalizedBreadcrumbs,
        normalizedSearchTerms
      );
      const matchInputs = {
        normalizedTitle,
        normalizedHref,
        hrefSegments: normalizedHref.split("/").filter(Boolean),
        normalizedBreadcrumbs,
        normalizedSearchTerms,
        compositeValues,
      };
      const matchQuery = { normalizedQuery, canonicalQueryTokens };

      if (!pageMatchesQuery(matchInputs, matchQuery)) return accumulator;
      accumulator.push({
        page,
        normalizedTitle,
        priority: getPageMatchPriority(
          matchInputs,
          normalizedQuery,
          canonicalQueryTokens
        ),
      });
      return accumulator;
    },
    []
  );

  return rankedMatches
    .toSorted((a, b) => {
      if (a.priority !== b.priority) return a.priority - b.priority;
      const titleComparison = a.normalizedTitle.localeCompare(
        b.normalizedTitle,
        locale
      );
      return titleComparison || a.page.href.localeCompare(b.page.href, locale);
    })
    .map((result) => result.page);
};

interface HeaderSearchModalProps {
  readonly onClose: () => void;
  readonly wave: ApiWave | null;
}

interface ScopedHeaderSearchModalProps extends HeaderSearchModalProps {
  readonly locale: MessageLocale;
  readonly storageScope: string;
}

export default function HeaderSearchModal(props: HeaderSearchModalProps) {
  const locale = useBrowserLocale("headerSearch");
  const { connectedProfile } = useAuth();
  const storageScope = useMemo(
    () => getSearchStorageScope(connectedProfile, locale),
    [connectedProfile, locale]
  );

  return (
    <ScopedHeaderSearchModal
      key={storageScope}
      {...props}
      locale={locale}
      storageScope={storageScope}
    />
  );
}

function ScopedHeaderSearchModal({
  onClose,
  wave: _wave,
  locale,
  storageScope,
}: ScopedHeaderSearchModalProps) {
  const pageLocale = useBrowserLocale();
  // The advanced message controls have their own catalog. Mark the fallback
  // in the language actually available for the input and results.
  const inputLocale = getMessageLocale(
    pageLocale,
    "waves.drops.searchModal.placeholder"
  );
  const messagesLocale = getMessageLocale(
    pageLocale,
    "waves.drops.searchModal.idle.title"
  );
  useLayoutViewportLock(true);
  useBodyScrollLock({ reserveScrollbarGap: true });
  const pathname = usePathname();
  const router = useRouter();
  const myStream = useMyStreamOptional();
  const initialPathnameRef = useRef(pathname);
  const sessionQueryStorageKey = getScopedStorageKey(
    HEADER_SEARCH_SESSION_QUERY_KEY,
    storageScope
  );
  const recentQueriesStorageKey = getScopedStorageKey(
    HEADER_SEARCH_RECENT_QUERIES_KEY,
    storageScope
  );
  const modalRef = useRef<HTMLDivElement>(null);
  useAndroidBackLayer(true, modalRef, onClose);
  const inputRef = useRef<HTMLInputElement>(null);
  const resultsPanelRef = useRef<HTMLDivElement>(null);
  const inputKeyHandlerRef = useRef<
    ((event: ReactKeyboardEvent<HTMLInputElement>) => void) | null
  >(null);
  useClickAway(modalRef, onClose);
  useKeyPressEvent("Escape", onClose);

  useEffect(() => {
    if (pathname !== initialPathnameRef.current) onClose();
  }, [onClose, pathname]);

  const [searchValue, setSearchValue] = useState(() =>
    readSessionQuery(sessionQueryStorageKey)
  );
  const [debouncedValue, setDebouncedValue] = useState("");
  const [selectedItemIndex, setSelectedItemIndex] = useState(0);
  const [recentSearches, setRecentSearches] = useState<string[]>(() =>
    readRecentSearches(recentQueriesStorageKey)
  );
  const [selectedCategory, setSelectedCategory] = useLocalPreference<CATEGORY>(
    "headerSearchCategoryFilter",
    CATEGORY.ALL,
    (value): value is CATEGORY =>
      typeof value === "string" &&
      (Object.values(CATEGORY) as CATEGORY[]).includes(value as CATEGORY)
  );

  const isMessagesCategory = selectedCategory === CATEGORY.MESSAGES;
  const messageSearch = useMessageSearch({
    query: searchValue,
    enabled: isMessagesCategory,
  });
  // Reset the result cursor without remounting a focused category tab.
  useDebounce(
    () => {
      setDebouncedValue(searchValue);
      setSelectedItemIndex(0);
      if (resultsPanelRef.current) resultsPanelRef.current.scrollTop = 0;
    },
    350,
    [searchValue]
  );

  const trimmedSearchValue = searchValue.trim();
  const trimmedDebouncedValue = debouncedValue.trim();
  const meetsCharacterThreshold =
    trimmedSearchValue.length >= MIN_SEARCH_LENGTH;
  const isLiveNumericSearch =
    trimmedSearchValue.length > 0 && !Number.isNaN(Number(trimmedSearchValue));
  const isLiveSearchEligible = meetsCharacterThreshold || isLiveNumericSearch;
  const shouldSearchDefault =
    !isMessagesCategory && trimmedDebouncedValue.length >= MIN_SEARCH_LENGTH;
  const shouldSearchNfts =
    !isMessagesCategory &&
    (trimmedDebouncedValue.length >= NFT_SEARCH_MIN_LENGTH ||
      (trimmedDebouncedValue.length > 0 &&
        !Number.isNaN(Number(trimmedDebouncedValue))));
  const isQuerySettled = trimmedSearchValue === trimmedDebouncedValue;
  const isAwaitingDebouncedSearch =
    !isMessagesCategory && isLiveSearchEligible && !isQuerySettled;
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
  const pageCatalog = useMemo<PageSearchResult[]>(() => {
    const pagesFor = (language: MessageLocale, groups: typeof sections) => {
      const { labels, directPages, searchOnlyPages } =
        getPageNavigation(language);
      const pages: SidebarPageEntry[] = [...directPages];
      if (!membershipNavigation.isPending) {
        pages.push({
          name: t(language, membershipNavigation.labelKey),
          href: membershipNavigation.href,
          icon: membershipNavigation.icon,
          section: labels.main,
        });
      }
      pages.push(
        {
          name: t(language, "navigation.primary.ai"),
          href: AI_NAVIGATION.href,
          icon: AI_NAVIGATION.icon,
          section: labels.main,
        },
        ...searchOnlyPages,
        ...mapSidebarSectionsToPages(groups)
      );
      if (canAccessLanding) {
        pages.push({
          name: DROP_FORGE_TITLE,
          href: DROP_FORGE_PATH,
          section: labels.about,
          subsection: labels.developerOpenData,
          icon: DropForgeIcon,
        });
        if (canAccessCraft) {
          pages.push({
            name: DROP_FORGE_SECTIONS.CRAFT.title,
            href: DROP_FORGE_SECTIONS.CRAFT.path,
            section: labels.about,
            subsection: DROP_FORGE_TITLE,
            icon: DropForgeCraftIcon,
          });
        }
        if (canAccessLaunch) {
          pages.push({
            name: DROP_FORGE_SECTIONS.LAUNCH.title,
            href: DROP_FORGE_SECTIONS.LAUNCH.path,
            section: labels.about,
            subsection: DROP_FORGE_TITLE,
            icon: DropForgeLaunchIcon,
          });
        }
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

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    try {
      if (searchValue) {
        sessionStorage.setItem(sessionQueryStorageKey, searchValue);
      } else {
        sessionStorage.removeItem(sessionQueryStorageKey);
      }
    } catch {
      // Search remains fully functional without session storage.
    }
  }, [searchValue, sessionQueryStorageKey]);

  const rememberSearch = useCallback(
    (query: string) => {
      const normalizedQuery = query.trim();
      if (!normalizedQuery) return;
      setRecentSearches((current) => {
        const next = [
          normalizedQuery,
          ...current.filter(
            (item) =>
              item.toLocaleLowerCase(locale) !==
              normalizedQuery.toLocaleLowerCase(locale)
          ),
        ].slice(0, MAX_RECENT_SEARCHES);
        try {
          sessionStorage.setItem(recentQueriesStorageKey, JSON.stringify(next));
        } catch {
          // Navigation must not depend on session storage.
        }
        return next;
      });
    },
    [locale, recentQueriesStorageKey]
  );

  const {
    isFetching: isFetchingProfiles,
    data: profiles = EMPTY_PROFILE_RESULTS,
    error: profilesError,
    refetch: refetchProfiles,
  } = useQuery<CommunityMemberMinimal[], Error>({
    queryKey: [QueryKey.PROFILE_SEARCH, trimmedDebouncedValue],
    queryFn: async () =>
      await commonApiFetch<CommunityMemberMinimal[]>({
        endpoint: "community-members",
        params: { param: trimmedDebouncedValue, sort: "level" },
      }),
    enabled: !isMessagesCategory && shouldSearchDefault,
  });

  const {
    isFetching: isFetchingNfts,
    data: nfts = EMPTY_NFT_RESULTS,
    error: nftsError,
    refetch: refetchNfts,
  } = useQuery<NFTSearchResult[], Error>({
    queryKey: [QueryKey.NFTS_SEARCH, trimmedDebouncedValue],
    queryFn: async () =>
      await commonApiFetch<NFTSearchResult[]>({
        endpoint: "nfts_search",
        params: { search: trimmedDebouncedValue },
      }),
    enabled: !isMessagesCategory && shouldSearchNfts,
  });

  const {
    waves,
    isFetching: isFetchingWaves,
    error: wavesError,
    refetch: refetchWaves,
  } = useHeaderSearchWaves(
    trimmedDebouncedValue,
    !isMessagesCategory && shouldSearchDefault
  );

  const pageResults = useMemo(
    () =>
      shouldSearchDefault
        ? rankPageResults({
            locale,
            pageCatalog,
            query: trimmedDebouncedValue,
          })
        : [],
    [locale, pageCatalog, shouldSearchDefault, trimmedDebouncedValue]
  );

  const resultsByCategory = useMemo<
    Record<FilterableCategory, HeaderSearchModalItemType[]>
  >(
    () => ({
      [CATEGORY.PAGES]: isQuerySettled ? pageResults : [],
      [CATEGORY.PROFILES]:
        isQuerySettled && shouldSearchDefault ? profiles : [],
      [CATEGORY.NFTS]: isQuerySettled && shouldSearchNfts ? nfts : [],
      [CATEGORY.WAVES]: isQuerySettled && shouldSearchDefault ? waves : [],
    }),
    [
      isQuerySettled,
      nfts,
      pageResults,
      profiles,
      shouldSearchDefault,
      shouldSearchNfts,
      waves,
    ]
  );

  const categoryFetching = useMemo<Record<FilterableCategory, boolean>>(
    () => ({
      [CATEGORY.PAGES]: isAwaitingDebouncedSearch && meetsCharacterThreshold,
      [CATEGORY.PROFILES]:
        (isAwaitingDebouncedSearch && meetsCharacterThreshold) ||
        (isQuerySettled && shouldSearchDefault && isFetchingProfiles),
      [CATEGORY.NFTS]:
        isAwaitingDebouncedSearch ||
        (isQuerySettled && shouldSearchNfts && isFetchingNfts),
      [CATEGORY.WAVES]:
        (isAwaitingDebouncedSearch && meetsCharacterThreshold) ||
        (isQuerySettled && shouldSearchDefault && isFetchingWaves),
    }),
    [
      isAwaitingDebouncedSearch,
      isFetchingNfts,
      isFetchingProfiles,
      isFetchingWaves,
      isQuerySettled,
      meetsCharacterThreshold,
      shouldSearchDefault,
      shouldSearchNfts,
    ]
  );

  const categoryErrors = useMemo<Record<FilterableCategory, boolean>>(
    () => ({
      [CATEGORY.PAGES]: false,
      [CATEGORY.PROFILES]:
        isQuerySettled && shouldSearchDefault && Boolean(profilesError),
      [CATEGORY.NFTS]: isQuerySettled && shouldSearchNfts && Boolean(nftsError),
      [CATEGORY.WAVES]:
        isQuerySettled && shouldSearchDefault && Boolean(wavesError),
    }),
    [
      isQuerySettled,
      nftsError,
      profilesError,
      shouldSearchDefault,
      shouldSearchNfts,
      wavesError,
    ]
  );

  const selectedSearchCategory = selectedCategory;

  const derivedState = useMemo(() => {
    if (!isLiveSearchEligible) return STATE.INITIAL;
    if (isAwaitingDebouncedSearch || !isQuerySettled) return STATE.LOADING;

    const relevantCategories: readonly FilterableCategory[] =
      isFilterableCategory(selectedSearchCategory)
        ? [selectedSearchCategory]
        : FILTERABLE_CATEGORIES;
    if (
      relevantCategories.some(
        (category) => resultsByCategory[category].length > 0
      )
    ) {
      return STATE.SUCCESS;
    }
    if (relevantCategories.some((category) => categoryFetching[category])) {
      return STATE.LOADING;
    }
    if (relevantCategories.some((category) => categoryErrors[category])) {
      return STATE.ERROR;
    }
    return STATE.NO_RESULTS;
  }, [
    categoryErrors,
    categoryFetching,
    isAwaitingDebouncedSearch,
    isLiveSearchEligible,
    isQuerySettled,
    resultsByCategory,
    selectedSearchCategory,
  ]);

  const handleRetry = (categories: readonly FilterableCategory[]) => {
    const retryCategories = new Set(categories);
    if (retryCategories.has(CATEGORY.PROFILES) && shouldSearchDefault) {
      refetchProfiles().catch(() => undefined);
    }
    if (retryCategories.has(CATEGORY.NFTS) && shouldSearchNfts) {
      refetchNfts().catch(() => undefined);
    }
    if (retryCategories.has(CATEGORY.WAVES) && shouldSearchDefault) {
      refetchWaves().catch(() => undefined);
    }
  };

  const handleClearSearch = () => {
    setSearchValue("");
    setDebouncedValue("");
    setSelectedCategory(CATEGORY.ALL);
    globalThis.setTimeout(() => inputRef.current?.focus(), 0);
  };

  const charactersRemaining = Math.max(
    MIN_SEARCH_LENGTH - trimmedSearchValue.length,
    0
  );

  if (typeof document === "undefined") return null;

  return createPortal(
    <FocusTrap
      focusTrapOptions={{
        allowOutsideClick: true,
        fallbackFocus: () => modalRef.current ?? document.body,
        initialFocus: () =>
          inputRef.current ?? modalRef.current ?? document.body,
      }}
    >
      <div className="tailwind-scope tw-relative tw-z-1000 tw-cursor-default">
        <div className="tw-fixed tw-inset-0 tw-bg-black/70 tw-backdrop-blur-sm" />
        <div className="tw-fixed tw-inset-0 tw-z-1000 tw-h-[100dvh] tw-overflow-hidden tw-overscroll-none">
          <div className="tw-flex tw-h-full tw-min-h-0 tw-items-start tw-justify-center tw-p-0 tw-text-center sm:tw-items-center sm:tw-p-5">
            <div
              ref={modalRef}
              role="dialog"
              lang={locale}
              aria-modal="true"
              aria-labelledby={HEADER_SEARCH_DIALOG_TITLE_ID}
              className="tw-flex tw-h-[100dvh] tw-min-h-0 tw-w-full tw-max-w-[900px] tw-transform tw-flex-col tw-overflow-hidden tw-border tw-border-solid tw-border-iron-800 tw-bg-iron-950 tw-pt-[env(safe-area-inset-top)] tw-text-left tw-shadow-[0_24px_70px_rgba(0,0,0,0.6)] sm:tw-h-[min(720px,82vh)] sm:tw-rounded-2xl sm:tw-pt-0"
            >
              <div className="tw-flex tw-flex-shrink-0 tw-items-start tw-gap-3 tw-border-x-0 tw-border-b tw-border-t-0 tw-border-solid tw-border-iron-800 tw-px-4 tw-py-3 sm:tw-items-center sm:tw-px-5">
                <IconButton
                  type="button"
                  onClick={onClose}
                  aria-label={t(locale, "headerSearch.goBack")}
                  size={32}
                  variant="ghost"
                  className="-tw-ml-1 sm:tw-hidden"
                >
                  <ChevronLeftIcon className="tw-size-6" />
                </IconButton>
                <div className="tw-min-w-0 tw-flex-1">
                  <h2
                    id={HEADER_SEARCH_DIALOG_TITLE_ID}
                    className="tw-m-0 tw-text-base tw-font-semibold tw-leading-6 tw-text-iron-50"
                  >
                    {t(locale, "headerSearch.dialogTitle.site")}
                  </h2>
                  <p className="tw-m-0 tw-mt-0.5 tw-text-xs tw-leading-4 tw-text-iron-400">
                    {t(locale, "headerSearch.dialogDescription.site")}
                  </p>
                </div>
                <IconButton
                  type="button"
                  onClick={onClose}
                  aria-label={t(locale, "headerSearch.close")}
                  size={36}
                  variant="ghost"
                  className="tw-hidden sm:tw-inline-flex"
                >
                  <XMarkIcon className="tw-size-5" />
                </IconButton>
              </div>

              <div
                lang={isMessagesCategory ? inputLocale : locale}
                className="tw-flex-shrink-0 tw-border-x-0 tw-border-b tw-border-t-0 tw-border-solid tw-border-iron-800 tw-px-4 tw-py-3 sm:tw-px-5"
              >
                {isMessagesCategory ? (
                  <AdvancedWaveSearchInput
                    query={searchValue}
                    onQueryChange={setSearchValue}
                    wave={messageSearch.selectedWave}
                    onWaveChange={messageSearch.setSelectedWave}
                    author={messageSearch.authorFilter}
                    onAuthorChange={messageSearch.setAuthorFilter}
                    inputRef={inputRef}
                    enabled
                    readContext={messageSearch.readContext}
                  />
                ) : (
                  <HeaderSearchInput
                    locale={locale}
                    inputRef={inputRef}
                    searchValue={searchValue}
                    derivedState={derivedState}
                    onChange={setSearchValue}
                    onClear={handleClearSearch}
                    onKeyDown={(event) => inputKeyHandlerRef.current?.(event)}
                  />
                )}
              </div>

              <HeaderSearchSiteResults
                locale={locale}
                messagesLocale={messagesLocale}
                inputRef={inputRef}
                selectedItemIndex={selectedItemIndex}
                setSelectedItemIndex={setSelectedItemIndex}
                selectedCategory={selectedSearchCategory}
                setSelectedCategory={setSelectedCategory}
                resultsByCategory={resultsByCategory}
                categoryErrors={categoryErrors}
                categoryFetching={categoryFetching}
                derivedState={derivedState}
                searchValue={trimmedDebouncedValue}
                liveSearchValue={searchValue}
                onClose={onClose}
                onRetry={handleRetry}
                onRememberSearch={rememberSearch}
                recentSearches={recentSearches}
                onRecentSearchSelect={(query) => {
                  setSearchValue(query);
                  inputRef.current?.focus();
                }}
                inputKeyHandlerRef={inputKeyHandlerRef}
                shouldShowCountdown={
                  trimmedSearchValue.length > 0 && charactersRemaining > 0
                }
                charactersRemaining={charactersRemaining}
                resultsPanelRef={resultsPanelRef}
                messagesLoading={messageSearch.showLoading}
                messagesError={messageSearch.isError}
                messageCount={messageSearch.visibleResults.length}
                messagesContent={
                  isMessagesCategory ? (
                    <MessageSearchResults
                      search={messageSearch}
                      onSelect={(drop) => {
                        const isDirectMessage =
                          "is_dm_wave" in drop.wave &&
                          drop.wave.is_dm_wave === true;
                        if (myStream) {
                          myStream.activeWave.set(drop.wave.id, {
                            isDirectMessage,
                            serialNo: drop.serial_no,
                          });
                        } else
                          router.push(
                            getWaveRoute({
                              waveId: drop.wave.id,
                              serialNo: drop.serial_no,
                              isDirectMessage,
                              isApp: false,
                            })
                          );
                        onClose();
                      }}
                    />
                  ) : null
                }
              />
            </div>
          </div>
        </div>
      </div>
    </FocusTrap>,
    document.body
  );
}
