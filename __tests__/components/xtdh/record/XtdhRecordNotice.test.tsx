import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor } from "@testing-library/react";

import { AuthContext } from "@/components/auth/authContext";
import type { AuthContextType } from "@/components/auth/authTypes";
import XtdhRecordNotice from "@/components/xtdh/record/XtdhRecordNotice";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import type { ApiXTdhStats } from "@/generated/models/ApiXTdhStats";
import { commonApiFetch } from "@/services/api/common-api";

let mockWallet: string | undefined;

jest.mock("@/components/auth/SeizeConnectContext", () => ({
  useSeizeConnectContext: () => ({ address: mockWallet }),
}));

jest.mock("@/hooks/useHasHydrated", () => ({
  useHasHydrated: () => true,
}));

jest.mock("@/services/api/common-api", () => ({
  commonApiFetch: jest.fn(),
}));

jest.mock(
  "@/components/xtdh/record/XtdhRecordDownload",
  () =>
    function MockDownload({
      identity,
      primaryAddress,
    }: {
      readonly identity: string;
      readonly primaryAddress: string;
    }) {
      return (
        <button type="button" data-address={primaryAddress}>
          Download {identity}
        </button>
      );
    }
);

const mockedFetch = commonApiFetch as jest.MockedFunction<
  typeof commonApiFetch
>;

const zeroStats = {
  xtdh: 0,
  xtdh_rate: 0,
  generated_total: 0,
  generation_rate: 0,
  outgoing_total: 0,
  outgoing_rate: 0,
  incoming_total: 0,
  incoming_rate: 0,
} as ApiXTdhStats;

const alice = {
  handle: "alice",
  primary_wallet: "0xabc",
  wallets: [{ wallet: "0xabc" }],
} as unknown as ApiIdentity;

function renderNotice({
  profile = alice,
  connectedProfile = alice as ApiIdentity | null,
  activeProfileProxy = null as unknown,
} = {}) {
  const value = {
    connectedProfile,
    activeProfileProxy,
  } as unknown as AuthContextType;
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <AuthContext.Provider value={value}>
        <XtdhRecordNotice profile={profile} />
      </AuthContext.Provider>
    </QueryClientProvider>
  );
  return client;
}

describe("XtdhRecordNotice", () => {
  beforeEach(() => {
    mockWallet = "0xabc";
    mockedFetch.mockReset();
  });

  it("offers your xTDH record on your own identity page", async () => {
    mockedFetch.mockResolvedValue({ ...zeroStats, generated_total: 12 });
    renderNotice();

    expect(
      await screen.findByRole("region", { name: "Your xTDH record" })
    ).toBeInTheDocument();
    expect(screen.getByText("xTDH is retired.")).toBeInTheDocument();
    expect(
      screen.getByText(
        "Your record lists your xTDH totals, the grants you made and the xTDH on each token you hold."
      )
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Download alice" })
    ).toHaveAttribute("data-address", "0xabc");
    expect(mockedFetch).toHaveBeenCalledWith({ endpoint: "xtdh/stats/alice" });
  });

  it("shows nothing on someone else's identity page", async () => {
    mockedFetch.mockResolvedValue({ ...zeroStats, generated_total: 12 });
    const bob = {
      handle: "bob",
      primary_wallet: "0xdef",
      wallets: [{ wallet: "0xdef" }],
    } as unknown as ApiIdentity;
    renderNotice({ profile: bob });

    await waitFor(() => expect(mockedFetch).not.toHaveBeenCalled());
    expect(screen.queryByTestId("xtdh-record-notice")).not.toBeInTheDocument();
  });

  it("shows nothing while you act as someone's proxy", async () => {
    mockedFetch.mockResolvedValue({ ...zeroStats, generated_total: 12 });
    renderNotice({ activeProfileProxy: { id: "proxy" } });

    await waitFor(() => expect(mockedFetch).not.toHaveBeenCalled());
    expect(screen.queryByTestId("xtdh-record-notice")).not.toBeInTheDocument();
  });

  it.each(["outgoing_total", "incoming_total"])(
    "offers the record when only %s is above zero",
    async (field) => {
      mockedFetch.mockResolvedValue({ ...zeroStats, [field]: 0.5 });
      renderNotice();

      expect(
        await screen.findByTestId("xtdh-record-notice")
      ).toBeInTheDocument();
    }
  );

  it("shows nothing when you have no xTDH", async () => {
    mockedFetch
      .mockResolvedValueOnce(zeroStats)
      .mockResolvedValueOnce({ count: 0 });
    renderNotice();

    await waitFor(() => expect(mockedFetch).toHaveBeenCalledTimes(2));
    expect(screen.queryByTestId("xtdh-record-notice")).not.toBeInTheDocument();
  });

  it("offers a grant history even when all totals are zero", async () => {
    mockedFetch
      .mockResolvedValueOnce(zeroStats)
      .mockResolvedValueOnce({ count: 1 });
    renderNotice();
    expect(await screen.findByTestId("xtdh-record-notice")).toBeInTheDocument();
    expect(mockedFetch).toHaveBeenLastCalledWith({
      endpoint: "xtdh/grants",
      params: { grantor: "alice", page: "1", page_size: "1" },
    });
  });

  it("shows nothing when your xTDH stats can't load", async () => {
    mockedFetch.mockRejectedValue(new Error("Not found"));
    renderNotice();

    await waitFor(() => expect(mockedFetch).toHaveBeenCalledTimes(1));
    expect(screen.queryByTestId("xtdh-record-notice")).not.toBeInTheDocument();
  });

  it("hides again when a later read of your stats fails", async () => {
    mockedFetch.mockResolvedValue({ ...zeroStats, xtdh: 3 });
    const client = renderNotice();
    expect(await screen.findByTestId("xtdh-record-notice")).toBeInTheDocument();

    mockedFetch.mockRejectedValue(new Error("Not found"));
    await act(async () => {
      await client.refetchQueries();
    });

    await waitFor(
      () =>
        expect(
          screen.queryByTestId("xtdh-record-notice")
        ).not.toBeInTheDocument(),
      { timeout: 5_000 }
    );
  });

  it("uses your wallet when you have no profile", async () => {
    mockedFetch.mockResolvedValue({ ...zeroStats, xtdh: 3 });
    const walletIdentity = {
      handle: null,
      primary_wallet: "0xabc",
      wallets: [{ wallet: "0xabc" }],
    } as unknown as ApiIdentity;
    renderNotice({ profile: walletIdentity, connectedProfile: null });

    expect(
      await screen.findByRole("button", { name: "Download 0xabc" })
    ).toBeInTheDocument();
    expect(mockedFetch).toHaveBeenCalledWith({ endpoint: "xtdh/stats/0xabc" });
  });
});
