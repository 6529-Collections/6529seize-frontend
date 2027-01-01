import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { setLanguagePreference } from "@/hooks/useLanguagePreference";
import { loadLocaleMessages } from "@/i18n/messages";
import { act, render, waitFor } from "@testing-library/react";
import type { ReactElement } from "react";
import React from "react";
import UserPageHeaderStats from "@/components/user/user-page-header/stats/UserPageHeaderStats";
import { weekdayDateNames } from "@/lib/identity-page/weekdayDate";

jest.mock("@/hooks/useProfileQueryViewer", () => ({
  PENDING_PROFILE_QUERY_VIEWER: "pending",
  useProfileQueryViewer: () => null,
}));

let chainLevel: { level: number; tdh?: string; tdhDay?: number } | null = null;
jest.mock("@/hooks/useHasHydrated", () => ({
  useHasHydrated: () => true,
}));
let chainRead = true;
const refreshDay = jest.fn();
jest.mock("@/components/user/identity-page/useIdentityChain", () => ({
  useChainIdentityOf: () => ({
    refetch: refreshDay,
    data: chainLevel ? { level: chainLevel, principalId: "0x01" } : null,
  }),
  readsChain: () => chainRead,
  walletsOf: (profile: { wallets?: { wallet: string }[] }) =>
    (profile.wallets ?? []).map((entry) => entry.wallet),
}));

jest.mock("@/services/api/common-api", () => ({
  commonApiFetch: ({ endpoint }: { endpoint: string }) =>
    Promise.resolve(
      endpoint.endsWith("/rep/overview")
        ? { total_rep: 20, contributor_count: 497 }
        : { total_cic: 15, contributor_count: 141 }
    ),
}));

function renderStats(ui: ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>{ui}</QueryClientProvider>
  );
}

let observedLevel: unknown;
jest.mock("@/components/user/user-page-header/ProfileLevelScale", () => ({
  __esModule: true,
  default: (props: { observed: unknown }) => {
    const Scale = jest.requireActual(
      "@/components/user/user-page-header/ProfileLevelScale"
    ).default;
    observedLevel = props.observed;
    return <Scale {...props} />;
  },
}));

let statsRowProps: any = null;
let followersModalProps: any = null;

jest.mock("@/components/user/utils/stats/UserStatsRow", () => ({
  __esModule: true,
  default: (props: any) => {
    statsRowProps = props;
    return <div data-testid="stats-row" />;
  },
  UserStatsRowSize: {
    SMALL: "SMALL",
    MEDIUM: "MEDIUM",
  },
}));

jest.mock(
  "@/components/user/followers/UserPageFollowersModal",
  () => (props: any) => {
    followersModalProps = props;
    return <div data-testid="followers-modal" />;
  }
);

describe("UserPageHeaderStats", () => {
  beforeEach(() => {
    statsRowProps = null;
    followersModalProps = null;
    chainLevel = null;
    chainRead = true;
  });

  it.each([
    ["the page asks the chain for a wallet's identity", true, ["0xa1"], true],
    ["the identity has no wallet to ask by", true, [], false],
    ["the page doesn't read the chain", false, ["0xa1"], false],
  ])(
    "holds room for the TDH day from the start only when %s",
    (_, reads, wallets, held) => {
      chainRead = reads;
      renderStats(
        <UserPageHeaderStats
          profile={
            {
              id: "p1",
              handle: "northlight",
              tdh: 91_204_330,
              tdh_rate: 61_420,
              wallets: wallets.map((wallet) => ({ wallet })),
            } as any
          }
          handleOrWallet="northlight"
          followersCount={null}
        />
      );
      // Before the chain answers there is no day yet, only its room.
      expect(statsRowProps.tdhDay).toBeNull();
      if (held) {
        expect(statsRowProps.tdhDayNames).toEqual(weekdayDateNames("en-US"));
      } else {
        expect(statsRowProps.tdhDayNames).toBeUndefined();
      }
    }
  );

  it.each([
    ["the chain's TDH is 6529.io's", "91204330", "Thu 10 Dec"],
    ["the chain's TDH differs from 6529.io's", "91000000", "Thu 10 Dec"],
    ["the chain returns zero", "0", "Thu 10 Dec"],
  ])(
    "uses the chain amount and day together when %s",
    (_, chainTdh, expected) => {
      chainLevel = { level: 134, tdh: chainTdh, tdhDay: 20_797 };
      renderStats(
        <UserPageHeaderStats
          profile={
            {
              id: "p1",
              handle: "northlight",
              tdh: 91_204_330,
              tdh_rate: 61_420,
            } as any
          }
          handleOrWallet="northlight"
          followersCount={null}
        />
      );
      expect(statsRowProps.tdhDay).toBe(expected);
      expect(statsRowProps.tdh).toBe(Number(chainTdh));
      expect(statsRowProps.tdh_rate).toBe(chainTdh === "91204330" ? 61420 : 0);
    }
  );

  it("ignores the new owner's TDH after a wallet changes profiles", () => {
    chainLevel = { level: 7, tdh: "999", tdhDay: 20797 };
    renderStats(
      <UserPageHeaderStats
        profile={
          {
            id: "p1",
            chain_id: "0x02",
            wallets: [{ wallet: "0xa1" }],
            tdh: 17,
          } as any
        }
        handleOrWallet="northlight"
        followersCount={null}
      />
    );
    expect(observedLevel).toBeNull();
    expect(statsRowProps.tdh).toBe(17);
    expect(statsRowProps.tdhDay).toBeNull();
  });

  it("pauses when hidden and backs off while the day is late", () => {
    jest.useFakeTimers({ now: 20798 * 86400000 });
    refreshDay.mockClear();
    const hidden = jest.spyOn(document, "hidden", "get").mockReturnValue(true);
    try {
      chainLevel = { level: 7, tdh: "0", tdhDay: 20797 };
      const { unmount } = renderStats(
        <UserPageHeaderStats
          profile={{ id: "p1", chain_id: "0x01", tdh: 0 } as any}
          handleOrWallet="northlight"
          followersCount={null}
        />
      );
      act(() => {
        jest.advanceTimersByTime(300_000);
      });
      expect(refreshDay).not.toHaveBeenCalled();
      hidden.mockReturnValue(false);
      act(() => {
        document.dispatchEvent(new Event("visibilitychange"));
        jest.advanceTimersByTime(120_000);
      });
      expect(refreshDay).toHaveBeenCalledTimes(2);
      unmount();
    } finally {
      hidden.mockRestore();
      jest.useRealTimers();
    }
  });

  it("immediately refreshes a delayed day without cancelling an active fetch", () => {
    jest.useFakeTimers({ now: 20798 * 86400000 });
    refreshDay.mockClear();
    try {
      chainLevel = { level: 7, tdh: "0", tdhDay: 20797 };
      const { unmount } = renderStats(
        <UserPageHeaderStats
          profile={{ id: "p1", tdh: 0, tdh_rate: 0 } as any}
          handleOrWallet="northlight"
          followersCount={null}
        />
      );
      expect(refreshDay).toHaveBeenCalledTimes(1);
      expect(refreshDay).toHaveBeenCalledWith({ cancelRefetch: false });
      act(() => {
        jest.advanceTimersByTime(59999);
      });
      expect(refreshDay).toHaveBeenCalledTimes(1);
      unmount();
    } finally {
      jest.useRealTimers();
    }
  });

  it("marks the old chain day after UTC midnight until a new observation arrives", () => {
    jest.useFakeTimers({ now: 20798 * 86400000 - 1000 });
    refreshDay.mockClear();
    try {
      chainLevel = { level: 7, tdh: "0", tdhDay: 20797 };
      const profile = {
        id: "p1",
        handle: "northlight",
        tdh: 0,
        tdh_rate: 0,
      } as any;
      const view = () => (
        <UserPageHeaderStats
          profile={profile}
          handleOrWallet="northlight"
          followersCount={null}
        />
      );
      const client = new QueryClient();
      const wrap = () => (
        <QueryClientProvider client={client}>{view()}</QueryClientProvider>
      );
      const { queryByRole, rerender, unmount } = render(wrap());
      expect(queryByRole("status")).toBeEmptyDOMElement();
      act(() => {
        jest.advanceTimersByTime(60000);
      });
      expect(queryByRole("status")?.textContent).toContain(
        "Last updated Thu 10 Dec 2026"
      );
      expect(refreshDay).toHaveBeenCalledTimes(1);
      chainLevel = { level: 7, tdh: "0", tdhDay: 20798 };
      rerender(wrap());
      expect(queryByRole("status")).toBeEmptyDOMElement();
      unmount();
      client.clear();
    } finally {
      jest.useRealTimers();
    }
  });

  it("passes the selected language to counts and dates together", async () => {
    await loadLocaleMessages("fr-FR");
    renderStats(
      <UserPageHeaderStats
        profile={
          {
            id: "profile-1",
            wallets: [{ wallet: "0xa1" }],
          } as React.ComponentProps<typeof UserPageHeaderStats>["profile"]
        }
        handleOrWallet="Bob"
        followersCount={42}
      />
    );
    try {
      act(() => setLanguagePreference("fr-FR"));
      expect(statsRowProps.locale).toBe("fr-FR");
      expect(statsRowProps.tdhDayNames).toEqual(weekdayDateNames("fr-FR"));
      await waitFor(() =>
        expect(statsRowProps.raters).toEqual({ rep: 497, nic: 141 })
      );
    } finally {
      act(() => setLanguagePreference(null));
    }
  });

  it("passes correct props to UserStatsRow and UserPageFollowersModal", async () => {
    const profile: any = {
      id: "profile-1",
      tdh: 10,
      tdh_rate: 3,
      xtdh: 5,
      xtdh_rate: 7,
      rep: 20,
      cic: 15,
    };
    const { getByTestId } = renderStats(
      <UserPageHeaderStats
        profile={profile}
        handleOrWallet="Bob"
        followersCount={4}
      />
    );

    expect(getByTestId("stats-row")).toBeInTheDocument();
    expect(statsRowProps).toEqual(
      expect.objectContaining({
        handle: "bob",
        tdh: 10,
        tdh_rate: 3,
        rep: 20,
        cic: 15,
        followersCount: 4,
        size: "MEDIUM",
      })
    );
    // The header shows no xTDH, though the profile has it.
    expect(statsRowProps).not.toHaveProperty("xtdh");
    expect(statsRowProps).not.toHaveProperty("xtdh_rate");
    expect(typeof statsRowProps.onFollowersClick).toBe("function");

    expect(getByTestId("followers-modal")).toBeInTheDocument();
    expect(followersModalProps).toEqual(
      expect.objectContaining({
        profileId: "profile-1",
        isOpen: false,
      })
    );
    expect(typeof followersModalProps.onClose).toBe("function");
    await waitFor(() =>
      expect(statsRowProps.raters).toEqual({ rep: 497, nic: 141 })
    );
  });

  it("returns null for empty handleOrWallet", () => {
    const profile: any = {
      id: "p1",
      tdh: 1,
      tdh_rate: 0,
      xtdh: 0,
      xtdh_rate: 0,
      rep: 0,
      cic: 0,
    };
    const { container } = renderStats(
      <UserPageHeaderStats
        profile={profile}
        handleOrWallet=""
        followersCount={0}
      />
    );
    expect(container.innerHTML).toBe("");
  });

  it("returns null for unsafe handleOrWallet", () => {
    const profile: any = {
      id: "p1",
      tdh: 1,
      tdh_rate: 0,
      xtdh: 0,
      xtdh_rate: 0,
      rep: 0,
      cic: 0,
    };
    const { container } = renderStats(
      <UserPageHeaderStats
        profile={profile}
        handleOrWallet="<script>"
        followersCount={0}
      />
    );
    expect(container.innerHTML).toBe("");
  });
});
