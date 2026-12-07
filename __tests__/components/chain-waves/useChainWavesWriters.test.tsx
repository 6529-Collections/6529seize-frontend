import { renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { WagmiContext } from "wagmi";
import { useChainWavesWriters } from "@/components/chain-waves/useChainWavesWriters";
import { WavesMoveScope } from "@/components/waves-move/WavesMoveScope";
import {
  writeChainPollBallot,
  writeChainVote,
  writeChainWaveRating,
} from "@/lib/chain-waves/writers";

const mockSetToast = jest.fn();
const WALLET = "0x00000000000000000000000000000000000000aa";

jest.mock("@/components/auth/Auth", () => ({
  useAuth: () => ({ activeProfileProxy: null, setToast: mockSetToast }),
}));
jest.mock("@/hooks/useWavesMovePhase", () => ({
  useChainWavesActive: () => true,
}));
jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: () => "en-US",
}));
jest.mock("wagmi/actions", () => ({
  getAccount: () => ({ address: "0x00000000000000000000000000000000000000aa" }),
}));
jest.mock("@/lib/chain-waves/writers", () => ({
  writeChainVote: jest.fn(),
  writeChainPollBallot: jest.fn(),
  writeChainWaveRating: jest.fn(),
}));
const mockProgress = {
  stage: jest.fn(),
  done: jest.fn(),
  unchanged: jest.fn(),
  stop: jest.fn(),
};
const mockStartProgress = jest.fn(
  (_locale: string, _write: string) => mockProgress
);
jest.mock("@/components/chain-waves/chainWriteProgress", () => ({
  startChainWriteProgress: (locale: string, write: string) =>
    mockStartProgress(locale, write),
}));

const wrapper = ({ children }: { readonly children: ReactNode }) => (
  <WagmiContext.Provider value={{} as never}>{children}</WagmiContext.Provider>
);

const FEE_LINE =
  "This change's fee, at most 0.4125 $fake6529, is more than this browser's key signs on its own. Check your wallet.";

/** A writer whose session key's fee was above its cap. */
const aboveCap = async (
  _config: unknown,
  _wallet: unknown,
  input: { readonly onWalletFee?: (maxFee: bigint) => void }
) => {
  input.onWalletFee?.(412_500_000_000_000_000n);
};

beforeEach(() => jest.clearAllMocks());

it("says the fee before the wallet signs a vote, a ballot or wave REP in place of the key", async () => {
  (writeChainVote as jest.Mock).mockImplementation(aboveCap);
  (writeChainPollBallot as jest.Mock).mockImplementation(aboveCap);
  (writeChainWaveRating as jest.Mock).mockImplementation(aboveCap);
  const { result } = renderHook(() => useChainWavesWriters(), { wrapper });
  await result.current?.vote({ dropId: "d1", amount: 3 });
  await result.current?.pollBallot({ pollId: "p1", optionNumbers: [1] });
  await result.current?.waveRating({
    waveId: "w1",
    category: "Art",
    amount: 2,
  });
  expect(mockSetToast).toHaveBeenCalledTimes(3);
  expect(mockSetToast).toHaveBeenCalledWith({
    message: FEE_LINE,
    type: "warning",
  });
  expect(writeChainVote).toHaveBeenCalledWith(
    {},
    WALLET,
    expect.objectContaining({ dropId: "d1", amount: 3n })
  );
});

it("says nothing extra when the key or the wallet signs as usual", async () => {
  (writeChainVote as jest.Mock).mockResolvedValue("sent");
  const { result } = renderHook(() => useChainWavesWriters(), { wrapper });
  await result.current?.vote({ dropId: "d1", amount: 3 });
  expect(mockSetToast).not.toHaveBeenCalled();
});

it("follows a vote with its progress toast: its stages, then in or already the vote", async () => {
  (writeChainVote as jest.Mock).mockImplementation(
    async (
      _config: unknown,
      _wallet: unknown,
      input: { readonly onStage?: (stage: string) => void }
    ) => {
      input.onStage?.("wallet");
      input.onStage?.("sending");
      return "sent";
    }
  );
  const { result } = renderHook(() => useChainWavesWriters(), { wrapper });
  await expect(result.current?.vote({ dropId: "d1", amount: 3 })).resolves.toBe(
    "sent"
  );
  expect(mockStartProgress).toHaveBeenCalledWith("en-US", "vote");
  expect(mockProgress.stage.mock.calls).toEqual([["wallet"], ["sending"]]);
  expect(mockProgress.done).toHaveBeenCalledWith(3);

  (writeChainVote as jest.Mock).mockResolvedValue("unchanged");
  await expect(result.current?.vote({ dropId: "d1", amount: 3 })).resolves.toBe(
    "unchanged"
  );
  expect(mockProgress.unchanged).toHaveBeenCalledWith("d1", 3);
  expect(mockProgress.done).toHaveBeenCalledTimes(1);
  expect(mockProgress.stop).not.toHaveBeenCalled();
});

it("keeps a vote that went in as in when its toast fails, and takes the last line away", async () => {
  (writeChainVote as jest.Mock).mockResolvedValue("sent");
  mockProgress.done.mockImplementationOnce(() => {
    throw new Error("toast");
  });
  const { result } = renderHook(() => useChainWavesWriters(), { wrapper });
  await expect(result.current?.vote({ dropId: "d1", amount: 3 })).resolves.toBe(
    "sent"
  );
  // No "Sending" line stays up without its done.
  expect(mockProgress.stop).toHaveBeenCalledTimes(1);
});

it("sends a write whose step fails to show", async () => {
  (writeChainVote as jest.Mock).mockImplementationOnce(
    async (
      _config: unknown,
      _wallet: unknown,
      input: { readonly onStage?: (stage: string) => void }
    ) => {
      input.onStage?.("wallet");
      input.onStage?.("sending");
      return "sent";
    }
  );
  mockProgress.stage.mockImplementation(() => {
    throw new Error("toast");
  });
  try {
    const { result } = renderHook(() => useChainWavesWriters(), { wrapper });
    await expect(
      result.current?.vote({ dropId: "d1", amount: 3 })
    ).resolves.toBe("sent");
    // Each step was tried; none stopped the write.
    expect(mockProgress.stage.mock.calls).toEqual([["wallet"], ["sending"]]);
  } finally {
    mockProgress.stage.mockReset();
  }
});

it("follows a ballot and wave REP with the same toast, named for each", async () => {
  const staged = async (
    _config: unknown,
    _wallet: unknown,
    input: { readonly onStage?: (stage: string) => void }
  ) => {
    input.onStage?.("wallet");
    input.onStage?.("sending");
  };
  (writeChainPollBallot as jest.Mock).mockImplementation(staged);
  (writeChainWaveRating as jest.Mock).mockImplementation(staged);
  const { result } = renderHook(() => useChainWavesWriters(), { wrapper });
  await result.current?.pollBallot({ pollId: "p1", optionNumbers: [1] });
  await result.current?.waveRating({
    waveId: "w1",
    category: "Art",
    amount: 2,
  });
  expect(mockStartProgress.mock.calls).toEqual([
    ["en-US", "ballot"],
    ["en-US", "rating"],
  ]);
  expect(mockProgress.stage.mock.calls).toEqual([
    ["wallet"],
    ["sending"],
    ["wallet"],
    ["sending"],
  ]);
  expect(mockProgress.done).toHaveBeenCalledTimes(2);
});

it("stops the progress toast when a ballot fails, and passes the failure on", async () => {
  (writeChainPollBallot as jest.Mock).mockRejectedValue(new Error("refused"));
  const { result } = renderHook(() => useChainWavesWriters(), { wrapper });
  await expect(
    result.current?.pollBallot({ pollId: "p1", optionNumbers: [1] })
  ).rejects.toThrow("refused");
  expect(mockProgress.stop).toHaveBeenCalledTimes(1);
  expect(mockProgress.done).not.toHaveBeenCalled();
});

it("stops the progress toast when a vote fails, and passes the failure on", async () => {
  (writeChainVote as jest.Mock).mockRejectedValue(new Error("refused"));
  const { result } = renderHook(() => useChainWavesWriters(), { wrapper });
  await expect(
    result.current?.vote({ dropId: "d1", amount: 3 })
  ).rejects.toThrow("refused");
  expect(mockProgress.stop).toHaveBeenCalledTimes(1);
  expect(mockProgress.done).not.toHaveBeenCalled();
});

it.each([
  [
    "checking",
    "This site is still checking whether this wave moved to the 6529 Network, so nothing was sent. Try again in a moment.",
  ],
  [
    "unavailable",
    "This site couldn't check whether this wave moved to the 6529 Network, so nothing was sent. Reload the page and try again.",
  ],
] as const)(
  "refuses a vote, a ballot and wave REP, sending nothing, while the wave's move is %s",
  async (writeCheck, message) => {
    const { result } = renderHook(() => useChainWavesWriters(), {
      wrapper: ({ children }: { readonly children: ReactNode }) => (
        <WagmiContext.Provider value={{} as never}>
          <WavesMoveScope
            wave={{ id: "w1" }}
            waveId="w1"
            writeCheck={writeCheck}
          >
            {children}
          </WavesMoveScope>
        </WagmiContext.Provider>
      ),
    });
    await expect(
      result.current?.vote({ dropId: "d1", amount: 3 })
    ).rejects.toThrow(message);
    await expect(
      result.current?.pollBallot({ pollId: "p1", optionNumbers: [1] })
    ).rejects.toThrow(message);
    await expect(
      result.current?.waveRating({ waveId: "w1", category: "Art", amount: 2 })
    ).rejects.toThrow(message);
    expect(writeChainVote).not.toHaveBeenCalled();
    expect(writeChainPollBallot).not.toHaveBeenCalled();
    expect(writeChainWaveRating).not.toHaveBeenCalled();
  }
);
