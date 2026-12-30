import { act, render, fireEvent, screen } from "@testing-library/react";
import { SavedVote } from "@/components/voting/ViewerVote";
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

  it.each([1234, -1234, 123_456_789])(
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
      const { getByRole, container, rerender } = render(renderVote(rating));
      expect(container).toHaveTextContent(/^Edit vote$/);
      fireEvent.click(getByRole("button", { name: "Edit vote" }));
      expect(open).toHaveBeenCalledTimes(1);
      expect(card).not.toHaveBeenCalled();
      rerender(renderVote(0));
      expect(container).toHaveTextContent(/^Vote$/);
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

  it("explains the network stage on the amount and leaves the action independent", async () => {
    useRules.mockReturnValue({ canShowVote: true });
    const onClick = jest.fn();
    const card = (rating: number) => {
      const entry = { ...drop, context_profile_context: { rating } };
      return (
        <>
          <SavedVote drop={entry} />
          <VotingModalButton
            drop={entry}
            variant="leaderboardVote"
            onClick={onClick}
          />
        </>
      );
    };
    const rating = -123_456_789;
    const { rerender } = render(card(rating));
    const button = screen.getByRole("button", { name: "Edit vote" });
    expect(screen.getByText("Your votes:").parentElement).toHaveTextContent(
      "Your votes: -123,456,789 TDH"
    );
    expect(button.querySelector("[tabindex]")).toBeNull();
    try {
      act(() =>
        setVoteStages(
          new Map([[drop.id, { amount: rating, stage: "in_block" }]])
        )
      );
      const stage = screen.getByText("-123,456,789").closest('[tabindex="0"]')!;
      fireEvent.focus(stage);
      const tooltip = await screen.findByRole("tooltip", {}, { timeout: 2000 });
      expect(tooltip).toHaveTextContent("In a block, not final yet");
      expect(stage).toHaveAttribute("aria-describedby", tooltip.id);
      expect(stage).toHaveAccessibleDescription(/In a block, not final yet/);
      expect(button).toHaveAccessibleName("Edit vote");
      expect(onClick).not.toHaveBeenCalled();
      rerender(card(0));
      expect(screen.queryByText("Your votes:")).toBeNull();
      expect(screen.getByRole("button", { name: "Vote" })).toBeVisible();
      expect(screen.queryByRole("tooltip")).toBeNull();
    } finally {
      act(() => setVoteStages(new Map()));
    }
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
