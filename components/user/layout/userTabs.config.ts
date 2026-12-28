import { DEFAULT_LOCALE, type MessageLocale } from "@/i18n/locales";
import { getChainGatewayUrl } from "@/lib/chain-identity/config";
import { getUserProfileTabsMessage } from "./user-tabs.messages";

export type UserPageVisibilityContext = {
  readonly showWaves: boolean;
  readonly hasProfileWave: boolean;
  readonly hideSubscriptions: boolean;
  readonly isOwnProfile: boolean;
};

type UserPageTabDefinition = {
  readonly id: string;
  readonly titleKey: Parameters<typeof getUserProfileTabsMessage>[0];
  readonly route: string;
  readonly metaLabelKey?: Parameters<typeof getUserProfileTabsMessage>[0];
  readonly badgeKey?: Parameters<typeof getUserProfileTabsMessage>[0];
  readonly isVisible?:
    | ((context: UserPageVisibilityContext) => boolean)
    | undefined;
};

const TAB_DEFINITIONS = [
  {
    id: "rep",
    titleKey: "user.profile.tabs.identity",
    route: "",
  },
  {
    id: "brain",
    titleKey: "user.profile.tabs.brain",
    route: "brain",
    isVisible: ({ showWaves }: UserPageVisibilityContext) => showWaves,
  },
  {
    id: "waves",
    titleKey: "user.profile.tabs.curation",
    route: "curations",
  },
  {
    id: "wallets",
    titleKey: "user.profile.tabs.wallets",
    route: "wallets",
  },
  {
    // On every identity's page, for every visitor.
    id: "validators",
    titleKey: "user.profile.tabs.validators",
    route: "validators",
  },
  {
    id: "collected",
    titleKey: "user.profile.tabs.collected",
    route: "collected",
  },
  {
    id: "subscriptions",
    titleKey: "user.profile.tabs.subscriptions",
    route: "subscriptions",
    isVisible: ({ hideSubscriptions }: UserPageVisibilityContext) =>
      !hideSubscriptions,
  },
  {
    id: "proxy",
    titleKey: "user.profile.tabs.proxy",
    route: "proxy",
    // Proxy TDH, read from the 6529 Network where this build has a gateway,
    // for every visitor; the older proxies only on your own identity.
    isVisible: ({ isOwnProfile }: UserPageVisibilityContext) =>
      isOwnProfile || getChainGatewayUrl() !== null,
  },
  {
    id: "control",
    titleKey: "user.profile.tabs.control",
    route: "control",
  },
  {
    id: "history",
    titleKey: "user.profile.tabs.history",
    route: "history",
  },
] as const satisfies readonly UserPageTabDefinition[];

const USER_PAGE_TAB_DEFINITIONS: readonly UserPageTabDefinition[] =
  TAB_DEFINITIONS;

export type UserPageTabKey = (typeof TAB_DEFINITIONS)[number]["id"];

export type UserPageTabConfig = Omit<
  UserPageTabDefinition,
  "id" | "titleKey" | "metaLabelKey" | "badgeKey"
> & {
  readonly id: UserPageTabKey;
  readonly title: string;
  readonly metaLabel: string;
  readonly badge?: string | undefined;
};

export function getUserPageTabs(locale: MessageLocale) {
  return USER_PAGE_TAB_DEFINITIONS.map((tab) => ({
    ...tab,
    title: getUserProfileTabsMessage(tab.titleKey, locale),
    metaLabel: getUserProfileTabsMessage(
      tab.metaLabelKey ?? tab.titleKey,
      locale
    ),
    badge: tab.badgeKey
      ? getUserProfileTabsMessage(tab.badgeKey, locale)
      : undefined,
  })) as readonly UserPageTabConfig[];
}

// Server metadata and route lookups have no browser language.
export const USER_PAGE_TABS = getUserPageTabs(DEFAULT_LOCALE);

export const USER_PAGE_TAB_MAP: Record<UserPageTabKey, UserPageTabConfig> =
  USER_PAGE_TABS.reduce(
    (acc, tab) => {
      acc[tab.id] = tab;
      return acc;
    },
    {} as Record<UserPageTabKey, UserPageTabConfig>
  );

export const USER_PAGE_TAB_IDS = USER_PAGE_TABS.reduce(
  (acc, tab) => {
    acc[tab.id.toUpperCase() as Uppercase<UserPageTabKey>] = tab.id;
    return acc;
  },
  {} as { [K in Uppercase<UserPageTabKey>]: UserPageTabKey }
);

export const DEFAULT_USER_PAGE_TAB: UserPageTabKey = "rep";

export function getUserPageTabByRoute(route: string) {
  return USER_PAGE_TABS.find(
    (tab) => tab.route.toLowerCase() === route.toLowerCase()
  );
}

/** Identify shared profile routes that need document-level sticky tabs. */
export function isUserProfilePage(pathname: string, user: unknown): boolean {
  const segments = pathname.split("/").filter(Boolean);
  return (
    typeof user === "string" &&
    segments.length <= 2 &&
    getUserPageTabByRoute(segments[1] ?? "") !== undefined
  );
}

export function getUserPageTabById(id: UserPageTabKey) {
  return USER_PAGE_TAB_MAP[id];
}
