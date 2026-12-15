import { act, render, screen } from "@testing-library/react";
import { WaveDropVoteSummary } from "@/components/waves/drop/WaveDropVoteSummary";
import { ApiWaveCreditType } from "@/generated/models/ApiWaveCreditType";
import type { ExtendedDrop } from "@/helpers/waves/drop.helpers";
import { setHeadInBlock } from "@/lib/chain-waves/headMarks";

jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: () => "en-US",
}));

const drop = {
  id: "drop-1",
  rating: 4321,
  realtime_rating: 4321,
  rating_prediction: 4321,
  raters_count: 2,
  wave: { voting_credit_type: ApiWaveCreditType.Tdh },
  context_profile_context: null,
} as unknown as ExtendedDrop;

const renderSummary = () =>
  render(
    <WaveDropVoteSummary
      drop={drop}
      isWinner={false}
      isVotingEnded={false}
      canShowVote={false}
      onVoteClick={jest.fn()}
    />
  );

describe("WaveDropVoteSummary", () => {
  afterEach(() => {
    act(() => setHeadInBlock(new Set()));
  });

  it("shows the total with no stage while it is final", () => {
    renderSummary();
    expect(screen.getByText("4,321")).not.toHaveAttribute("tabindex");
    expect(screen.getByText("TDH Total")).toBeInTheDocument();
  });

  it("says the total's last rise is in a block, not final yet", () => {
    act(() => setHeadInBlock(new Set(["drop-1"])));
    renderSummary();
    expect(screen.getByText("4,321")).toHaveAttribute("tabindex", "0");
  });
});
