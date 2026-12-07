import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
} from "@testing-library/react";
import { ChainHeadStageDetail } from "@/components/chain-waves/ChainStageDetail";
import { useChainHeadBoard } from "@/components/chain-waves/useChainHeadBoard";
import { setHeadInBlock } from "@/lib/chain-waves/headMarks";

jest.mock("react-dom", () => ({
  ...jest.requireActual("react-dom"),
  createPortal: (children: React.ReactNode) => children,
}));
jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: () => "en-US",
}));
let mockMoved = true;
jest.mock("@/hooks/useWavesMovePhase", () => ({
  useWaveMovedToChain: () => mockMoved,
}));
let mockEnabled = true;
jest.mock("@/lib/chain-waves/config", () => ({
  isChainWavesEnabled: () => mockEnabled,
}));
const mockStop = jest.fn();
const mockFollow = jest.fn((..._args: unknown[]) => mockStop);
jest.mock("@/lib/chain-waves/headBoard", () => ({
  followWaveHead: (...args: unknown[]) => mockFollow(...args),
}));

const WAVE = { id: "wave-1", chain_id: null };

describe("following a moved wave at the chain's head", () => {
  const client = new QueryClient();
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );

  beforeEach(() => {
    mockMoved = true;
    mockEnabled = true;
    mockFollow.mockClear();
    mockStop.mockClear();
  });

  it("loads the follower on a moved wave and stops it when the wave goes", async () => {
    const { unmount } = renderHook(() => useChainHeadBoard(WAVE), { wrapper });
    await waitFor(() =>
      expect(mockFollow).toHaveBeenCalledWith(client, "wave-1", null)
    );
    unmount();
    expect(mockStop).toHaveBeenCalledTimes(1);
  });

  it("starts nothing when the wave goes before the reader loads", async () => {
    const { unmount } = renderHook(() => useChainHeadBoard(WAVE), { wrapper });
    unmount();
    // Long enough for the reader import to resolve.
    await act(async () => {
      await new Promise((resolve) => {
        setTimeout(resolve, 20);
      });
    });
    expect(mockFollow).not.toHaveBeenCalled();
  });

  it("reads nothing for a wave that didn't move, or with chain waves off", async () => {
    mockMoved = false;
    renderHook(() => useChainHeadBoard(WAVE), { wrapper });
    mockMoved = true;
    mockEnabled = false;
    renderHook(() => useChainHeadBoard(WAVE), { wrapper });
    renderHook(() => useChainHeadBoard(undefined), { wrapper });
    // Long enough for the reader import to resolve.
    await act(async () => {
      await new Promise((resolve) => {
        setTimeout(resolve, 20);
      });
    });
    expect(mockFollow).not.toHaveBeenCalled();
  });
});

describe("a total's stage from the head", () => {
  afterEach(() => {
    act(() => setHeadInBlock(new Set()));
  });

  it("says a total whose last rise isn't final is in a block, not final yet", async () => {
    act(() => setHeadInBlock(new Set(["drop-1"])));
    render(<ChainHeadStageDetail dropId="drop-1">1,234</ChainHeadStageDetail>);
    const total = screen.getByText("1,234");
    expect(total).toHaveAttribute("tabindex", "0");
    fireEvent.focus(total);
    expect(
      await screen.findByRole("tooltip", {}, { timeout: 2000 })
    ).toHaveTextContent("In a block, not final yet");
  });

  it("gives no detail to a final total, and drops it once final", () => {
    act(() => setHeadInBlock(new Set(["drop-1"])));
    render(
      <>
        <ChainHeadStageDetail dropId="drop-1">
          <b>1,234</b>
        </ChainHeadStageDetail>
        <ChainHeadStageDetail dropId="drop-2">
          <b>99</b>
        </ChainHeadStageDetail>
      </>
    );
    const detailOf = (text: string) =>
      screen.getByText(text).closest("[tabindex]");
    expect(detailOf("1,234")).not.toBeNull();
    expect(detailOf("99")).toBeNull();
    act(() => setHeadInBlock(new Set()));
    expect(detailOf("1,234")).toBeNull();
  });
});
