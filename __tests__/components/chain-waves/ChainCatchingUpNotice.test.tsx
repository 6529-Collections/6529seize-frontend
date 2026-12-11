import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import ChainCatchingUpNotice from "@/components/chain-waves/ChainCatchingUpNotice";
import { chainGateway } from "@/lib/chain-identity/gateway";

let mockChainWaves = true;
jest.mock("@/hooks/useWavesMovePhase", () => ({
  useChainWavesActive: () => mockChainWaves,
}));
jest.mock("@/lib/chain-identity/gateway", () => ({
  ...jest.requireActual("@/lib/chain-identity/gateway"),
  chainGateway: { getStatus: jest.fn() },
}));

const getStatus = chainGateway.getStatus as jest.Mock;

const NOTICE =
  "The 6529 Network connection is catching up. Votes, entries and other wave changes wait until it's back. Chat works as usual.";

function renderNotice() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <ChainCatchingUpNotice />
    </QueryClientProvider>
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  mockChainWaves = true;
});

describe("ChainCatchingUpNotice", () => {
  it("says the connection is catching up while the gateway isn't ready", async () => {
    getStatus.mockResolvedValue({ ready: false, ruleVersion: 16 });

    renderNotice();

    const notice = await screen.findByRole("status", {
      name: "6529 Network connection",
    });
    expect(notice).toHaveTextContent(NOTICE);
    expect(
      screen.queryByRole("button", { name: /close|hide/i })
    ).not.toBeInTheDocument();
  });

  it("says nothing while the gateway is ready", async () => {
    getStatus.mockResolvedValue({ ready: true, ruleVersion: 16 });

    renderNotice();

    await waitFor(() => expect(getStatus).toHaveBeenCalled());
    expect(
      screen.queryByTestId("chain-catching-up-notice")
    ).not.toBeInTheDocument();
  });

  it("says nothing when the status can't be read", async () => {
    getStatus.mockRejectedValue(new Error("status unavailable"));

    renderNotice();

    await waitFor(() => expect(getStatus).toHaveBeenCalled());
    expect(
      screen.queryByTestId("chain-catching-up-notice")
    ).not.toBeInTheDocument();
  });

  it("neither reads nor shows where waves writes don't go to the 6529 Network", async () => {
    mockChainWaves = false;
    getStatus.mockResolvedValue({ ready: false });

    renderNotice();

    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(getStatus).not.toHaveBeenCalled();
    expect(
      screen.queryByTestId("chain-catching-up-notice")
    ).not.toBeInTheDocument();
  });
});
