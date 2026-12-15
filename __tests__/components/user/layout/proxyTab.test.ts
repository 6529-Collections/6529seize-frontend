import { getChainGatewayUrl } from "@/lib/chain-identity/config";
import {
  USER_PAGE_TAB_IDS,
  USER_PAGE_TAB_MAP,
  USER_PAGE_TABS,
  getUserPageTabByRoute,
  type UserPageVisibilityContext,
} from "@/components/user/layout/userTabs.config";

jest.mock("@/lib/chain-identity/config", () => ({
  getChainGatewayUrl: jest.fn(),
}));

const gatewayUrl = getChainGatewayUrl as jest.Mock;

const VISITOR: UserPageVisibilityContext = {
  showWaves: true,
  hasProfileWave: false,
  hideSubscriptions: false,
  isOwnProfile: false,
};
const OWNER: UserPageVisibilityContext = { ...VISITOR, isOwnProfile: true };

describe("the Proxy tab", () => {
  const tab = USER_PAGE_TAB_MAP[USER_PAGE_TAB_IDS.PROXY];

  it("is the one proxy tab, labeled Proxy at /{user}/proxy, after Subscriptions", () => {
    expect(tab.title).toBe("Proxy");
    expect(tab.route).toBe("proxy");
    expect(getUserPageTabByRoute("proxy")).toBe(tab);
    expect(getUserPageTabByRoute("proxy-tdh")).toBeUndefined();
    const ids = USER_PAGE_TABS.map((entry) => entry.id);
    expect(ids.indexOf("proxy")).toBe(ids.indexOf("subscriptions") + 1);
  });

  it("shows for every visitor where the build has a chain gateway", () => {
    gatewayUrl.mockReturnValue("https://gateway.example");
    expect(tab.isVisible?.(VISITOR)).toBe(true);
    expect(tab.isVisible?.(OWNER)).toBe(true);
  });

  it("shows only on your own identity where the build has no gateway", () => {
    gatewayUrl.mockReturnValue(null);
    expect(tab.isVisible?.(VISITOR)).toBe(false);
    expect(tab.isVisible?.(OWNER)).toBe(true);
  });
});
