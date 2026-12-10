import { getChainGatewayUrl } from "@/lib/chain-identity/config";
import {
  USER_PAGE_TAB_IDS,
  USER_PAGE_TAB_MAP,
  getUserPageTabByRoute,
  type UserPageVisibilityContext,
} from "@/components/user/layout/userTabs.config";

jest.mock("@/lib/chain-identity/config", () => ({
  getChainGatewayUrl: jest.fn(),
}));

const gatewayUrl = getChainGatewayUrl as jest.Mock;

const CONTEXT: UserPageVisibilityContext = {
  showWaves: true,
  hasProfileWave: false,
  hideSubscriptions: false,
  isOwnProfile: false,
};

describe("the Proxy TDH tab", () => {
  const tab = USER_PAGE_TAB_MAP[USER_PAGE_TAB_IDS["PROXY-TDH"]];

  it("is labeled Proxy TDH at /{user}/proxy-tdh", () => {
    expect(tab.title).toBe("Proxy TDH");
    expect(tab.route).toBe("proxy-tdh");
    expect(tab.badge).toBeUndefined();
    expect(getUserPageTabByRoute("proxy-tdh")).toBe(tab);
  });

  it("shows for every visitor where the build has a chain gateway", () => {
    gatewayUrl.mockReturnValue("https://gateway.example");
    expect(tab.isVisible?.(CONTEXT)).toBe(true);
  });

  it("hides where the build has no chain gateway", () => {
    gatewayUrl.mockReturnValue(null);
    expect(tab.isVisible?.(CONTEXT)).toBe(false);
  });
});
