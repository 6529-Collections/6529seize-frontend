import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { WaveSmallLeaderboardItemOutcomes } from "@/components/waves/small-leaderboard/WaveSmallLeaderboardItemOutcomes";
import type { ApiDrop } from "@/generated/models/ApiDrop";

const mockUseWaveRankReward = jest.fn();
let mockTouch = false;

jest.mock("@/hooks/useIsTouchDevice", () => ({
  __esModule: true,
  default: () => mockTouch,
}));

jest.mock("@/hooks/waves/useWaveRankReward", () => ({
  useWaveRankReward: (args: unknown) => mockUseWaveRankReward(args),
}));

describe("WaveSmallLeaderboardItemOutcomes", () => {
  const drop = { id: "entry", rank: 1, wave: { id: "w1" } } as ApiDrop;

  beforeEach(() => {
    mockTouch = false;
    mockUseWaveRankReward.mockReset();
    mockUseWaveRankReward.mockReturnValue({
      nicTotal: 1234,
      repTotal: 20,
      manualOutcomes: ["Award"],
      isLoading: false,
    });
  });

  const renderCard = () => {
    const navigate = jest.fn();
    render(
      <>
        <div
          onClick={navigate}
          onKeyDown={(event) => {
            if (["Enter", " ", "Escape"].includes(event.key)) navigate();
          }}
        >
          <WaveSmallLeaderboardItemOutcomes drop={drop} />
        </div>
        <button type="button">Next</button>
      </>
    );
    return {
      navigate,
      button: screen.getByRole("button", { name: "Outcome" }),
    };
  };

  async function expectOpen() {
    await waitFor(() =>
      expect(screen.getByRole("tooltip").style.opacity).toBe("1")
    );
    return screen.getByRole("tooltip");
  }

  async function expectClosed() {
    await waitFor(() => expect(screen.queryByRole("tooltip")).toBeNull());
  }

  it("describes and opens repeated entries independently without relying on native tap focus", async () => {
    mockTouch = true;
    render(<WaveSmallLeaderboardItemOutcomes drop={drop} />);
    const first = screen.getByRole("button", { name: "Outcome" });
    expect(screen.getByText("Outcome")).toBeInTheDocument();
    expect(first).toHaveAttribute("type", "button");
    expect(first).toHaveAccessibleDescription("NIC 1,234, Rep 20, and Award");
    const { container } = render(
      <WaveSmallLeaderboardItemOutcomes drop={drop} />
    );
    const second = within(container).getByRole("button", { name: "Outcome" });
    expect(second).toHaveAccessibleDescription("NIC 1,234, Rep 20, and Award");
    expect(second).not.toHaveAttribute("id", first.id);
    expect(second).not.toHaveAttribute(
      "aria-describedby",
      first.getAttribute("aria-describedby")
    );
    // Simulate a browser that dispatches a click without focusing the button.
    fireEvent.click(first, { detail: 1 });
    const previous = await expectOpen();
    fireEvent.click(second, { detail: 1 });
    expect(second).toHaveFocus();
    await waitFor(() => expect(previous).not.toBeInTheDocument());
    await expectOpen();
  });

  it.each([false, true])(
    "opens on focus, dismisses on Escape or blur, and keeps keyboard activation local with touch=%s",
    async (touch) => {
      mockTouch = touch;
      const user = userEvent.setup();
      const { button, navigate } = renderCard();
      await user.tab();
      expect(button).toHaveFocus();
      const tooltip = await expectOpen();
      expect(within(tooltip).getByText("1,234")).toBeInTheDocument();
      expect(button).toHaveAccessibleDescription(
        "NIC 1,234, Rep 20, and Award"
      );
      for (const key of ["{Enter}", " "]) {
        await user.keyboard("{Escape}");
        await expectClosed();
        expect(button).toHaveFocus();
        await user.keyboard(key);
        await expectOpen();
      }
      await user.tab();
      expect(screen.getByRole("button", { name: "Next" })).toHaveFocus();
      await expectClosed();
      expect(navigate).not.toHaveBeenCalled();
    }
  );

  it("keeps desktop hover and click independent of card navigation", async () => {
    const user = userEvent.setup();
    const { button, navigate } = renderCard();
    await user.hover(button);
    const tooltip = await expectOpen();
    expect(tooltip.style.pointerEvents).toBe("auto");
    expect(tooltip.parentElement).toBe(document.body);
    await user.hover(tooltip);
    await user.click(within(tooltip).getByText("Award"));
    await user.unhover(tooltip);
    await expectClosed();
    await user.click(button);
    await expectOpen();
    expect(navigate).not.toHaveBeenCalled();
  });

  it("opens on the first tap, then closes on a second tap or an outside click", async () => {
    mockTouch = true;
    const user = userEvent.setup();
    const { button, navigate } = renderCard();
    const tap = () => user.pointer({ target: button, keys: "[TouchA]" });
    await tap();
    await expectOpen();
    await tap();
    await expectClosed();
    await tap();
    await expectOpen();
    await user.click(document.body);
    await expectClosed();
    expect(navigate).not.toHaveBeenCalled();
  });

  it("discards the open state when a reward refresh unmounts the button", async () => {
    const user = userEvent.setup();
    const item = <WaveSmallLeaderboardItemOutcomes drop={drop} />;
    const { rerender } = render(item);
    await user.tab();
    await expectOpen();
    mockUseWaveRankReward.mockReturnValueOnce({ isLoading: true });
    rerender(<WaveSmallLeaderboardItemOutcomes drop={drop} />);
    await expectClosed();
    rerender(item);
    expect(screen.getByRole("button", { name: "Outcome" })).not.toHaveFocus();
    expect(screen.queryByRole("tooltip")).toBeNull();
  });

  it("localizes the visible label and description without modifying award text", async () => {
    const languages = jest
      .spyOn(globalThis.navigator, "languages", "get")
      .mockReturnValue(["pt-BR"]);
    try {
      render(<WaveSmallLeaderboardItemOutcomes drop={drop} />);
      const button = await screen.findByRole("button", { name: "Resultado" });
      expect(button).toHaveAttribute("lang", "pt-BR");
      expect(button).toHaveAccessibleDescription("NIC 1.234, Rep 20 e Award");
    } finally {
      languages.mockRestore();
    }
  });

  it("hides when no outcomes and not loading", () => {
    mockUseWaveRankReward.mockReturnValue({
      nicTotal: 0,
      repTotal: 0,
      manualOutcomes: [],
      isLoading: false,
    });

    const { container } = render(
      <WaveSmallLeaderboardItemOutcomes drop={drop} />
    );
    expect(container.firstChild).toBeNull();
  });

  it("shows loading state", () => {
    mockUseWaveRankReward.mockReturnValue({
      nicTotal: 0,
      repTotal: 0,
      manualOutcomes: [],
      isLoading: true,
    });
    const { container } = render(
      <WaveSmallLeaderboardItemOutcomes drop={drop} />
    );
    expect(container.querySelector(".tw-animate-pulse")).toBeInTheDocument();
  });

  it("does not mount reward hook when outcomes are hidden", () => {
    const { container } = render(
      <WaveSmallLeaderboardItemOutcomes drop={drop} outcomesVisible={false} />
    );

    expect(container.firstChild).toBeNull();
    expect(mockUseWaveRankReward).not.toHaveBeenCalled();
  });
});
