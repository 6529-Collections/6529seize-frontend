import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import { setTestPublicEnv } from "@/__tests__/helpers/testPublicEnv";
import ChainCatchingUpNotice from "@/components/chain-waves/ChainCatchingUpNotice";

let mockChainWaves = true;
jest.mock("@/hooks/useWavesMovePhase", () => ({
  useChainWavesActive: () => mockChainWaves,
}));
jest.mock("@/config/env", () => {
  const actual = jest.requireActual("@/config/env");
  return {
    ...actual,
    get publicEnv() {
      return {
        ...actual.publicEnv,
        ...(globalThis as { __testPublicEnv?: object }).__testPublicEnv,
      };
    },
  };
});

const fetchMock = globalThis.fetch as jest.Mock;
const BASE = "https://gateway.example.test";
const NOTICE =
  "The 6529 Network connection is catching up. Votes, entries and other wave changes can't be sent until it has caught up. Chat works as usual.";

/** The gateway's answer, as fetch gives it. */
const answer = (status: number, body: unknown) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => body,
});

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
  fetchMock.mockReset();
  mockChainWaves = true;
  setTestPublicEnv({
    NEXT_PUBLIC_FEATURE_CHAIN_IDENTITY: "true",
    NEXT_PUBLIC_CHAIN_GATEWAY_URL: `${BASE}/`,
  });
});

afterEach(() => setTestPublicEnv({}));

describe("ChainCatchingUpNotice", () => {
  it("says the connection is catching up while the node answers 503 that it isn't ready", async () => {
    fetchMock.mockResolvedValue(
      answer(503, {
        read: {},
        data: {
          ready: false,
          notReady:
            "the head is more than 15 slots behind: catching up, or the chain makes no blocks",
        },
      })
    );

    renderNotice();

    const region = screen.getByRole("status", {
      name: "6529 Network connection",
    });
    // The region is there, empty, before the answer, so the notice is
    // announced when it appears.
    expect(region).toBeEmptyDOMElement();
    await waitFor(() => expect(region).toHaveTextContent(NOTICE));
    expect(fetchMock.mock.calls[0][0]).toBe(`${BASE}/v1/status`);
    expect(
      screen.queryByRole("button", { name: /close|hide/i })
    ).not.toBeInTheDocument();
  });

  it("says nothing while the node is ready", async () => {
    fetchMock.mockResolvedValue(
      answer(200, { read: {}, data: { ready: true, ruleVersion: 16 } })
    );

    renderNotice();

    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(
      screen.getByRole("status", { name: "6529 Network connection" })
    ).toBeEmptyDOMElement();
  });

  it.each([
    ["another error", () => fetchMock.mockResolvedValue(answer(500, null))],
    ["no answer", () => fetchMock.mockRejectedValue(new TypeError("offline"))],
  ])("says nothing after %s", async (_case, answerWith) => {
    answerWith();

    renderNotice();

    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(
      screen.queryByTestId("chain-catching-up-notice")
    ).not.toBeInTheDocument();
  });

  it("neither reads nor renders where waves writes don't go to the 6529 Network", async () => {
    mockChainWaves = false;

    renderNotice();

    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });
});
