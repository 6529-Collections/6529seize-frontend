import {
  USER_PAGE_TAB_IDS,
  USER_PAGE_TAB_MAP,
  USER_PAGE_TABS,
  getUserPageTabByRoute,
  type UserPageVisibilityContext,
} from "@/components/user/layout/userTabs.config";
import { isIdentityPageXtdhHidden } from "@/lib/identity-page/switches";
import { CMS_RESERVED_PROFILE_SEGMENTS } from "@/lib/profile-cms/runtime/page-slugs";

jest.mock("@/lib/chain-identity/config", () => ({
  getChainGatewayUrl: () => "https://gateway.example",
}));
jest.mock("@/lib/identity-page/switches", () => ({
  isIdentityPageXtdhHidden: jest.fn(() => false),
  isTransactionsPageOn: jest.fn(() => false),
}));

const xtdhHidden = jest.mocked(isIdentityPageXtdhHidden);
const VISITOR: UserPageVisibilityContext = {
  showWaves: true,
  hasProfileWave: false,
  hideSubscriptions: false,
  isOwnProfile: false,
};
const OWNER: UserPageVisibilityContext = { ...VISITOR, isOwnProfile: true };

const visibleTitles = (ctx: UserPageVisibilityContext) =>
  USER_PAGE_TABS.filter((tab) => tab.isVisible?.(ctx) ?? true).map(
    (tab) => tab.title
  );

describe("the identity page's tabs", () => {
  it("are in the shared order, with xTDH kept before Proxy", () => {
    expect(visibleTitles(OWNER)).toEqual([
      "Identity",
      "Brain",
      "Curation",
      "Wallets",
      "Validators",
      "Collected",
      "Subscriptions",
      "xTDH",
      "Proxy",
      "Control",
      "History",
    ]);
  });

  it("show Validators on every identity's page, to visitors and the owner", () => {
    const tab = USER_PAGE_TAB_MAP[USER_PAGE_TAB_IDS.VALIDATORS];
    expect(tab.route).toBe("validators");
    expect(getUserPageTabByRoute("validators")).toBe(tab);
    expect(visibleTitles(VISITOR)).toContain("Validators");
    expect(visibleTitles(OWNER)).toContain("Validators");
    expect(visibleTitles({ ...VISITOR, showWaves: false })).toContain(
      "Validators"
    );
  });

  it("leave xTDH out when its switch is on, and keep the rest", () => {
    xtdhHidden.mockReturnValue(true);
    const titles = visibleTitles(VISITOR);
    expect(titles).not.toContain("xTDH");
    expect(titles).toContain("Proxy");
    expect(titles).toHaveLength(visibleTitles(OWNER).length);
    xtdhHidden.mockReturnValue(false);
    expect(visibleTitles(VISITOR)).toContain("xTDH");
  });

  it("keep their routes from CMS pages", () => {
    for (const route of ["wallets", "validators", "control", "history"]) {
      expect(CMS_RESERVED_PROFILE_SEGMENTS).toContain(route);
    }
  });
});
