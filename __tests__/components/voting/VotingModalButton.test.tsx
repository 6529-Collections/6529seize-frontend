import { act, render, fireEvent, screen } from "@testing-library/react";
import { setVoteStages } from "@/lib/chain-waves/heldWrites";
import VotingModalButton from "@/components/voting/VotingModalButton";
import { useDropInteractionRules } from "@/hooks/drops/useDropInteractionRules";

jest.mock("@/hooks/drops/useDropInteractionRules");
jest.mock("@/hooks/useWavesMovePhase", () => ({
  useWavesPausedReason: jest.fn(() => null),
}));

const useRules = useDropInteractionRules as jest.Mock;

const drop: any = { id: "d", wave: { voting_credit_type: "TDH" } };

describe("VotingModalButton", () => {
  it("renders nothing when voting not allowed", () => {
    useRules.mockReturnValue({ canShowVote: false });
    const { container } = render(
      <VotingModalButton drop={drop} onClick={jest.fn()} />
    );
    expect(container.firstChild).toBeNull();
  });

  it("calls onClick when allowed", () => {
    const onClick = jest.fn();
    useRules.mockReturnValue({ canShowVote: true });
    const { getByRole } = render(
      <VotingModalButton drop={drop} onClick={onClick} />
    );
    fireEvent.click(getByRole("button"));
    expect(onClick).toHaveBeenCalled();
  });

  it.each([1234, -1234])(
    "shows a signed saved vote %i on cards and resets the action at zero",
    (rating) => {
      useRules.mockReturnValue({ canShowVote: true });
      const open = jest.fn();
      const card = jest.fn();
      const renderVote = (value: number) => (
        <div onClick={card}>
          <VotingModalButton
            drop={{ ...drop, context_profile_context: { rating: value } }}
            variant="leaderboardVote"
            onClick={open}
          />
        </div>
      );
      const { getByRole, getByText, queryByText, rerender } = render(
        renderVote(rating)
      );
      expect(getByText("Your vote").parentElement).toHaveTextContent(
        rating < 0 ? "-1,234 TDH" : "1,234 TDH"
      );
      fireEvent.click(getByRole("button", { name: "Edit vote" }));
      expect(open).toHaveBeenCalledTimes(1);
      expect(card).not.toHaveBeenCalled();
      rerender(renderVote(0));
      expect(queryByText("Your vote")).toBeNull();
      expect(getByRole("button", { name: "Vote" })).toBeVisible();
    }
  );

  it("keeps the action separate when the summary shows the saved vote", () => {
    useRules.mockReturnValue({ canShowVote: true });
    const open = jest.fn();
    const buttonFor = (rating: number) => (
      <VotingModalButton
        drop={{ ...drop, context_profile_context: { rating } }}
        variant="summaryVote"
        onClick={open}
      />
    );
    const { rerender } = render(buttonFor(69));
    expect(screen.queryByText("Your vote")).toBeNull();
    expect(screen.queryByText(/69/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Edit vote" }));
    expect(open).toHaveBeenCalledTimes(1);
    rerender(buttonFor(0));
    expect(screen.getByRole("button", { name: "Vote" })).toBeVisible();
  });

  it("keeps the full vote and its network status on the gallery button", async () => {
    useRules.mockReturnValue({ canShowVote: true });
    const onClick = jest.fn();
    const buttonFor = (rating: number) => (
      <VotingModalButton
        drop={{ ...drop, context_profile_context: { rating } }}
        variant="galleryVote"
        onClick={onClick}
      />
    );
    const rating = -123_456_789;
    const { rerender } = render(buttonFor(rating));
    const button = screen.getByRole("button", {
      name: "You: -123,456,789 TDH Edit vote",
    });
    fireEvent.focus(button);
    const tooltip = await screen.findByRole("tooltip", {}, { timeout: 2000 });
    expect(tooltip).toHaveTextContent("Edit vote");
    expect(tooltip).toHaveTextContent("-123,456,789 TDH");
    expect(button).toHaveAttribute("aria-describedby", tooltip.id);
    try {
      act(() =>
        setVoteStages(
          new Map([[drop.id, { amount: rating, stage: "in_block" }]])
        )
      );
      expect(tooltip).toHaveTextContent("In a block, not final yet");
      expect(button).toHaveAccessibleDescription(/In a block, not final yet/);
      expect(button).toHaveAccessibleName("You: -123,456,789 TDH Edit vote");
      expect(button.querySelector("[tabindex]")).toBeNull();
      expect(onClick).not.toHaveBeenCalled();
    } finally {
      act(() => setVoteStages(new Map()));
    }
    rerender(buttonFor(0));
    expect(screen.getByRole("button", { name: "Vote" })).toBeVisible();
    expect(screen.queryByRole("tooltip")).toBeNull();
  });

  it("renders custom label content when provided", () => {
    useRules.mockReturnValue({ canShowVote: true });
    const { getByRole } = render(
      <VotingModalButton drop={drop} onClick={jest.fn()}>
        You: 1 TDH
      </VotingModalButton>
    );

    expect(getByRole("button")).toHaveTextContent("You: 1 TDH");
  });
});

describe("VotingModalButton while votes are paused for the move", () => {
  const wavesMove = jest.requireMock("@/hooks/useWavesMovePhase");

  afterEach(() => {
    wavesMove.useWavesPausedReason.mockReturnValue(null);
  });

  it("shows a disabled vote with the reason", () => {
    const onClick = jest.fn();
    wavesMove.useWavesPausedReason.mockReturnValue(
      "Paused for the move to the 6529 Network."
    );
    useRules.mockReturnValue({ canShowVote: true, voteState: "PAUSED" });
    const { getByRole } = render(
      <VotingModalButton drop={drop} onClick={onClick} />
    );
    const button = getByRole("button");
    expect(button).toBeDisabled();
    expect(button).toHaveAccessibleName(
      "Vote Paused for the move to the 6529 Network."
    );
    fireEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });
});
