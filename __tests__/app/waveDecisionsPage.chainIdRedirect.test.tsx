jest.mock("next/dist/compiled/server-only", () => ({}), { virtual: true });

import { render, screen } from "@testing-library/react";
import { redirect } from "next/navigation";
import CompetitionsPage from "@/app/waves/[wave]/decisions/page";
import CompetitionPage from "@/app/waves/[wave]/decisions/[decision]/page";
import { fetchWaveContext } from "@/app/waves/waves-page.shared";

jest.mock("next/navigation", () => ({
  redirect: jest.fn(),
}));

jest.mock("@/app/waves/waves-page.shared", () => ({
  fetchWaveContext: jest.fn(),
}));

jest.mock("@/components/competitions/CompetitionRoute", () => ({
  __esModule: true,
  default: () => <div data-testid="competition-route" />,
}));

jest.mock("@/components/waves/ChainWaveIdRedirect", () => ({
  __esModule: true,
  default: ({ chainId }: { readonly chainId: string }) => (
    <div data-testid="chain-wave-id-redirect">{chainId}</div>
  ),
}));

const CHAIN_ID =
  "0x003e385713024eded2c39c1e3876d18acf6a05de935ea5a44215d1b930b77955";
const WAVE_ID = "842962c6-1996-4e1e-816b-033c6b562205";
const DECISION_ID = "5f207393-5418-4a75-8738-e40edb44a94d";

const pages = [
  {
    name: "decisions",
    render: (wave: string, search: Record<string, string> = {}) =>
      CompetitionsPage({
        params: Promise.resolve({ wave }),
        searchParams: Promise.resolve(search),
      }),
    path: (wave: string) => `/waves/${wave}/decisions`,
  },
  {
    name: "decision",
    render: (wave: string, search: Record<string, string> = {}) =>
      CompetitionPage({
        params: Promise.resolve({ wave, decision: DECISION_ID }),
        searchParams: Promise.resolve(search),
      }),
    path: (wave: string) => `/waves/${wave}/decisions/${DECISION_ID}`,
  },
];

describe.each(pages)("the $name page", (page) => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(redirect).mockImplementation(() => {
      throw new Error("NEXT_REDIRECT");
    });
  });

  it("redirects a chain wave id to the wave's own id with the query", async () => {
    (fetchWaveContext as jest.Mock).mockResolvedValue({
      wave: { id: WAVE_ID },
      headers: {},
    });

    await expect(
      page.render(CHAIN_ID, { tab: "votes", drop: "d1" })
    ).rejects.toThrow("NEXT_REDIRECT");

    expect(fetchWaveContext).toHaveBeenCalledWith(CHAIN_ID);
    expect(redirect).toHaveBeenCalledWith(
      `${page.path(WAVE_ID)}?tab=votes&drop=d1`
    );
  });

  it("makes no server request for a wave's own id", async () => {
    render(await page.render(WAVE_ID));

    expect(fetchWaveContext).not.toHaveBeenCalled();
    expect(redirect).not.toHaveBeenCalled();
    expect(screen.getByTestId("competition-route")).toBeInTheDocument();
    expect(
      screen.queryByTestId("chain-wave-id-redirect")
    ).not.toBeInTheDocument();
  });

  it("keeps a native wave, whose id is its chain id, in place", async () => {
    (fetchWaveContext as jest.Mock).mockResolvedValue({
      wave: { id: CHAIN_ID },
      headers: {},
    });

    render(await page.render(CHAIN_ID));

    expect(redirect).not.toHaveBeenCalled();
    expect(screen.getByTestId("competition-route")).toBeInTheDocument();
    expect(
      screen.queryByTestId("chain-wave-id-redirect")
    ).not.toBeInTheDocument();
  });

  it("leaves the redirect to the client when the server lookup fails", async () => {
    (fetchWaveContext as jest.Mock).mockResolvedValue({
      wave: null,
      headers: {},
    });

    render(await page.render(CHAIN_ID));

    expect(redirect).not.toHaveBeenCalled();
    expect(screen.getByTestId("competition-route")).toBeInTheDocument();
    expect(screen.getByTestId("chain-wave-id-redirect")).toHaveTextContent(
      CHAIN_ID
    );
  });
});
