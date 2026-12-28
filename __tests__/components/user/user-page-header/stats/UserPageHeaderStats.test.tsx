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
jest.mock("@/components/user/identity-page/useIdentityChain", () => ({
  useChainIdentityOf: () => ({
    data: chainLevel ? { level: chainLevel } : null,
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
    ["the chain's TDH differs from 6529.io's", "91000000", null],
  ])("names the chain's TDH day only when %s", (_, chainTdh, expected) => {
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
