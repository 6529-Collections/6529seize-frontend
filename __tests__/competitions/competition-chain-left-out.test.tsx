import { render, screen } from "@testing-library/react";
import { chainLeftOut } from "@/components/competitions/chainDecisionDraft";
import { ChainLeftOutNote } from "@/components/competitions/CompetitionDraftEditorSteps";
import type { ApiCompetitionDraftInput } from "@/generated/models/ApiCompetitionDraftInput";
import { ApiCompetitionRulesInputTypeEnum } from "@/generated/models/ApiCompetitionRulesInput";
import { ApiWaveCreditType } from "@/generated/models/ApiWaveCreditType";

const HOUR = 3_600_000;

/** A draft saved before its wave moved, with the settings named. */
const savedDraft = ({
  credit = ApiWaveCreditType.Tdh,
  anonymous = false,
  type = ApiCompetitionRulesInputTypeEnum.Approve,
  hold = null,
  timeLock = null,
}: {
  readonly credit?: ApiWaveCreditType;
  readonly anonymous?: boolean;
  readonly type?: ApiCompetitionRulesInputTypeEnum;
  readonly hold?: number | null;
  readonly timeLock?: number | null;
}) =>
  ({
    voting: { credit_type: credit },
    participation: { anonymous_submissions: anonymous },
    rules: {
      type,
      winning_threshold_min_duration_ms: hold,
      time_lock_ms: timeLock,
    },
  }) as unknown as ApiCompetitionDraftInput;

describe("what a draft saved before the move asks that the 6529 Network doesn't take", () => {
  it("is nothing for a new draft or one the network takes as it is", () => {
    const none = {
      credit: null,
      anonymous: false,
      hold: false,
      timeWeighted: false,
    };
    expect(chainLeftOut(undefined)).toEqual(none);
    expect(chainLeftOut(savedDraft({}))).toEqual(none);
    expect(chainLeftOut(savedDraft({ credit: ApiWaveCreditType.Rep }))).toEqual(
      none
    );
  });

  it("names a credit other than TDH or REP, anonymous entries, and an approval's hold and time weighting", () => {
    expect(
      chainLeftOut(
        savedDraft({
          credit: ApiWaveCreditType.TdhPlusXtdh,
          anonymous: true,
          hold: HOUR,
          timeLock: HOUR,
        })
      )
    ).toEqual({
      credit: ApiWaveCreditType.TdhPlusXtdh,
      anonymous: true,
      hold: true,
      timeWeighted: true,
    });
  });

  it("leaves a ranked decision's time lock alone: the network takes it there", () => {
    expect(
      chainLeftOut(
        savedDraft({
          type: ApiCompetitionRulesInputTypeEnum.Rank,
          hold: HOUR,
          timeLock: HOUR,
        })
      )
    ).toMatchObject({ hold: false, timeWeighted: false });
  });
});

describe("the review step's note on settings left out", () => {
  it("says which of the draft's settings are left out, in the editor's names", () => {
    render(
      <ChainLeftOutNote
        locale="en-US"
        draft={savedDraft({
          credit: ApiWaveCreditType.CardSetTdh,
          anonymous: true,
          hold: HOUR,
          timeLock: HOUR,
        })}
        credit={ApiWaveCreditType.Tdh}
      />
    );
    expect(
      screen.getByText(
        "The 6529 Network doesn't take some of this draft's settings yet, so they're left out: Memes TDH votes (TDH counts instead), anonymous entries, an approval threshold that has to hold for a time, and time-weighted voting."
      )
    ).toBeInTheDocument();
  });

  it("leaves the draft's credit out of the note once the manager picks REP", () => {
    render(
      <ChainLeftOutNote
        locale="en-US"
        draft={savedDraft({
          credit: ApiWaveCreditType.TdhPlusXtdh,
          anonymous: true,
        })}
        credit={ApiWaveCreditType.Rep}
      />
    );
    expect(
      screen.getByText(
        "The 6529 Network doesn't take some of this draft's settings yet, so they're left out: anonymous entries."
      )
    ).toBeInTheDocument();
  });

  it("says nothing when nothing is left out", () => {
    const { container } = render(
      <ChainLeftOutNote
        locale="en-US"
        draft={savedDraft({})}
        credit={ApiWaveCreditType.Tdh}
      />
    );
    expect(container).toBeEmptyDOMElement();
  });
});
