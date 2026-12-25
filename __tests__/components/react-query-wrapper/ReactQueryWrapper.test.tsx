import { useContext } from "react";
import { render, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import ReactQueryWrapper, {
  ReactQueryWrapperContext,
  QueryKey,
} from "@/components/react-query-wrapper/ReactQueryWrapper";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";

jest.mock("@/helpers/Helpers", () => ({
  ...jest.requireActual("../../../helpers/Helpers"),
  wait: jest.fn(() => Promise.resolve()),
}));

const wait = require("@/helpers/Helpers").wait as jest.Mock;

type ContextType = {
  onProfileCICModify: (params: {
    targetProfiles: readonly ApiIdentity[];
    connectedProfile: ApiIdentity | null;
    profileProxy: null;
    rater: string | null;
  }) => Promise<void>;
  onProfileRepModify: (params: {
    targetProfiles: readonly ApiIdentity[];
    connectedProfile: ApiIdentity | null;
    profileProxy: null;
  }) => Promise<void>;
  setProfile: (profile: any) => void;
  setWaveDrops: (params: { waveDrops: any; waveId: string }) => void;
  waitAndInvalidateDrops: () => Promise<void>;
  onWaveFollowChange: (params: { waveId: string; following: boolean }) => void;
  invalidateAll: () => void;
  setProfileProxy: (proxy: any) => void;
  onProfileProxyModify: (params: {
    profileProxyId: string;
    createdByHandle: string;
    grantedToHandle: string;
  }) => void;
  setWave: (wave: any) => void;
  setWavesOverviewPage: (waves: any[]) => void;
  onIdentityFollowChange: () => void;
  onGroupCreate: () => void;
  onGroupRemoved: (params: { groupId: string }) => void;
  onGroupChanged: (params: { groupId: string }) => void;
  onIdentityBulkRate: () => void;
  invalidateNotifications: () => void;
  invalidateAuthSensitiveQueries: () => void;
};

const createTestSetup = () => {
  const client = new QueryClient();
  jest.spyOn(client, "invalidateQueries");
  jest.spyOn(client, "resetQueries");
  jest.spyOn(client, "setQueryData");
  let ctx: ContextType;
  function Child() {
    ctx = useContext(ReactQueryWrapperContext) as ContextType;
    return null;
  }
  const renderResult = render(
    <QueryClientProvider client={client}>
      <ReactQueryWrapper>
        <Child />
      </ReactQueryWrapper>
    </QueryClientProvider>
  );
  return { client, ctx: ctx!, renderResult };
};

describe("ReactQueryWrapper context", () => {
  it("refreshes REP credit and resets only REP lists if the chunk is unavailable", async () => {
    const helper = "@/components/react-query-wrapper/utils/refreshProfileRatingLists";
    jest.doMock(helper, () => {
      throw new Error("Chunk unavailable");
    });
    try {
      const { client, ctx } = createTestSetup();
      const rep = [QueryKey.PROFILE_RATING_LIST, { matter: "REP" }];
      const nic = [QueryKey.PROFILE_RATING_LIST, { matter: "NIC" }];
      const credit = [QueryKey.PROFILE_REP_RATINGS, { rater: "viewer" }];
      for (const key of [rep, nic, credit]) client.setQueryData(key, 42);

      await act(async () => {
        await ctx.onProfileRepModify({
          targetProfiles: [{ handle: "alice" } as ApiIdentity],
          connectedProfile: null,
          profileProxy: null,
        });
      });

      expect(client.getQueryData(rep)).toBeUndefined();
      expect(client.getQueryData(nic)).toBe(42);
      expect(client.getQueryState(credit)?.isInvalidated).toBe(true);
    } finally {
      jest.dontMock(helper);
    }
  });

  it("refreshes NIC lists and shared credit once for a multi-recipient batch", async () => {
    const { client, ctx } = createTestSetup();
    const keys = ["alice", "bob"].map((handle) => [
      QueryKey.PROFILE_RATER_CIC_STATE,
      { handle, rater: "viewer" },
    ]);
    keys.forEach((key) =>
      client.setQueryData(key, { cic_ratings_left_to_give_by_rater: 80 })
    );
    await act(async () => {
      await ctx.onProfileCICModify({
        targetProfiles: ["alice", "bob"].map(
          (handle) => ({ handle, wallets: [] }) as unknown as ApiIdentity
        ),
        connectedProfile: { handle: "viewer" } as ApiIdentity,
        profileProxy: null,
        rater: "viewer",
      });
    });
    keys.forEach((key) =>
      expect(client.getQueryState(key)?.isInvalidated).toBe(true)
    );
    expect(client.resetQueries).toHaveBeenCalledTimes(1);
    expect(client.resetQueries).toHaveBeenCalledWith({
      predicate: expect.any(Function),
      queryKey: [
        QueryKey.PROFILE_RATING_LIST,
        { matter: "NIC", direction: "given" },
      ],
    });
    const sharedCreditRefreshes = jest
      .mocked(client.invalidateQueries)
      .mock.calls.filter(
        ([filters]) =>
          filters?.queryKey?.[0] === QueryKey.PROFILE_RATER_CIC_STATE
      );
    expect(sharedCreditRefreshes).toHaveLength(1);
  });

  it("invalidates shared REP credit across recipients, including a target without a handle", async () => {
    const { client, ctx } = createTestSetup();
    const key = [
      QueryKey.PROFILE_REP_RATINGS,
      { handleOrWallet: "0xabc", rater: "viewer" },
    ];
    const otherRecipientKey = [
      QueryKey.PROFILE_REP_RATINGS,
      { handleOrWallet: "other-recipient", rater: "viewer" },
    ];
    client.setQueryData(key, { rep_rates_left_for_rater: 80 });
    client.setQueryData(otherRecipientKey, { rep_rates_left_for_rater: 80 });
    await act(async () => {
      await ctx.onProfileRepModify({
        targetProfiles: [{ handle: null, query: "0xAbC" } as ApiIdentity],
        connectedProfile: { handle: "viewer" } as ApiIdentity,
        profileProxy: null,
      });
    });
    expect(client.getQueryState(key)?.isInvalidated).toBe(true);
    expect(client.getQueryState(otherRecipientKey)?.isInvalidated).toBe(true);
    expect(client.resetQueries).toHaveBeenCalledWith({
      predicate: expect.any(Function),
      queryKey: [
        QueryKey.PROFILE_RATING_LIST,
        { matter: "REP", direction: "given" },
      ],
    });
    expect(client.invalidateQueries).toHaveBeenCalledWith({
      queryKey: [
        QueryKey.PROFILE_RATING_LIST,
        { matter: "REP", direction: "received" },
      ],
      predicate: expect.any(Function),
    });
    expect(client.invalidateQueries).toHaveBeenCalledWith({
      queryKey: [QueryKey.GLOBAL_REP_CATEGORY_OVERVIEW],
    });
    expect(client.invalidateQueries).toHaveBeenCalledWith({
      queryKey: [QueryKey.PROFILE_REP_CATEGORY_CONTRIBUTORS],
    });
    expect(client.invalidateQueries).toHaveBeenCalledWith({
      queryKey: ["REP_CONTRIBUTORS"],
    });
  });

  it("sets profile data in query cache", () => {
    const { client, ctx } = createTestSetup();
    const profile = {
      handle: "Alice",
      wallets: [{ wallet: "0x1", display: "Alice" }],
    } as any;
    act(() => ctx.setProfile(profile));
    expect(client.getQueryData([QueryKey.PROFILE, "alice"])).toEqual(profile);
    expect(client.getQueryData([QueryKey.PROFILE, "0x1"])).toEqual(profile);
  });

  it("waits then invalidates drops", async () => {
    const { client, ctx } = createTestSetup();
    await act(async () => {
      await ctx.waitAndInvalidateDrops();
    });
    expect(wait).toHaveBeenCalledWith(500);
    expect((client.invalidateQueries as jest.Mock).mock.calls[0][0]).toEqual({
      queryKey: [QueryKey.DROPS],
    });
  });

  it("onIdentityFollowChange invalidates related queries", () => {
    const { client, ctx } = createTestSetup();
    act(() => ctx.onIdentityFollowChange());
    expect(client.invalidateQueries).toHaveBeenCalledWith({
      queryKey: [QueryKey.IDENTITY_FOLLOWING],
    });
    expect(client.invalidateQueries).toHaveBeenCalledWith({
      queryKey: [QueryKey.IDENTITY_FOLLOWING_ACTIONS],
    });
    expect(client.invalidateQueries).toHaveBeenCalledWith({
      queryKey: [QueryKey.IDENTITY_FOLLOWERS],
    });
    expect(client.invalidateQueries).toHaveBeenCalledWith({
      queryKey: [QueryKey.IDENTITY_NOTIFICATIONS],
    });
  });

  it("onGroupCreate invalidates groups list", () => {
    const { client, ctx } = createTestSetup();
    act(() => ctx.onGroupCreate());
    expect(client.invalidateQueries).toHaveBeenCalledWith({
      queryKey: [QueryKey.GROUPS],
    });
  });

  it("onGroupRemoved invalidates all group queries", () => {
    const { client, ctx } = createTestSetup();
    act(() => ctx.onGroupRemoved({ groupId: "1" }));
    expect(client.invalidateQueries).toHaveBeenCalledWith({
      queryKey: [QueryKey.GROUPS],
    });
    expect(client.invalidateQueries).toHaveBeenCalledWith({
      queryKey: [QueryKey.GROUP, "1"],
    });
    expect(client.invalidateQueries).toHaveBeenCalledWith({
      queryKey: [QueryKey.PROFILE_LOGS, { groupId: "1" }],
    });
    expect(client.invalidateQueries).toHaveBeenCalledWith({
      queryKey: [QueryKey.COMMUNITY_MEMBERS_TOP, { groupId: "1" }],
    });
  });

  it("onGroupChanged invalidates all group queries", () => {
    const { client, ctx } = createTestSetup();
    act(() => ctx.onGroupChanged({ groupId: "2" }));
    expect(client.invalidateQueries).toHaveBeenCalledWith({
      queryKey: [QueryKey.GROUPS],
    });
    expect(client.invalidateQueries).toHaveBeenCalledWith({
      queryKey: [QueryKey.GROUP, "2"],
    });
    expect(client.invalidateQueries).toHaveBeenCalledWith({
      queryKey: [QueryKey.PROFILE_LOGS, { groupId: "2" }],
    });
    expect(client.invalidateQueries).toHaveBeenCalledWith({
      queryKey: [QueryKey.COMMUNITY_MEMBERS_TOP, { groupId: "2" }],
    });
  });

  it("onIdentityBulkRate invalidates all related queries", () => {
    const { client, ctx } = createTestSetup();
    act(() => ctx.onIdentityBulkRate());
    expect(client.invalidateQueries).toHaveBeenCalledWith({
      queryKey: [QueryKey.PROFILE_LOGS],
    });
    expect(client.invalidateQueries).toHaveBeenCalledWith({
      queryKey: [QueryKey.PROFILE_RATERS],
    });
    expect(client.invalidateQueries).toHaveBeenCalledWith({
      queryKey: [QueryKey.PROFILE_RATER_CIC_STATE],
    });
    expect(client.invalidateQueries).toHaveBeenCalledWith({
      queryKey: [QueryKey.IDENTITY_AVAILABLE_CREDIT],
    });
    expect(client.invalidateQueries).toHaveBeenCalledWith({
      queryKey: [QueryKey.PROFILE_PROFILE_PROXIES],
    });
    expect(client.invalidateQueries).toHaveBeenCalledWith({
      queryKey: [QueryKey.PROFILE_PROXY],
    });
    expect(client.invalidateQueries).toHaveBeenCalledWith({
      queryKey: [QueryKey.PROFILE_REP_RATINGS],
    });
    expect(client.invalidateQueries).toHaveBeenCalledWith({
      queryKey: [QueryKey.COMMUNITY_MEMBERS_TOP],
    });
    expect(client.invalidateQueries).toHaveBeenCalledWith({
      queryKey: [QueryKey.GROUP],
    });
    expect(client.invalidateQueries).toHaveBeenCalledWith({
      queryKey: [QueryKey.GROUPS],
    });
  });

  it("invalidateNotifications leaves other connected accounts cached", () => {
    const { client, ctx } = createTestSetup();
    act(() => ctx.invalidateNotifications());
    expect(client.invalidateQueries).toHaveBeenCalledWith({
      queryKey: [QueryKey.IDENTITY_NOTIFICATIONS],
    });
    expect(client.invalidateQueries).not.toHaveBeenCalledWith({
      queryKey: [QueryKey.CONNECTED_ACCOUNT_UNREAD_NOTIFICATIONS],
    });
    expect(client.invalidateQueries).toHaveBeenCalledWith({
      queryKey: [QueryKey.WAVES_V2],
    });
  });
});

it("sets initial wave drops only when cache empty", () => {
  const { client, ctx } = createTestSetup();
  const feed = { drops: ["d1"] } as any;
  act(() => ctx.setWaveDrops({ waveDrops: feed, waveId: "w1" }));
  expect(
    client.getQueryData([
      QueryKey.DROPS,
      { waveId: "w1", limit: 50, dropId: null },
    ])
  ).toEqual({ pages: [feed], pageParams: [undefined] });
  // second call should not overwrite
  const other = { drops: ["d2"] } as any;
  act(() => ctx.setWaveDrops({ waveDrops: other, waveId: "w1" }));
  expect(
    client.getQueryData([
      QueryKey.DROPS,
      { waveId: "w1", limit: 50, dropId: null },
    ])
  ).toEqual({ pages: [feed], pageParams: [undefined] });
});

it("sets initial waves overview page only once", () => {
  const { client, ctx } = createTestSetup();
  const waves = [{ id: "w1" }] as any;
  act(() => ctx.setWavesOverviewPage(waves));
  const key = [
    QueryKey.WAVES_OVERVIEW,
    {
      limit: 20,
      type: "RECENTLY_DROPPED_TO",
      only_waves_followed_by_authenticated_user: true,
    },
  ];
  expect(client.getQueryData(key)).toEqual({
    pages: [waves],
    pageParams: [undefined],
  });
  expect(client.getQueryData([QueryKey.WAVE, { wave_id: "w1" }])).toEqual(
    waves[0]
  );
  const other = [{ id: "w2" }] as any;
  act(() => ctx.setWavesOverviewPage(other));
  expect(client.getQueryData(key)).toEqual({
    pages: [waves],
    pageParams: [undefined],
  });
  expect(client.getQueryData([QueryKey.WAVE, { wave_id: "w2" }])).toEqual(
    other[0]
  );
});

test("wave follow change toggles and invalidates", () => {
  jest.useFakeTimers();
  const toggle = require("@/components/react-query-wrapper/utils/toggleWaveFollowing");
  jest.spyOn(toggle, "toggleWaveFollowing").mockResolvedValue(undefined);
  const { client, ctx } = createTestSetup();
  act(() => ctx.onWaveFollowChange({ waveId: "w1", following: true }));
  expect(toggle.toggleWaveFollowing).toHaveBeenCalledWith({
    waveId: "w1",
    following: true,
    queryClient: client,
  });
  jest.runAllTimers();
  expect(client.invalidateQueries).toHaveBeenCalledWith({
    queryKey: [QueryKey.WAVES_OVERVIEW],
  });
  jest.useRealTimers();
});

it("invalidateAll calls queryClient.invalidateQueries with no args", () => {
  const { client, ctx } = createTestSetup();
  jest.spyOn(client, "removeQueries");
  act(() => ctx.invalidateAll());
  expect(client.removeQueries).toHaveBeenCalledWith({
    queryKey: [QueryKey.WAVE],
  });
  expect(client.invalidateQueries).toHaveBeenCalledWith();
});

it("invalidates auth-sensitive queries without clearing unrelated cache", () => {
  const { client, ctx } = createTestSetup();
  jest.spyOn(client, "removeQueries");
  client.setQueryData([QueryKey.PROFILE, "alice"], { handle: "alice" });
  client.setQueryData([QueryKey.WAVES_V2, { viewer_identity: "0x1" }], []);
  client.setQueryData([QueryKey.WAVES_PUBLIC, { name: "memes" }], []);
  client.setQueryData(
    [QueryKey.OFFICIAL_WAVES, { viewer_identity: "0x1" }],
    []
  );
  client.setQueryData([QueryKey.TDH_RULES], { total: 1 });
  const curationsKey = [QueryKey.COMMUNITY_CURATIONS_DROPS, { limit: 20 }];
  client.setQueryData(curationsKey, {
    pages: [
      {
        data: [
          { id: "drop-1", context_profile_context: { reaction: ":wave:" } },
        ],
      },
    ],
    pageParams: [1],
  });

  act(() => ctx.invalidateAuthSensitiveQueries());

  expect(client.removeQueries).toHaveBeenCalledWith({
    queryKey: [QueryKey.DROPS],
  });
  expect(client.removeQueries).toHaveBeenCalledWith({
    queryKey: [QueryKey.DROP],
  });
  expect(client.removeQueries).toHaveBeenCalledWith({
    queryKey: [QueryKey.COMMUNITY_CURATIONS_DROPS],
  });
  expect(client.getQueryData(curationsKey)).toBeUndefined();
  expect(client.getQueryData([QueryKey.TDH_RULES])).toEqual({
    total: 1,
  });

  expect(client.invalidateQueries).toHaveBeenCalledWith({
    predicate: expect.any(Function),
  });
  const { predicate } = (client.invalidateQueries as jest.Mock).mock.calls.at(
    -1
  )![0] as {
    predicate: (query: { queryKey: readonly unknown[] }) => boolean;
  };
  expect(predicate({ queryKey: [QueryKey.PROFILE, "alice"] })).toBe(true);
  expect(predicate({ queryKey: curationsKey })).toBe(true);
  expect(
    predicate({ queryKey: [QueryKey.WAVES_V2, { viewer_identity: "0x1" }] })
  ).toBe(true);
  expect(
    predicate({ queryKey: [QueryKey.WAVES_PUBLIC, { name: "memes" }] })
  ).toBe(true);
  expect(
    predicate({
      queryKey: [QueryKey.OFFICIAL_WAVES, { viewer_identity: "0x1" }],
    })
  ).toBe(true);
  expect(predicate({ queryKey: [QueryKey.TDH_RULES] })).toBe(false);
});

it("sets profile proxy and invalidates on modify", () => {
  const { client, ctx } = createTestSetup();
  const proxy = { id: "p1" } as any;
  act(() => ctx.setProfileProxy(proxy));
  expect(client.setQueryData).toHaveBeenCalledWith(
    [QueryKey.PROFILE_PROXY, { id: "p1" }],
    proxy
  );
  act(() =>
    ctx.onProfileProxyModify({
      profileProxyId: "p1",
      createdByHandle: "a",
      grantedToHandle: "b",
    })
  );
  expect(client.invalidateQueries).toHaveBeenCalledWith({
    queryKey: [QueryKey.PROFILE_PROXY, { id: "p1" }],
  });
  expect(client.invalidateQueries).toHaveBeenCalledWith({
    queryKey: [QueryKey.PROFILE_PROFILE_PROXIES],
  });
});

it("sets wave data in cache", () => {
  const { client, ctx } = createTestSetup();
  const wave = { id: "w123" } as any;
  act(() => ctx.setWave(wave));
  expect(client.getQueryData([QueryKey.WAVE, { wave_id: "w123" }])).toEqual(
    wave
  );
});
