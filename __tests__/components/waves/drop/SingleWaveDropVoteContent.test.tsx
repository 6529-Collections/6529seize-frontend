import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import { SingleWaveDropVoteContent } from "@/components/waves/drop/SingleWaveDropVoteContent";
import type { ApiDrop } from "@/generated/models/ApiDrop";
import { ApiWaveCreditScope } from "@/generated/models/ApiWaveCreditScope";
import { ApiWaveCreditType } from "@/generated/models/ApiWaveCreditType";
import { ReactQueryWrapperContext } from "@/components/react-query-wrapper/ReactQueryWrapper";
import { SingleWaveDropVoteSubmissionMode } from "@/components/waves/drop/SingleWaveDropVote.types";

jest.mock("@tanstack/react-query", () => ({
  useMutation: () => ({ mutateAsync: jest.fn() }),
}));
jest.mock("@/components/auth/SeizeConnectContext", () => ({
  useSeizeConnectContext: () => ({
    address: undefined,
    isSafeWallet: false,
  }),
}));
jest.mock("@/components/waves/drop/SingleWaveDropVoteSubmit", () => {
  return React.forwardRef(function MockSubmit(props: any, ref: any) {
    React.useImperativeHandle(ref, () => ({ handleClick: jest.fn() }));
    return (
      <div
        data-testid="vote-submit"
        data-credit-type={props.voteLabel}
        data-has-request-started={String(
          typeof props.onVoteRequestStarted === "function"
        )}
        data-submission-mode={props.submissionMode}
        data-submit-label={props.submitLabelOverride ?? ""}
      >
        <button
          onClick={() => {
            if (props.submitBlockReason) {
              return;
            }

            props.onVoteApplied?.({
              ...props.drop,
              context_profile_context: props.drop.context_profile_context
                ? {
                    ...props.drop.context_profile_context,
                    rating: props.newRating,
                  }
                : props.drop.context_profile_context,
            });
            props.onVoteSuccess?.();
          }}
        >
          Submit Vote
        </button>
        <span data-testid="new-rating">{String(props.newRating)}</span>
        <span data-testid="submit-block-reason">
          {props.submitBlockReason ?? ""}
        </span>
      </div>
    );
  });
});
jest.mock("@/components/waves/drop/SingleWaveDropVoteSlider", () => ({
  __esModule: true,
  default: (props: any) => {
    const numericVoteValue = Number(props.voteValue);
    const sliderValue = Number.isFinite(numericVoteValue)
      ? Math.min(Math.max(numericVoteValue, props.minValue), props.maxValue)
      : props.minValue;

    return (
      <div data-testid="vote-slider">
        <input
          data-testid="slider-input"
          type="range"
          min={props.minValue}
          max={props.maxValue}
          value={sliderValue}
          onClick={(e) =>
            props.onValueAccepted?.(Number(e.currentTarget.value))
          }
          onChange={(e) => props.setVoteValue(Number(e.target.value))}
        />
        <span data-testid="slider-value">{props.voteValue}</span>
        <span data-testid="slider-credit-type">{props.label}</span>
      </div>
    );
  },
}));
jest.mock("@/components/waves/drop/SingleWaveDropVoteInput", () => ({
  __esModule: true,
  SingleWaveDropVoteInput: (props: any) => (
    <div data-testid="vote-input">
      <input
        data-testid="numeric-input"
        type="text"
        min={props.minValue}
        max={props.maxValue}
        value={props.voteValue}
        onChange={(e) => props.setVoteValue(e.target.value)}
        onKeyPress={(e) => e.key === "Enter" && props.onSubmit()}
      />
      <span data-testid="input-credit-type">{props.label}</span>
    </div>
  ),
}));
jest.mock("@/components/waves/drop/SingleWaveDropVoteStats", () => ({
  __esModule: true,
  SingleWaveDropVoteStats: (props: any) => (
    <div data-testid="vote-stats">
      <span data-testid="current-rating">{props.currentRating}</span>
      <span data-testid="max-rating">{props.maxRating}</span>
      <span data-testid="stats-credit-type">{props.label}</span>
      <span data-testid="stats-credit-scope">{props.creditScope}</span>
    </div>
  ),
}));

export enum SingleWaveDropVoteSize {
  NORMAL = "NORMAL",
  COMPACT = "COMPACT",
  MINI = "MINI",
}

describe("SingleWaveDropVoteContent", () => {
  const mockOnVoteSuccess = jest.fn();

  const createMockDrop = (overrides: Partial<ApiDrop> = {}): ApiDrop =>
    ({
      id: "drop-123",
      serial_no: 1,
      rank: 5,
      wave: {
        id: "wave-123",
        name: "Test Wave",
        voting_credit_type: ApiWaveCreditType.Tdh,
        authenticated_user_eligible_to_chat: true,
      } as any,
      context_profile_context: { rating: 50, min_rating: 0, max_rating: 100 },
      parts: [],
      referenced_nfts: [],
      mentioned_users: [],
      metadata: [],
      author: { id: "author-123", handle: "testauthor" } as any,
      created_at: Date.now(),
      updated_at: Date.now(),
      ...overrides,
    }) as ApiDrop;

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("renders all main components", () => {
    const drop = createMockDrop();

    render(
      <SingleWaveDropVoteContent
        drop={drop}
        size={SingleWaveDropVoteSize.NORMAL}
        onVoteSuccess={mockOnVoteSuccess}
      />
    );

    expect(screen.getByTestId("vote-submit")).toBeInTheDocument();
    expect(screen.getByTestId("vote-slider")).toBeInTheDocument();
    expect(screen.getByTestId("vote-stats")).toBeInTheDocument();
    expect(screen.getByTestId("stats-credit-scope")).toHaveTextContent(
      ApiWaveCreditScope.Wave
    );
    expect(
      screen.getByRole("button", { name: /numeric/i })
    ).toBeInTheDocument();
  });

  it("allows Explain vote to be turned on before editing", () => {
    render(
      <SingleWaveDropVoteContent
        drop={createMockDrop()}
        size={SingleWaveDropVoteSize.NORMAL}
        onVoteSuccess={mockOnVoteSuccess}
      />
    );

    const rationaleSwitch = screen.getByRole("switch", {
      name: /explain vote/i,
    });
    expect(rationaleSwitch).toHaveAccessibleName("Explain vote");
    expect(rationaleSwitch).not.toBeChecked();
    expect(rationaleSwitch).not.toBeDisabled();
    expect(rationaleSwitch).not.toHaveAttribute("aria-expanded");
    expect(rationaleSwitch).toHaveAttribute("aria-controls");
    expect(rationaleSwitch).toHaveAccessibleDescription(
      /Editing this text turns on Explain vote/i
    );
    expect(
      screen.queryByRole("textbox", { name: /optional rationale reply/i })
    ).not.toBeInTheDocument();

    fireEvent.click(rationaleSwitch);

    expect(rationaleSwitch).toBeChecked();
    expect(rationaleSwitch).not.toHaveAttribute("aria-expanded");
    expect(
      screen.getByRole("textbox", { name: /optional rationale reply/i })
    ).toBeInTheDocument();
    expect(screen.getByTestId("vote-submit")).toHaveAttribute(
      "data-submit-label",
      ""
    );
    expect(screen.getByTestId("new-rating")).toHaveTextContent("50");
  });

  it("preserves a rationale draft when the field is hidden and shown again", () => {
    render(
      <SingleWaveDropVoteContent
        drop={createMockDrop()}
        size={SingleWaveDropVoteSize.NORMAL}
        onVoteSuccess={mockOnVoteSuccess}
      />
    );

    const rationaleSwitch = screen.getByRole("switch", {
      name: /explain vote/i,
    });
    fireEvent.click(rationaleSwitch);

    const rationaleTextarea = screen.getByRole("textbox", {
      name: /optional rationale reply/i,
    });

    fireEvent.change(rationaleTextarea, {
      target: {
        value: `${(rationaleTextarea as HTMLTextAreaElement).value}Reason`,
      },
    });
    expect(rationaleSwitch).toBeChecked();

    fireEvent.click(rationaleSwitch);
    expect(rationaleSwitch).not.toBeChecked();
    expect(
      screen.queryByRole("textbox", { name: /optional rationale reply/i })
    ).not.toBeInTheDocument();

    fireEvent.click(rationaleSwitch);
    expect(
      (
        screen.getByRole("textbox", {
          name: /optional rationale reply/i,
        }) as HTMLTextAreaElement
      ).value
    ).toContain("Reason");
  });

  it("blocks an enabled reply after all prefilled text is deleted", () => {
    render(
      <SingleWaveDropVoteContent
        drop={createMockDrop()}
        size={SingleWaveDropVoteSize.NORMAL}
        onVoteSuccess={mockOnVoteSuccess}
      />
    );

    const rationaleSwitch = screen.getByRole("switch", {
      name: "Explain vote",
    });
    fireEvent.click(rationaleSwitch);

    const rationaleTextarea = screen.getByRole("textbox", {
      name: /optional rationale reply/i,
    });
    fireEvent.change(rationaleTextarea, { target: { value: "" } });

    expect(rationaleSwitch).toBeChecked();
    expect(screen.getByTestId("submit-block-reason")).toHaveTextContent(
      "Add rationale text or turn Explain vote off."
    );
    expect(rationaleTextarea).toHaveAccessibleDescription(
      /Add rationale text or turn Explain vote off/i
    );
    expect(rationaleSwitch).toHaveAccessibleDescription(
      /Add rationale text or turn Explain vote off/i
    );
  });

  it("hides rationale controls when the voter cannot reply in the wave", () => {
    const drop = createMockDrop({
      wave: {
        id: "wave-123",
        name: "Test Wave",
        voting_credit_type: ApiWaveCreditType.Tdh,
        authenticated_user_eligible_to_chat: false,
      } as any,
    });

    render(
      <SingleWaveDropVoteContent
        drop={drop}
        size={SingleWaveDropVoteSize.NORMAL}
        onVoteSuccess={mockOnVoteSuccess}
      />
    );

    expect(
      screen.queryByRole("textbox", { name: /optional rationale reply/i })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("switch", { name: /explain vote/i })
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("vote-submit")).toHaveAttribute(
      "data-submit-label",
      ""
    );
  });

  it("uses confirmed submission mode by default", () => {
    const drop = createMockDrop();

    render(
      <SingleWaveDropVoteContent
        drop={drop}
        size={SingleWaveDropVoteSize.NORMAL}
        onVoteSuccess={mockOnVoteSuccess}
      />
    );

    expect(screen.getByTestId("vote-submit")).toHaveAttribute(
      "data-submission-mode",
      SingleWaveDropVoteSubmissionMode.WAIT_FOR_CONFIRMATION
    );
    expect(screen.getByTestId("vote-submit")).toHaveAttribute(
      "data-has-request-started",
      "false"
    );
  });

  it("passes background submission mode and request-start callback", () => {
    const drop = createMockDrop();
    const onVoteRequestStarted = jest.fn();

    render(
      <SingleWaveDropVoteContent
        drop={drop}
        size={SingleWaveDropVoteSize.NORMAL}
        onVoteRequestStarted={onVoteRequestStarted}
        submissionMode={SingleWaveDropVoteSubmissionMode.BACKGROUND_AFTER_AUTH}
      />
    );

    expect(screen.getByTestId("vote-submit")).toHaveAttribute(
      "data-submission-mode",
      SingleWaveDropVoteSubmissionMode.BACKGROUND_AFTER_AUTH
    );
    expect(screen.getByTestId("vote-submit")).toHaveAttribute(
      "data-has-request-started",
      "true"
    );
  });

  it("passes drop-scoped voting power to stats in normal and mini modes", () => {
    const drop = createMockDrop({
      wave: {
        id: "wave-123",
        name: "Test Wave",
        voting_credit_type: ApiWaveCreditType.Tdh,
        voting_credit_scope: ApiWaveCreditScope.Drop,
      } as any,
    });

    const { unmount } = render(
      <SingleWaveDropVoteContent
        drop={drop}
        size={SingleWaveDropVoteSize.NORMAL}
        onVoteSuccess={mockOnVoteSuccess}
      />
    );

    expect(screen.getByTestId("stats-credit-scope")).toHaveTextContent(
      ApiWaveCreditScope.Drop
    );

    unmount();

    render(
      <SingleWaveDropVoteContent
        drop={drop}
        size={SingleWaveDropVoteSize.MINI}
        onVoteSuccess={mockOnVoteSuccess}
      />
    );

    expect(screen.getByTestId("stats-credit-scope")).toHaveTextContent(
      ApiWaveCreditScope.Drop
    );
  });

  it("shows a saved inline vote immediately without submitting it", () => {
    const drop = createMockDrop();
    drop.wave.authenticated_user_eligible_to_vote = true;
    render(
      <SingleWaveDropVoteContent
        drop={drop}
        size={SingleWaveDropVoteSize.MINI}
        onVoteSuccess={mockOnVoteSuccess}
      />
    );
    expect(screen.queryByRole("button", { name: "Edit vote" })).toBeNull();
    expect(screen.getByTestId("numeric-input")).toHaveValue("50");
    expect(screen.getByTestId("current-rating")).toHaveTextContent("50");
    fireEvent.click(screen.getByRole("button", { name: "Slider" }));
    expect(screen.getByTestId("slider-value")).toHaveTextContent("50");
    expect(screen.getByTestId("vote-submit")).toBeInTheDocument();
    expect(mockOnVoteSuccess).not.toHaveBeenCalled();
  });

  it("keeps the inline input focused after a saved vote resets and changes again", () => {
    const renderVote = (rating: number) => {
      const drop = createMockDrop({
        context_profile_context: {
          rating,
          min_rating: 0,
          max_rating: 100,
          reaction: null,
          boosted: false,
          bookmarked: false,
          curatable: false,
          curated: false,
        },
      });
      drop.wave.authenticated_user_eligible_to_vote = true;
      return (
        <SingleWaveDropVoteContent
          drop={drop}
          size={SingleWaveDropVoteSize.MINI}
          onVoteSuccess={mockOnVoteSuccess}
        />
      );
    };
    const { rerender } = render(renderVote(50));
    const input = screen.getByTestId("numeric-input");
    expect(input).toHaveValue("50");
    input.focus();
    rerender(renderVote(0));
    expect(input).toHaveFocus();
    expect(input).toHaveValue("0");
    rerender(renderVote(25));
    expect(input).toHaveFocus();
    expect(input).toHaveValue("25");
  });

  it("initializes with current vote value from drop context", () => {
    const drop = createMockDrop({
      context_profile_context: {
        rating: 75,
        min_rating: 0,
        max_rating: 100,
      },
    });

    render(
      <SingleWaveDropVoteContent
        drop={drop}
        size={SingleWaveDropVoteSize.NORMAL}
        onVoteSuccess={mockOnVoteSuccess}
      />
    );

    expect(screen.getByTestId("slider-value")).toHaveTextContent("75");
    expect(screen.getByTestId("new-rating")).toHaveTextContent("75");
  });

  it("keeps a legacy negative vote while using zero as the effective minimum", () => {
    const drop = createMockDrop({
      context_profile_context: {
        rating: -5,
        min_rating: -10,
        max_rating: 10,
      },
      wave: {
        id: "wave-123",
        name: "Test Wave",
        voting_credit_type: ApiWaveCreditType.Tdh,
        forbid_negative_votes: true,
      } as any,
    });

    render(
      <SingleWaveDropVoteContent
        drop={drop}
        size={SingleWaveDropVoteSize.NORMAL}
        onVoteSuccess={mockOnVoteSuccess}
      />
    );

    expect(screen.getByTestId("slider-value")).toHaveTextContent("-5");
    expect(screen.getByTestId("slider-input")).toHaveAttribute("min", "0");
    expect(screen.getByTestId("new-rating")).toHaveTextContent("-5");
    expect(screen.getByTestId("submit-block-reason")).toHaveTextContent(
      "Change this vote before submitting."
    );

    fireEvent.click(screen.getByRole("button", { name: /submit vote/i }));

    expect(mockOnVoteSuccess).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: /numeric/i }));

    const numericInput = screen.getByTestId("numeric-input");
    expect(numericInput).toHaveAttribute("min", "0");
    expect((numericInput as HTMLInputElement).value).toBe("-5");

    fireEvent.change(numericInput, { target: { value: "0" } });

    expect(screen.getByTestId("new-rating")).toHaveTextContent("0");
    expect(screen.getByTestId("submit-block-reason").textContent).toBe("");

    fireEvent.click(screen.getByRole("button", { name: /submit vote/i }));

    expect(mockOnVoteSuccess).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("current-rating")).toHaveTextContent("0");
  });

  it("keeps a positive API minimum when negative votes are forbidden", () => {
    const drop = createMockDrop({
      context_profile_context: {
        rating: 5,
        min_rating: 10,
        max_rating: 100,
      },
      wave: {
        id: "wave-123",
        name: "Test Wave",
        voting_credit_type: ApiWaveCreditType.Tdh,
        forbid_negative_votes: true,
      } as any,
    });

    render(
      <SingleWaveDropVoteContent
        drop={drop}
        size={SingleWaveDropVoteSize.NORMAL}
        onVoteSuccess={mockOnVoteSuccess}
      />
    );

    expect(screen.getByTestId("slider-value")).toHaveTextContent("5");
    expect(screen.getByTestId("slider-input")).toHaveAttribute("min", "10");
    expect(screen.getByTestId("new-rating")).toHaveTextContent("5");
    expect(screen.getByTestId("submit-block-reason")).toHaveTextContent(
      "Change this vote before submitting."
    );

    fireEvent.click(screen.getByRole("button", { name: /submit vote/i }));

    expect(mockOnVoteSuccess).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: /numeric/i }));

    const numericInput = screen.getByTestId("numeric-input");
    expect(numericInput).toHaveAttribute("min", "10");
    expect((numericInput as HTMLInputElement).value).toBe("5");

    fireEvent.change(numericInput, { target: { value: "7" } });

    expect((numericInput as HTMLInputElement).value).toBe("10");
    expect(screen.getByTestId("new-rating")).toHaveTextContent("10");
    expect(screen.getByTestId("submit-block-reason").textContent).toBe("");

    fireEvent.click(screen.getByRole("button", { name: /submit vote/i }));

    expect(mockOnVoteSuccess).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("current-rating")).toHaveTextContent("10");
  });

  it("accepts the slider boundary for a legacy negative vote", () => {
    const drop = createMockDrop({
      context_profile_context: {
        rating: -5,
        min_rating: -10,
        max_rating: 10,
      },
      wave: {
        id: "wave-123",
        name: "Test Wave",
        voting_credit_type: ApiWaveCreditType.Tdh,
        forbid_negative_votes: true,
      } as any,
    });

    render(
      <SingleWaveDropVoteContent
        drop={drop}
        size={SingleWaveDropVoteSize.NORMAL}
        onVoteSuccess={mockOnVoteSuccess}
      />
    );

    expect(screen.getByTestId("slider-value")).toHaveTextContent("-5");
    expect(screen.getByTestId("new-rating")).toHaveTextContent("-5");
    expect(screen.getByTestId("submit-block-reason")).toHaveTextContent(
      "Change this vote before submitting."
    );

    fireEvent.click(screen.getByRole("button", { name: /submit vote/i }));

    expect(mockOnVoteSuccess).not.toHaveBeenCalled();

    const sliderInput = screen.getByTestId("slider-input");
    expect((sliderInput as HTMLInputElement).value).toBe("0");

    fireEvent.click(sliderInput);

    expect(screen.getByTestId("new-rating")).toHaveTextContent("0");
    expect(screen.getByTestId("submit-block-reason").textContent).toBe("");

    fireEvent.click(screen.getByRole("button", { name: /submit vote/i }));

    expect(mockOnVoteSuccess).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("current-rating")).toHaveTextContent("0");
  });

  it("accepts the slider boundary for a loaded vote below a positive API minimum", () => {
    const drop = createMockDrop({
      context_profile_context: {
        rating: 5,
        min_rating: 10,
        max_rating: 100,
      },
      wave: {
        id: "wave-123",
        name: "Test Wave",
        voting_credit_type: ApiWaveCreditType.Tdh,
        forbid_negative_votes: true,
      } as any,
    });

    render(
      <SingleWaveDropVoteContent
        drop={drop}
        size={SingleWaveDropVoteSize.NORMAL}
        onVoteSuccess={mockOnVoteSuccess}
      />
    );

    expect(screen.getByTestId("slider-value")).toHaveTextContent("5");
    expect(screen.getByTestId("new-rating")).toHaveTextContent("5");
    expect(screen.getByTestId("submit-block-reason")).toHaveTextContent(
      "Change this vote before submitting."
    );

    fireEvent.click(screen.getByRole("button", { name: /submit vote/i }));

    expect(mockOnVoteSuccess).not.toHaveBeenCalled();

    const sliderInput = screen.getByTestId("slider-input");
    expect((sliderInput as HTMLInputElement).value).toBe("10");

    fireEvent.click(sliderInput);

    expect(screen.getByTestId("new-rating")).toHaveTextContent("10");
    expect(screen.getByTestId("submit-block-reason").textContent).toBe("");

    fireEvent.click(screen.getByRole("button", { name: /submit vote/i }));

    expect(mockOnVoteSuccess).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("current-rating")).toHaveTextContent("10");
  });

  it("treats empty and lone minus drafts as invalid submit values", () => {
    const drop = createMockDrop({
      context_profile_context: {
        rating: 1,
        min_rating: -10,
        max_rating: 10,
      },
    });

    render(
      <SingleWaveDropVoteContent
        drop={drop}
        size={SingleWaveDropVoteSize.NORMAL}
        onVoteSuccess={mockOnVoteSuccess}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: /numeric/i }));

    const numericInput = screen.getByTestId("numeric-input");

    fireEvent.change(numericInput, { target: { value: "" } });

    expect(screen.getByTestId("new-rating")).toHaveTextContent("NaN");
    expect(screen.getByTestId("submit-block-reason").textContent).toBe("");

    fireEvent.change(numericInput, { target: { value: "-" } });

    expect(screen.getByTestId("new-rating")).toHaveTextContent("NaN");
    expect(screen.getByTestId("submit-block-reason").textContent).toBe("");
  });

  it("starts in slider mode by default", () => {
    const drop = createMockDrop();

    render(
      <SingleWaveDropVoteContent
        drop={drop}
        size={SingleWaveDropVoteSize.NORMAL}
        onVoteSuccess={mockOnVoteSuccess}
      />
    );

    expect(screen.getByTestId("vote-slider")).toBeInTheDocument();
    expect(screen.queryByTestId("vote-input")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Slider" })).toHaveAttribute(
      "aria-pressed",
      "true"
    );
    expect(screen.getByRole("button", { name: "Numeric" })).toHaveAttribute(
      "aria-pressed",
      "false"
    );
  });

  it("toggles between slider and numeric input modes", () => {
    const drop = createMockDrop();

    render(
      <SingleWaveDropVoteContent
        drop={drop}
        size={SingleWaveDropVoteSize.NORMAL}
        onVoteSuccess={mockOnVoteSuccess}
      />
    );

    const toggleButton = screen.getByRole("button", { name: /numeric/i });

    // Initially in slider mode
    expect(screen.getByTestId("vote-slider")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Slider" })).toHaveAttribute(
      "aria-pressed",
      "true"
    );

    // Toggle to numeric mode
    fireEvent.click(toggleButton);

    expect(screen.getByTestId("vote-input")).toBeInTheDocument();
    expect(screen.queryByTestId("vote-slider")).not.toBeInTheDocument();
    expect(toggleButton).toHaveAttribute("aria-pressed", "true");

    // Toggle back to slider mode
    const sliderButton = screen.getByRole("button", { name: /slider/i });
    fireEvent.click(sliderButton);

    expect(screen.getByTestId("vote-slider")).toBeInTheDocument();
    expect(screen.queryByTestId("vote-input")).not.toBeInTheDocument();
    expect(sliderButton).toHaveAttribute("aria-pressed", "true");
    expect(toggleButton).toHaveAttribute("aria-pressed", "false");
  });

  it("updates vote value when slider changes", () => {
    const drop = createMockDrop();

    render(
      <SingleWaveDropVoteContent
        drop={drop}
        size={SingleWaveDropVoteSize.NORMAL}
        onVoteSuccess={mockOnVoteSuccess}
      />
    );

    const sliderInput = screen.getByTestId("slider-input");
    fireEvent.change(sliderInput, { target: { value: "80" } });

    expect(screen.getByTestId("slider-value")).toHaveTextContent("80");
    expect(screen.getByTestId("new-rating")).toHaveTextContent("80");
  });

  it("updates vote value when numeric input changes", () => {
    const drop = createMockDrop();

    render(
      <SingleWaveDropVoteContent
        drop={drop}
        size={SingleWaveDropVoteSize.NORMAL}
        onVoteSuccess={mockOnVoteSuccess}
      />
    );

    // Switch to numeric mode
    const toggleButton = screen.getByRole("button", { name: /numeric/i });
    fireEvent.click(toggleButton);

    const numericInput = screen.getByTestId("numeric-input");
    fireEvent.change(numericInput, { target: { value: "85" } });

    expect(screen.getByTestId("new-rating")).toHaveTextContent("85");
  });

  it.each([
    { credit: ApiWaveCreditType.CardSetTdh, label: "Kartenset-TDH" },
    { credit: ApiWaveCreditType.TdhPlusXtdh, label: "TDH" },
    { credit: ApiWaveCreditType.Rep, label: "Rep" },
    { credit: "FUTURE_CREDIT", label: "Stimmen" },
  ])(
    "shows $label for $credit throughout the German vote form",
    ({ credit, label }) => {
      const languages = jest.spyOn(globalThis.navigator, "languages", "get");
      try {
        languages.mockReturnValue(["de-DE"]);
        const drop = createMockDrop();
        Object.assign(drop.wave, { voting_credit_type: credit });
        render(
          <SingleWaveDropVoteContent
            drop={drop}
            size={SingleWaveDropVoteSize.NORMAL}
          />
        );
        expect(screen.getByTestId("slider-credit-type")).toHaveTextContent(
          label
        );
        expect(screen.getByTestId("stats-credit-type")).toHaveTextContent(
          label
        );
        expect(screen.getByTestId("vote-submit")).toHaveAttribute(
          "data-credit-type",
          label
        );
        fireEvent.click(screen.getByRole("button", { name: "Numerisch" }));
        expect(screen.getByTestId("input-credit-type")).toHaveTextContent(
          label
        );
      } finally {
        languages.mockRestore();
      }
    }
  );

  it("passes correct vote bounds and label to slider component", () => {
    const drop = createMockDrop({
      context_profile_context: {
        rating: 30,
        min_rating: 10,
        max_rating: 90,
      },
      wave: {
        id: "wave-123",
        name: "Test Wave",
        voting_credit_type: ApiWaveCreditType.Rep,
      },
    });

    render(
      <SingleWaveDropVoteContent
        drop={drop}
        size={SingleWaveDropVoteSize.NORMAL}
        onVoteSuccess={mockOnVoteSuccess}
      />
    );

    expect(screen.getByTestId("slider-input")).toHaveAttribute("min", "10");
    expect(screen.getByTestId("slider-input")).toHaveAttribute("max", "90");
    expect(screen.getByTestId("slider-input")).toHaveAttribute("value", "30");
    expect(screen.getByTestId("slider-credit-type")).toHaveTextContent("Rep");
  });

  it("passes correct props to numeric input component", () => {
    const drop = createMockDrop({
      context_profile_context: {
        rating: 40,
        min_rating: 5,
        max_rating: 95,
      },
      wave: {
        id: "wave-123",
        name: "Test Wave",
        voting_credit_type: ApiWaveCreditType.Rep,
      },
    });

    render(
      <SingleWaveDropVoteContent
        drop={drop}
        size={SingleWaveDropVoteSize.NORMAL}
        onVoteSuccess={mockOnVoteSuccess}
      />
    );

    // Switch to numeric mode
    const toggleButton = screen.getByRole("button", { name: /numeric/i });
    fireEvent.click(toggleButton);

    expect(screen.getByTestId("numeric-input")).toHaveAttribute("min", "5");
    expect(screen.getByTestId("numeric-input")).toHaveAttribute("max", "95");
    expect(screen.getByTestId("numeric-input")).toHaveAttribute("value", "40");
    expect(screen.getByTestId("input-credit-type")).toHaveTextContent("Rep");
  });

  it("passes correct props to stats component", () => {
    const drop = createMockDrop({
      context_profile_context: {
        rating: 60,
        min_rating: 0,
        max_rating: 120,
      },
      wave: {
        id: "wave-123",
        name: "Test Wave",
        voting_credit_type: ApiWaveCreditType.Tdh,
      },
    });

    render(
      <SingleWaveDropVoteContent
        drop={drop}
        size={SingleWaveDropVoteSize.NORMAL}
        onVoteSuccess={mockOnVoteSuccess}
      />
    );

    expect(screen.getByTestId("current-rating")).toHaveTextContent("60");
    expect(screen.getByTestId("max-rating")).toHaveTextContent("120");
    expect(screen.getByTestId("stats-credit-type")).toHaveTextContent("TDH");
  });

  it("handles submit via numeric input enter key", async () => {
    const drop = createMockDrop();

    render(
      <SingleWaveDropVoteContent
        drop={drop}
        size={SingleWaveDropVoteSize.NORMAL}
        onVoteSuccess={mockOnVoteSuccess}
      />
    );

    // Switch to numeric mode
    const toggleButton = screen.getByRole("button", { name: /numeric/i });
    fireEvent.click(toggleButton);

    const numericInput = screen.getByTestId("numeric-input");
    fireEvent.keyPress(numericInput, { key: "Enter", code: "Enter" });

    // The submit functionality is tested via the mocked component
    expect(screen.getByTestId("vote-input")).toBeInTheDocument();
  });

  it("updates vote value when drop context changes", () => {
    const drop = createMockDrop({
      context_profile_context: {
        rating: 25,
        min_rating: 0,
        max_rating: 100,
      },
    });

    const { rerender } = render(
      <SingleWaveDropVoteContent
        drop={drop}
        size={SingleWaveDropVoteSize.NORMAL}
        onVoteSuccess={mockOnVoteSuccess}
      />
    );

    expect(screen.getByTestId("slider-value")).toHaveTextContent("25");

    // Update the drop with new rating
    const updatedDrop = createMockDrop({
      context_profile_context: {
        rating: 75,
        min_rating: 0,
        max_rating: 100,
      },
    });

    rerender(
      <SingleWaveDropVoteContent
        drop={updatedDrop}
        size={SingleWaveDropVoteSize.NORMAL}
        onVoteSuccess={mockOnVoteSuccess}
      />
    );

    expect(screen.getByTestId("slider-value")).toHaveTextContent("75");
  });

  it("handles missing context profile gracefully", () => {
    const drop = createMockDrop({
      context_profile_context: null,
    });

    render(
      <SingleWaveDropVoteContent
        drop={drop}
        size={SingleWaveDropVoteSize.NORMAL}
        onVoteSuccess={mockOnVoteSuccess}
      />
    );

    expect(screen.getByTestId("slider-value")).toHaveTextContent("0");
    expect(screen.getByTestId("new-rating")).toHaveTextContent("0");
    expect(screen.getByTestId("current-rating")).toHaveTextContent("0");
  });

  it("renders vote controls as a native group", () => {
    const drop = createMockDrop();

    render(
      <SingleWaveDropVoteContent
        drop={drop}
        size={SingleWaveDropVoteSize.NORMAL}
        onVoteSuccess={mockOnVoteSuccess}
      />
    );

    expect(
      screen.getByRole("group", { name: "Vote controls" })
    ).toBeInTheDocument();
  });

  it("shows the selected MINI mode without adding reply controls", () => {
    const drop = createMockDrop();

    render(
      <SingleWaveDropVoteContent
        drop={drop}
        size={SingleWaveDropVoteSize.MINI}
        onVoteSuccess={mockOnVoteSuccess}
      />
    );

    // Mini mode starts in numeric mode.
    const numericButton = screen.getByRole("button", { name: "Numeric" });
    expect(numericButton).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("vote-input")).toBeInTheDocument();
    expect(
      screen.queryByRole("switch", { name: "Explain vote" })
    ).not.toBeInTheDocument();

    // Switch to slider mode
    const toggleButton = screen.getByRole("button", { name: /slider/i });
    fireEvent.click(toggleButton);

    expect(toggleButton).toHaveAttribute("aria-pressed", "true");
    expect(numericButton).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByTestId("vote-slider")).toBeInTheDocument();
    expect(
      screen.queryByRole("switch", { name: "Explain vote" })
    ).not.toBeInTheDocument();
  });

  it("calls onVoteSuccess when vote is submitted successfully", () => {
    const drop = createMockDrop();

    render(
      <SingleWaveDropVoteContent
        drop={drop}
        size={SingleWaveDropVoteSize.NORMAL}
        onVoteSuccess={mockOnVoteSuccess}
      />
    );

    const submitButton = screen.getByRole("button", { name: /submit vote/i });
    fireEvent.click(submitButton);

    expect(mockOnVoteSuccess).toHaveBeenCalled();
  });

  it("updates displayed vote stats without broadly invalidating drops", () => {
    const drop = createMockDrop();
    const invalidateDrops = jest.fn();

    render(
      <ReactQueryWrapperContext.Provider value={{ invalidateDrops } as any}>
        <SingleWaveDropVoteContent
          drop={drop}
          size={SingleWaveDropVoteSize.NORMAL}
          onVoteSuccess={mockOnVoteSuccess}
        />
      </ReactQueryWrapperContext.Provider>
    );

    expect(screen.getByTestId("current-rating")).toHaveTextContent("50");

    const sliderInput = screen.getByTestId("slider-input");
    fireEvent.change(sliderInput, { target: { value: "88" } });
    fireEvent.click(screen.getByRole("button", { name: /submit vote/i }));

    expect(screen.getByTestId("current-rating")).toHaveTextContent("88");
    expect(screen.getByTestId("new-rating")).toHaveTextContent("88");
    expect(invalidateDrops).not.toHaveBeenCalled();
  });

  it("works with different SingleWaveDropVoteSize values", () => {
    const drop = createMockDrop();

    const { rerender } = render(
      <SingleWaveDropVoteContent
        drop={drop}
        size={SingleWaveDropVoteSize.NORMAL}
        onVoteSuccess={mockOnVoteSuccess}
      />
    );

    expect(screen.getByTestId("vote-slider")).toBeInTheDocument();

    rerender(
      <SingleWaveDropVoteContent
        drop={drop}
        size={SingleWaveDropVoteSize.COMPACT}
        onVoteSuccess={mockOnVoteSuccess}
      />
    );

    expect(screen.getByTestId("vote-slider")).toBeInTheDocument();
  });
});
