import { createMockDrop } from "@/__tests__/utils/editDropTestUtils";
import { ApiWaveCreditType } from "@/generated/models/ApiWaveCreditType";
import { render, screen } from "@testing-library/react";
import ParticipationDropRatingsContainer from "@/components/waves/drops/participation/ratings/ParticipationDropRatingsContainer";
import { getThemeColors } from "@/components/waves/drops/participation/ratings/ParticipationDropRatingsTheme";

let totalProps: any;
let voterProps: any;
let approvalProps: any;

jest.mock("@/components/waves/drops/ApprovalDropVoteSummary", () => ({
  __esModule: true,
  default: (props: any) => {
    approvalProps = props;
    return <div data-testid="approval-summary" />;
  },
}));

jest.mock(
  "@/components/waves/drops/participation/ratings/ParticipationDropRatingsTotalSection",
  () => (props: any) => {
    totalProps = props;
    return <div data-testid="total" />;
  }
);

jest.mock(
  "@/components/waves/drops/participation/ratings/ParticipationDropRatingsVoterSection",
  () => (props: any) => {
    voterProps = props;
    return <div data-testid="voter" />;
  }
);

jest.mock(
  "@/components/waves/drops/participation/ratings/ParticipationDropRatingsTheme",
  () => ({
    getThemeColors: jest.fn(() => ({ ring: "r", text: "t" })),
  })
);

describe("ParticipationDropRatingsContainer", () => {
  beforeEach(() => {
    totalProps = undefined;
    voterProps = undefined;
    approvalProps = undefined;
    jest.clearAllMocks();
  });

  it("passes computed props to sections", () => {
    const drop = {
      top_raters: [],
      context_profile_context: null,
      rating: 5,
      wave: {},
    } as any;
    render(<ParticipationDropRatingsContainer drop={drop} rank={2} />);

    expect(getThemeColors).toHaveBeenCalled();
    expect(totalProps.drop).toBe(drop);
    expect(voterProps.drop).toBe(drop);
    expect(totalProps.ratingsData.currentRating).toBe(5);
    expect(approvalProps).toBeUndefined();
  });

  it("shows a saved vote by the totals and removes the line at zero", () => {
    const card = (rating: number) => {
      const drop = createMockDrop({
        rating: 10,
        context_profile_context: {
          rating,
          min_rating: -100,
          max_rating: 100,
          reaction: null,
          boosted: false,
          bookmarked: false,
          curatable: false,
          curated: false,
        },
      });
      drop.wave.voting_credit_type = ApiWaveCreditType.Tdh;
      return <ParticipationDropRatingsContainer drop={drop} />;
    };
    const { rerender } = render(card(5));
    expect(screen.getByText("Your votes:").parentElement).toHaveTextContent(
      "Your votes: 5 TDH"
    );
    rerender(card(0));
    expect(screen.queryByText("Your votes:")).toBeNull();
  });

  it("uses the shared approval summary for approval drops", () => {
    const drop = {
      top_raters: [],
      context_profile_context: null,
      rating: 5,
      wave: {},
    } as any;
    render(
      <ParticipationDropRatingsContainer
        drop={drop}
        rank={2}
        winningThreshold={9}
        winningThresholdMinDurationMs={120_000}
      />
    );

    expect(getThemeColors).not.toHaveBeenCalled();
    expect(totalProps).toBeUndefined();
    expect(voterProps).toBeUndefined();
    expect(approvalProps.drop).toBe(drop);
    expect(approvalProps.winningThreshold).toBe(9);
    expect(approvalProps.winningThresholdMinDurationMs).toBe(120_000);
    expect(approvalProps.variant).toBe("chat");
  });
});
