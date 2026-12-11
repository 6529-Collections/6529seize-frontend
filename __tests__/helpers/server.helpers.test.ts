import {
  getInitialRatersParams,
  getUserProfile,
  getUserProfileActivityLogs,
  userPageNeedsRedirect,
} from "@/helpers/server.helpers";
import { commonApiFetch } from "@/services/api/common-api";

afterEach(() => jest.clearAllMocks());

jest.mock("@/services/api/common-api");

const mockedFetch = commonApiFetch as jest.Mock;

describe("server.helpers", () => {
  it("getUserProfile calls api", async () => {
    mockedFetch.mockResolvedValue({ handle: "a" });
    await getUserProfile({ user: "bob", headers: { h: "1" } });
    expect(mockedFetch).toHaveBeenCalledWith({
      endpoint: "identities/bob",
      headers: { h: "1" },
      errorMode: "structured",
    });
  });

  it("userPageNeedsRedirect returns redirect when handle differs", () => {
    const res = userPageNeedsRedirect({
      profile: { handle: "Alice" },
      req: { query: { user: "bob", x: "1" } },
      subroute: "page",
    } as any);
    expect(res!.redirect.destination).toBe("/Alice/page?x=1");
  });

  it.each([null, "brain", "collected"])(
    "userPageNeedsRedirect sends a chain identity id to the handle (tab %s)",
    (subroute) => {
      const chainId =
        "0xcc935c4b04350fc90545fd16311c578ed394e14dd839f9937c71ab6576f93490";
      const res = userPageNeedsRedirect({
        profile: { handle: "GelatoGenesis" },
        req: { query: { user: chainId, drop: "d1" } },
        subroute,
      } as any);
      const path = subroute ? `/GelatoGenesis/${subroute}` : "/GelatoGenesis";
      expect(res!.redirect.destination).toBe(`${path}?drop=d1`);
    }
  );

  it("userPageNeedsRedirect keeps an identity without a handle on its URL", () => {
    const res = userPageNeedsRedirect({
      profile: { handle: null },
      req: {
        query: {
          user: "0xcc935c4b04350fc90545fd16311c578ed394e14dd839f9937c71ab6576f93490",
        },
      },
      subroute: null,
    } as any);
    expect(res).toBeNull();
  });

  it("getUserProfileActivityLogs returns fallback on error", async () => {
    mockedFetch.mockRejectedValue(new Error("fail"));
    const data = await getUserProfileActivityLogs({
      headers: {},
      params: {} as any,
    });
    expect(data.count).toBe(0);
  });

  it("getInitialRatersParams creates params", () => {
    const p = getInitialRatersParams({
      handleOrWallet: "h",
      given: true,
      matter: "REP" as any,
    });
    expect(p.handleOrWallet).toBe("h");
    expect(p.given).toBe(true);
  });
});
