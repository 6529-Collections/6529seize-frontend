import { AuthContext } from "@/components/auth/Auth";
import { QueryKey } from "@/components/react-query-wrapper/ReactQueryWrapper";
import WaveRepRatingModal from "@/components/waves/header/rep/WaveRepRatingModal";
import type { ApiWave } from "@/generated/models/ApiWave";
import { useWaveRepAllocation } from "@/hooks/useWaveRepAllocation";
import { commonApiPost } from "@/services/api/common-api";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";

jest.mock("@/components/distribution-plan-tool/common/CircleLoader", () => ({
  __esModule: true,
  default: () => <span data-testid="circle-loader" />,
}));

jest.mock("@/hooks/useWaveRepAllocation", () => ({
  useWaveRepAllocation: jest.fn(),
}));

jest.mock("@/services/api/common-api", () => ({
  commonApiPost: jest.fn(),
}));

jest.mock("@/hooks/useWavesMovePhase", () => ({
  useWavesWritesPaused: jest.fn(() => false),
  useChainWavesActive: jest.fn(() => false),
}));
jest.mock("@/components/chain-waves/useChainWavesWriters", () => ({
  useChainWavesWriters: jest.fn(() => null),
}));

const useWaveRepAllocationMock = useWaveRepAllocation as jest.Mock;
const commonApiPostMock = commonApiPost as jest.Mock;

const wave = {
  id: "wave-1",
  name: "Wave One",
  wave_rep: {
    total_rep: 10,
    categories: [{ category: "quality" }],
  },
} as ApiWave;

const allocationFor = (category: string | null) => ({
  currentRating: category === "quality" ? 10 : 2,
  availableWaveRep: 100,
  minMaxValues: { min: -110, max: 110 },
  isLoading: false,
});

function installDialogMocks() {
  HTMLDialogElement.prototype.showModal = function showModal() {
    this.setAttribute("open", "");
  };
}

function renderModal({
  onClose = jest.fn(),
  requestAuth = jest.fn().mockResolvedValue({ success: true }),
  setToast = jest.fn(),
  activeProfileProxy = null,
}: {
  readonly onClose?: jest.Mock;
  readonly requestAuth?: jest.Mock;
  readonly setToast?: jest.Mock;
  readonly activeProfileProxy?: unknown;
} = {}) {
  const queryClient = new QueryClient({
    defaultOptions: {
      mutations: { retry: false },
      queries: { retry: false },
    },
  });
  const invalidateQueriesSpy = jest.spyOn(queryClient, "invalidateQueries");

  render(
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider
        value={
          {
            activeProfileProxy,
            connectedProfile: { handle: "tester" },
            connectionStatus: "CONNECTED",
            fetchingProfile: false,
            receivedProfileProxies: [],
            requestAuth,
            setActiveProfileProxy: jest.fn(),
            setToast,
            showWaves: true,
          } as any
        }
      >
        <WaveRepRatingModal wave={wave} onClose={onClose} />
      </AuthContext.Provider>
    </QueryClientProvider>
  );

  return {
    invalidateQueriesSpy,
    onClose,
    requestAuth,
    setToast,
  };
}

async function changeAmount(value: string) {
  const amountInput = await screen.findByLabelText(
    "Your total Wave REP for this category"
  );
  fireEvent.change(amountInput, { target: { value } });
  return amountInput;
}

describe("WaveRepRatingModal", () => {
  beforeAll(() => {
    installDialogMocks();
  });

  beforeEach(() => {
    jest.clearAllMocks();
    commonApiPostMock.mockResolvedValue(undefined);
    useWaveRepAllocationMock.mockImplementation(
      ({ category }: { readonly category: string | null }) =>
        allocationFor(category)
    );
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("keeps an edited amount while category text settles and round-trips", async () => {
    jest.useFakeTimers();
    let qualityRating = 10;
    useWaveRepAllocationMock.mockImplementation(
      ({ category }: { readonly category: string | null }) => ({
        ...allocationFor(category),
        currentRating: category === "quality" ? qualityRating : 2,
      })
    );
    renderModal();
    const amountInput = await changeAmount("15");

    fireEvent.change(screen.getByLabelText("Category"), {
      target: { value: "alpha" },
    });

    expect(amountInput).toHaveValue("15");

    act(() => {
      jest.advanceTimersByTime(349);
    });
    expect(amountInput).toHaveValue("15");

    act(() => {
      jest.advanceTimersByTime(1);
    });
    await waitFor(() => expect(amountInput).toHaveValue("15"));

    fireEvent.change(screen.getByLabelText("Category"), {
      target: { value: "quality" },
    });

    act(() => {
      jest.advanceTimersByTime(350);
    });
    await waitFor(() => expect(amountInput).toHaveValue("15"));

    qualityRating = 12;
    fireEvent.change(screen.getByLabelText("Category"), {
      target: { value: "quality " },
    });

    await waitFor(() => expect(amountInput).toHaveValue("15"));
  });

  it("does not post when authentication is rejected", async () => {
    const requestAuth = jest.fn().mockResolvedValue({ success: false });
    const { setToast } = renderModal({ requestAuth });
    await changeAmount("15");

    fireEvent.click(screen.getByRole("button", { name: "Save Wave REP" }));

    await waitFor(() =>
      expect(setToast).toHaveBeenCalledWith({
        message: "Log in to continue.",
        type: "error",
      })
    );
    expect(commonApiPostMock).not.toHaveBeenCalled();
  });

  it("does not post while acting as proxy", async () => {
    const requestAuth = jest.fn().mockResolvedValue({ success: true });
    renderModal({ activeProfileProxy: { id: "proxy-1" }, requestAuth });
    await changeAmount("15");

    const saveButton = screen.getByRole("button", { name: "Save Wave REP" });
    expect(saveButton).toBeDisabled();
    fireEvent.click(saveButton);

    expect(requestAuth).not.toHaveBeenCalled();
    expect(commonApiPostMock).not.toHaveBeenCalled();
  });

  it("does not post while wave REP moves to the 6529 Network", async () => {
    const wavesMove = jest.requireMock("@/hooks/useWavesMovePhase");
    wavesMove.useWavesWritesPaused.mockReturnValue(true);
    try {
      const requestAuth = jest.fn().mockResolvedValue({ success: true });
      renderModal({ requestAuth });
      await changeAmount("15");

      const saveButton = screen.getByRole("button", { name: "Save Wave REP" });
      expect(saveButton).toBeDisabled();
      expect(
        screen.getByText("Paused for the move to the 6529 Network.")
      ).toBeInTheDocument();
      fireEvent.click(saveButton);

      expect(requestAuth).not.toHaveBeenCalled();
      expect(commonApiPostMock).not.toHaveBeenCalled();
    } finally {
      wavesMove.useWavesWritesPaused.mockReturnValue(false);
    }
  });

  it("explains when the user has no available Wave REP credit", async () => {
    useWaveRepAllocationMock.mockReturnValue({
      currentRating: 0,
      availableWaveRep: 0,
      minMaxValues: { min: 0, max: 0 },
      isLoading: false,
    });

    renderModal();

    expect(
      await screen.findByText(/No available Wave REP credit/i)
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Save Wave REP" })
    ).toBeDisabled();
  });

  it("shows one mutation error toast and clears the busy state", async () => {
    commonApiPostMock.mockRejectedValue(new Error("failed"));
    const { setToast } = renderModal();
    await changeAmount("15");

    const saveButton = screen.getByRole("button", { name: "Save Wave REP" });
    fireEvent.click(saveButton);

    await waitFor(() => expect(setToast).toHaveBeenCalledTimes(1));
    expect(setToast).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Couldn't update Wave REP.",
        type: "error",
      })
    );
    await waitFor(() => {
      expect(saveButton).not.toHaveAttribute("aria-busy");
      expect(saveButton).toBeEnabled();
    });
  });

  it("posts the rating and invalidates Wave REP allocation queries", async () => {
    const { invalidateQueriesSpy, onClose } = renderModal();
    await changeAmount("15");

    fireEvent.click(screen.getByRole("button", { name: "Save Wave REP" }));

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(commonApiPostMock).toHaveBeenCalledWith({
      body: {
        amount: 15,
        category: "quality",
      },
      endpoint: "waves/wave-1/rep/rating",
    });
    expect(invalidateQueriesSpy).toHaveBeenCalledWith({
      queryKey: [QueryKey.WAVE_REP_RATING],
    });
    expect(invalidateQueriesSpy).toHaveBeenCalledWith({
      queryKey: [QueryKey.WAVE_REP_CREDIT],
    });
    expect(invalidateQueriesSpy).toHaveBeenCalledWith({
      queryKey: [QueryKey.WAVE_REP_OVERVIEW],
    });
    expect(invalidateQueriesSpy).toHaveBeenCalledWith({
      queryKey: [QueryKey.WAVE_REP_CATEGORIES],
    });
    expect(invalidateQueriesSpy).toHaveBeenCalledWith({
      queryKey: [QueryKey.WAVE_REP_CATEGORY_CONTRIBUTORS],
    });
    expect(invalidateQueriesSpy).toHaveBeenCalledWith({
      queryKey: [QueryKey.WAVE_REP_LOGS],
    });
  });

  it("sends wave REP to the 6529 Network once waves have moved there", async () => {
    const writers = jest.requireMock(
      "@/components/chain-waves/useChainWavesWriters"
    );
    const waveRating = jest.fn().mockResolvedValue(undefined);
    writers.useChainWavesWriters.mockReturnValue({ waveRating });
    try {
      const requestAuth = jest.fn().mockResolvedValue({ success: true });
      const { onClose, setToast } = renderModal({ requestAuth });
      await changeAmount("15");

      fireEvent.click(screen.getByRole("button", { name: "Save Wave REP" }));

      await waitFor(() => expect(onClose).toHaveBeenCalled());
      // Done once a block holds it, with the note until its block is final.
      expect(setToast).toHaveBeenCalledWith({
        title: "Wave REP updated.",
        description: "Final in a few minutes.",
        type: "success",
      });
      expect(waveRating).toHaveBeenCalledWith({
        waveId: "wave-1",
        category: "quality",
        amount: 15,
      });
      expect(requestAuth).not.toHaveBeenCalled();
      expect(commonApiPostMock).not.toHaveBeenCalled();
    } finally {
      writers.useChainWavesWriters.mockReturnValue(null);
    }
  });

  it("holds a category to the 6529 Network's rule once wave REP goes there", async () => {
    const phase = jest.requireMock("@/hooks/useWavesMovePhase");
    phase.useChainWavesActive.mockReturnValue(true);
    try {
      renderModal();
      fireEvent.change(screen.getByLabelText("Category"), {
        target: { value: "!Art, design" },
      });
      expect(
        await screen.findByText(
          "Use only letters A-Z, numbers, spaces and , . ? ! ' ( ), and start with a letter or number."
        )
      ).toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: "Save Wave REP" })
      ).toBeDisabled();
    } finally {
      phase.useChainWavesActive.mockReturnValue(false);
    }
  });

  it("can remove an existing category rating by saving zero", async () => {
    const { onClose } = renderModal();

    fireEvent.click(
      await screen.findByRole("button", { name: "Remove Wave REP" })
    );

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(commonApiPostMock).toHaveBeenCalledWith({
      body: {
        amount: 0,
        category: "quality",
      },
      endpoint: "waves/wave-1/rep/rating",
    });
  });
});
