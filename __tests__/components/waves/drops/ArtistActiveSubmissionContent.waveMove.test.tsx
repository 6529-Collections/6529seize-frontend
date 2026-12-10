import { act, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { WagmiContext } from "wagmi";
import { AuthContext } from "@/components/auth/Auth";
import { WavesMoveScope } from "@/components/waves-move/WavesMoveScope";
import { ArtistActiveSubmissionContent } from "@/components/waves/drops/ArtistActiveSubmissionContent";
import type { ApiProfileMin } from "@/generated/models/ApiProfileMin";
import { writeChainVote } from "@/lib/chain-waves/writers";
import { commonApiPost } from "@/services/api/common-api";
import {
  clearWavesFreeze,
  setWavesFreezeSchedule,
  WAVES_SWITCH_ON_MS,
} from "@/__tests__/helpers/wavesFreeze";

jest.mock("@/config/env", () => {
  const actual = jest.requireActual("@/config/env");
  return {
    ...actual,
    get publicEnv() {
      return {
        ...actual.publicEnv,
        ...(globalThis as { __wavesFreeze?: object }).__wavesFreeze,
      };
    },
  };
});
jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: jest.fn() }),
  usePathname: () => "/test-path",
  useSearchParams: () => new URLSearchParams(),
}));
jest.mock("@/components/auth/SeizeConnectContext", () => ({
  useSeizeConnectContext: () => ({ address: undefined, isSafeWallet: false }),
}));
jest.mock("@/components/drops/view/item/content/media/MediaDisplay", () => ({
  __esModule: true,
  default: () => <span data-testid="media-display" />,
}));
jest.mock("@/services/api/common-api", () => ({ commonApiPost: jest.fn() }));
jest.mock("@/lib/chain-waves/writers", () => ({
  writeChainVote: jest.fn(),
  writeChainPollBallot: jest.fn(),
  writeChainWaveRating: jest.fn(),
}));
jest.mock("wagmi/actions", () => ({
  getAccount: () => ({ address: "0x00000000000000000000000000000000000000aa" }),
}));
// The vote control routes as SingleWaveDropVoteSubmit does (its own tests
// cover the control): the 6529 Network's writer when the writers give one
// where the control renders, else 6529.io's request.
jest.mock("@/components/waves/drop/SingleWaveDropVote", () => {
  const { useChainWavesWriters } = jest.requireActual(
    "@/components/chain-waves/useChainWavesWriters"
  );
  const api = jest.requireMock("@/services/api/common-api");
  return {
    SingleWaveDropVoteSize: { MINI: "MINI" },
    SingleWaveDropVote: ({
      drop,
    }: {
      readonly drop: { readonly id: string };
    }) => {
      const writers = useChainWavesWriters();
      const vote = () =>
        writers
          ? writers.vote({ dropId: drop.id, amount: 5 })
          : api.commonApiPost({
              endpoint: `drops/${drop.id}/ratings`,
              body: { rating: 5, category: "Rep" },
            });
      return (
        <button type="button" onClick={() => void vote()}>
          {`Vote on ${drop.id}`}
        </button>
      );
    },
  };
});

const submission = (dropId: string, wave: object) => ({
  id: dropId,
  imageUrl: `https://example.com/${dropId}.jpg`,
  mediaMimeType: "image/jpeg",
  title: `Artwork ${dropId}`,
  createdAt: 1640995200000,
  drop: {
    id: dropId,
    rating: 0,
    rating_prediction: 0,
    rank: null,
    wave,
  },
});

jest.mock("@/hooks/useUserArtSubmissions", () => ({
  useUserArtSubmissions: jest.fn(() => ({
    submissions: [],
    isLoading: false,
    error: null,
  })),
  useSubmissionDrops: jest.fn(),
}));

const post = jest.mocked(commonApiPost);
const chainVote = jest.mocked(writeChainVote);

const user: ApiProfileMin = {
  id: "artist-1",
  handle: "artist",
  pfp: null,
  level: 1,
  cic: 0,
  rep: 0,
} as ApiProfileMin;

const renderPanel = (around?: {
  readonly wave: object;
  readonly id: string;
}) => {
  const panel = (
    <ArtistActiveSubmissionContent user={user} isOpen onClose={jest.fn()} />
  );
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <WagmiContext.Provider value={{} as never}>
        <AuthContext.Provider
          value={
            {
              activeProfileProxy: null,
              setToast: jest.fn(),
              // Signed in with the wallet getAccount gives.
              connectedProfile: {
                handle: "voter",
                primary_wallet: "0x00000000000000000000000000000000000000aa",
              },
              fetchingProfile: false,
            } as never
          }
        >
          {around ? (
            <WavesMoveScope wave={around.wave} waveId={around.id}>
              {panel}
            </WavesMoveScope>
          ) : (
            panel
          )}
        </AuthContext.Provider>
      </WagmiContext.Provider>
    </QueryClientProvider>
  );
};

const vote = async (dropId: string) => {
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: `Vote on ${dropId}` }));
  });
};

describe("artist panel votes after the switch-on, with the chain flows on", () => {
  beforeEach(() => {
    setWavesFreezeSchedule();
    const env = globalThis as { __wavesFreeze?: object };
    env.__wavesFreeze = {
      ...env.__wavesFreeze,
      NEXT_PUBLIC_FEATURE_CHAIN_WAVES: "true",
      NEXT_PUBLIC_CHAIN_GATEWAY_URL: "https://gateway.example.test",
      NEXT_PUBLIC_CHAIN_NETWORK_ID: `0x${"ab".repeat(32)}`,
    };
    jest.spyOn(Date, "now").mockReturnValue(WAVES_SWITCH_ON_MS + 1);
    post.mockResolvedValue({} as never);
    chainVote.mockResolvedValue("sent");
    const { useSubmissionDrops } = jest.requireMock(
      "@/hooks/useUserArtSubmissions"
    );
    useSubmissionDrops.mockReturnValue({
      submissionsWithDrops: [
        submission("main-stage-entry", {
          id: "main-stage",
          stays_on_site: true,
        }),
        submission("moved-entry", { id: "moved-wave", stays_on_site: false }),
      ],
      isLoading: false,
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.clearAllMocks();
    clearWavesFreeze();
  });

  it("sends a Main Stage vote to 6529.io when the panel opens outside any wave", async () => {
    renderPanel();
    await vote("main-stage-entry");
    expect(post).toHaveBeenCalledWith({
      endpoint: "drops/main-stage-entry/ratings",
      body: { rating: 5, category: "Rep" },
    });
    expect(chainVote).not.toHaveBeenCalled();
  });

  it("sends a Main Stage vote to 6529.io when the panel opens from a moved wave", async () => {
    renderPanel({ id: "moved-wave", wave: { stays_on_site: false } });
    await vote("main-stage-entry");
    expect(post).toHaveBeenCalledWith(
      expect.objectContaining({ endpoint: "drops/main-stage-entry/ratings" })
    );
    expect(chainVote).not.toHaveBeenCalled();
  });

  it("still sends a moved wave's entry vote to the 6529 Network", async () => {
    renderPanel();
    await vote("moved-entry");
    expect(chainVote).toHaveBeenCalledWith(
      {},
      "0x00000000000000000000000000000000000000aa",
      expect.objectContaining({ dropId: "moved-entry", amount: 5n })
    );
    expect(post).not.toHaveBeenCalled();
  });
});
