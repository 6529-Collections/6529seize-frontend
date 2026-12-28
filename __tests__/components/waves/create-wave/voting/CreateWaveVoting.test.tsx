import { saveLanguagePreference } from "@/i18n/languagePreference";
import { t } from "@/i18n/messages";
import { useState } from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import CreateWaveVoting from "@/components/waves/create-wave/voting/CreateWaveVoting";
import { ApiWaveType } from "@/generated/models/ApiWaveType";
import { ApiWaveCreditScope } from "@/generated/models/ApiWaveCreditScope";
import { ApiWaveCreditType } from "@/generated/models/ApiWaveCreditType";
import { CREATE_WAVE_VALIDATION_ERROR } from "@/helpers/waves/create-wave.validation";

const mockTimeWeightedVoting = jest.fn(
  (props: {
    config: {
      enabled: boolean;
      averagingInterval: number;
      averagingIntervalUnit: "minutes" | "hours";
    };
    errorMessage?: string;
    showToggle?: boolean;
    onChange: (config: {
      enabled: boolean;
      averagingInterval: number;
      averagingIntervalUnit: "minutes" | "hours";
    }) => void;
  }) => (
    <button
      type="button"
      data-testid="time-weighted"
      data-enabled={String(props.config.enabled)}
      data-show-toggle={
        props.showToggle === undefined ? "" : String(props.showToggle)
      }
      onClick={() => props.onChange({ ...props.config, enabled: true })}
    >
      {props.errorMessage}
    </button>
  )
);
const mockNegativeVotingToggle = jest.fn(
  (props: {
    allowNegativeVotes: boolean;
    onChange: (allowNegativeVotes: boolean) => void;
    isDisabled?: boolean;
  }) => (
    <button
      type="button"
      data-testid="negative"
      data-disabled={props.isDisabled}
      onClick={() => props.onChange(!props.allowNegativeVotes)}
    >
      {String(props.allowNegativeVotes)}
    </button>
  )
);

jest.mock(
  "@/components/utils/radio/CommonBorderedRadioButton",
  () => (props: any) => (
    <label data-testid={`radio-${props.type}`}>
      <input
        type="radio"
        name={props.name}
        aria-label={props.ariaLabel}
        checked={props.selected === props.type}
        onChange={() => props.onChange(props.type)}
      />
      {props.children}
    </label>
  )
);

jest.mock(
  "@/components/waves/create-wave/voting/CreateWaveVotingRep",
  () => () => <div data-testid="rep" />
);
jest.mock(
  "@/components/waves/create-wave/voting/MemeCardSetPicker",
  () =>
    (props: {
      creditNfts: unknown[];
      memeCount: number | null;
      isMemeCountLoading: boolean;
      isMemeCountError: boolean;
    }) => (
      <div
        data-testid="meme-card-set-picker"
        data-meme-count={props.memeCount ?? ""}
        data-loading={props.isMemeCountLoading}
        data-error={props.isMemeCountError}
      >
        {props.creditNfts.length}
      </div>
    )
);
jest.mock(
  "@/components/waves/create-wave/voting/NegativeVotingToggle",
  () =>
    (props: {
      allowNegativeVotes: boolean;
      onChange: (allowNegativeVotes: boolean) => void;
      isDisabled?: boolean;
    }) =>
      mockNegativeVotingToggle(props)
);
jest.mock(
  "@/components/waves/create-wave/voting/TimeWeightedVoting",
  () =>
    (props: {
      config: {
        enabled: boolean;
        averagingInterval: number;
        averagingIntervalUnit: "minutes" | "hours";
      };
      errorMessage?: string;
      showToggle?: boolean;
      onChange: (config: {
        enabled: boolean;
        averagingInterval: number;
        averagingIntervalUnit: "minutes" | "hours";
      }) => void;
    }) =>
      mockTimeWeightedVoting(props)
);

describe("CreateWaveVoting", () => {
  const baseProps = {
    waveType: ApiWaveType.Rank,
    selectedType: ApiWaveCreditType.Rep,
    category: null,
    profileId: null,
    creditNfts: [],
    creditScope: ApiWaveCreditScope.Wave,
    memeCount: null,
    isMemeCountLoading: false,
    isMemeCountError: false,
    allowNegativeVotes: true,
    maxVotesPerIdentityPerDrop: null,
    approvalThreshold: null,
    approvalThresholdTimeMs: null,
    errors: [],
    onTypeChange: jest.fn(),
    setCategory: jest.fn(),
    setProfileId: jest.fn(),
    setCreditNfts: jest.fn(),
    onCreditScopeChange: jest.fn(),
    onAllowNegativeVotesChange: jest.fn(),
    setMaxVotesPerIdentityPerDrop: jest.fn(),
    setApprovalThreshold: jest.fn(),
    setApprovalThresholdTimeMs: jest.fn(),
    timeWeighted: {
      enabled: false,
      averagingInterval: 0,
      averagingIntervalUnit: "minutes",
    } as any,
    onTimeWeightedChange: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  const openAdvancedSettings = () => {
    const advancedButton = screen.getByRole("button", {
      name: /Vote limits/,
    });
    fireEvent.click(advancedButton);
    return advancedButton;
  };

  it("locks historical voting credit rules while leaving vote limits and weighting editable", () => {
    render(<CreateWaveVoting {...baseProps} lockVotingCredits />);
    for (const input of screen.getAllByRole("radio"))
      expect(input).toBeDisabled();
    expect(
      screen.getByText(
        "This decision already has votes, so its voting credit, scope and negative-vote settings can no longer change."
      )
    ).toBeVisible();
    expect(
      screen.getAllByRole("radio")[0]!.closest("fieldset")
    ).toHaveAccessibleDescription(
      "This decision already has votes, so its voting credit, scope and negative-vote settings can no longer change."
    );
    openAdvancedSettings();
    expect(mockNegativeVotingToggle.mock.lastCall?.[0].isDisabled).toBe(true);
    expect(screen.getByTestId("time-weighted")).toBeEnabled();
    expect(
      screen.getByRole("spinbutton", { name: "Vote cap per identity" })
    ).toBeEnabled();
  });

  it("does not explain a credit lock while credits are editable", () => {
    render(<CreateWaveVoting {...baseProps} />);
    expect(screen.queryByText(/already has votes/)).not.toBeInTheDocument();
  });

  it("returns null when no selected type", () => {
    const { container } = render(
      <CreateWaveVoting {...baseProps} selectedType={null} />
    );
    expect(container.firstChild).toBeNull();
    expect(screen.queryByText("Voting power scope")).toBeNull();
  });

  it("keeps rank tuning controls in collapsed advanced settings", () => {
    render(<CreateWaveVoting {...baseProps} />);

    expect(
      screen.getByRole("heading", { level: 2, name: "How Drops are Voted" })
    ).toBeVisible();
    expect(screen.getByTestId("rep")).toBeInTheDocument();
    expect(screen.getByText("Voting power scope")).toBeInTheDocument();
    expect(screen.queryByLabelText("Approval threshold")).toBeNull();
    expect(screen.queryByLabelText("Minimum time above threshold")).toBeNull();
    expect(
      screen.getByRole("button", { name: /Vote limits and behavior/ })
    ).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByTestId("negative")).not.toBeVisible();
    expect(screen.getByTestId("time-weighted")).not.toBeVisible();
    expect(screen.getByLabelText("Vote cap per identity")).not.toBeVisible();

    const advancedButton = openAdvancedSettings();

    expect(advancedButton).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByTestId("negative")).toBeVisible();
    expect(screen.getByTestId("time-weighted")).toBeVisible();
    expect(screen.getByLabelText("Vote cap per identity")).toBeVisible();
    expect(
      screen.getByTestId("max-votes-per-identity-per-drop-setting")
    ).toHaveAttribute("data-surface", "plain");
    expect(
      screen.getByTestId("max-votes-per-identity-per-drop-setting")
    ).not.toHaveClass("tw-rounded-xl", "tw-border", "tw-bg-iron-900");
    expect(screen.queryByTestId("approval-threshold-setting")).toBeNull();
  });

  it.each([
    [ApiWaveType.Rank, "How Drops are Voted"],
    [ApiWaveType.Chat, "How Drops are Rated"],
  ] as const)("labels the %s credit group", (waveType, name) => {
    render(<CreateWaveVoting {...baseProps} waveType={waveType} />);
    const heading = screen.getByRole("heading", { level: 2, name });
    expect(screen.getByRole("group", { name })).toHaveAttribute(
      "aria-labelledby",
      heading.id
    );
  });

  it("describes both decision budgets separately from their names", () => {
    render(<CreateWaveVoting {...baseProps} isCompetition />);
    expect(
      screen.getByRole("radio", { name: "Whole decision" })
    ).toHaveAccessibleDescription(
      "Each identity has one voting budget across this decision."
    );
    expect(
      screen.getByRole("radio", { name: "Each drop" })
    ).toHaveAccessibleDescription(
      "Voting power applies separately to every drop."
    );
  });

  it("renders voting power scope from props", () => {
    render(<CreateWaveVoting {...baseProps} />);

    const wave = screen.getByRole("radio", { name: "Whole wave" });
    expect(wave).toBeChecked();
    expect(wave).toHaveAccessibleDescription(
      "Each identity has one voting budget across the wave."
    );
    expect(wave.closest("label")).toHaveClass(
      "motion-reduce:tw-transition-none"
    );
    expect(screen.getByRole("radio", { name: /^Each drop/ })).not.toBeChecked();
  });

  it("updates voting power scope", async () => {
    const user = userEvent.setup();
    const onCreditScopeChange = jest.fn();

    render(
      <CreateWaveVoting
        {...baseProps}
        onCreditScopeChange={onCreditScopeChange}
      />
    );

    await user.click(screen.getByRole("radio", { name: /^Each drop/ }));

    expect(onCreditScopeChange).toHaveBeenCalledWith(ApiWaveCreditScope.Drop);
  });

  it("passes enabled negative voting props from config", async () => {
    const user = userEvent.setup();
    const onAllowNegativeVotesChange = jest.fn();

    render(
      <CreateWaveVoting
        {...baseProps}
        allowNegativeVotes={false}
        onAllowNegativeVotesChange={onAllowNegativeVotesChange}
      />
    );

    openAdvancedSettings();

    const negativeVotingProps = mockNegativeVotingToggle.mock.calls[0]?.[0];

    expect(negativeVotingProps).toMatchObject({
      allowNegativeVotes: false,
      isDisabled: false,
    });
    expect(negativeVotingProps?.onChange).toBe(onAllowNegativeVotesChange);

    await user.click(screen.getByTestId("negative"));

    expect(onAllowNegativeVotesChange).toHaveBeenCalledWith(true);
  });

  it("invokes onTypeChange when radio clicked", async () => {
    const user = userEvent.setup();
    render(<CreateWaveVoting {...baseProps} />);
    await user.click(screen.getByTestId(`radio-${ApiWaveCreditType.Tdh}`));
    expect(baseProps.onTypeChange).toHaveBeenCalledWith(ApiWaveCreditType.Tdh);
  });

  it("renders compact voting option labels", () => {
    const { rerender } = render(<CreateWaveVoting {...baseProps} />);

    // xTDH is retired: TDH + XTDH and XTDH are not offered.
    expect(
      screen.queryByTestId(`radio-${ApiWaveCreditType.TdhPlusXtdh}`)
    ).toBeNull();
    expect(screen.queryByTestId(`radio-${ApiWaveCreditType.Xtdh}`)).toBeNull();
    expect(
      screen.getByTestId(`radio-${ApiWaveCreditType.Tdh}`)
    ).toHaveTextContent("TDH");
    expect(
      screen.getByTestId(`radio-${ApiWaveCreditType.Rep}`)
    ).toHaveTextContent("Rep");
    expect(
      screen.getByTestId(`radio-${ApiWaveCreditType.CardSetTdh}`)
    ).toHaveTextContent("Memes TDH");
    expect(screen.queryByText(/^By /)).toBeNull();

    rerender(
      <CreateWaveVoting {...baseProps} waveType={ApiWaveType.Approve} />
    );

    expect(
      screen.getByTestId(`radio-${ApiWaveCreditType.CardSetTdh}`)
    ).toHaveTextContent("Memes TDH");
    expect(screen.queryByText(/^By /)).toBeNull();
  });

  it("shows Meme card picker when Meme Card TDH is selected", () => {
    render(
      <CreateWaveVoting
        {...baseProps}
        selectedType={ApiWaveCreditType.CardSetTdh}
        creditNfts={[{ contract: "contract", token_id: 1 }]}
        memeCount={100}
        isMemeCountLoading={true}
        isMemeCountError={false}
      />
    );

    expect(screen.getByTestId("meme-card-set-picker")).toHaveTextContent("1");
    expect(screen.getByTestId("meme-card-set-picker")).toHaveAttribute(
      "data-meme-count",
      "100"
    );
    expect(screen.getByTestId("meme-card-set-picker")).toHaveAttribute(
      "data-loading",
      "true"
    );
    expect(screen.getByTestId("meme-card-set-picker")).toHaveAttribute(
      "data-error",
      "false"
    );
    expect(screen.queryByTestId("rep")).toBeNull();
  });

  it("omits negative voting for chat waves", () => {
    render(<CreateWaveVoting {...baseProps} waveType={ApiWaveType.Chat} />);
    expect(screen.queryByTestId("negative")).toBeNull();
    expect(screen.queryByLabelText("Vote cap per identity")).toBeNull();
    expect(screen.queryByTestId("time-weighted")).toBeNull();
    expect(screen.queryByLabelText("Approval threshold")).toBeNull();
    expect(screen.queryByLabelText("Minimum time above threshold")).toBeNull();
    expect(screen.queryByTestId("create-wave-voting-settings-grid")).toBeNull();
  });

  it("renders approve voting settings with independent timing controls by default", () => {
    render(<CreateWaveVoting {...baseProps} waveType={ApiWaveType.Approve} />);
    const settingsGrid = screen.getByTestId("create-wave-voting-settings-grid");
    const voteCapInput = screen.getByLabelText("Vote cap per identity");
    const thresholdInput = screen.getByLabelText("Approval threshold");

    expect(settingsGrid).toHaveClass("tw-grid-cols-1");
    expect(settingsGrid).not.toHaveClass("sm:tw-grid-cols-2");
    expect(settingsGrid).toContainElement(thresholdInput);
    expect(settingsGrid).not.toContainElement(voteCapInput);
    expect(thresholdInput).toBeVisible();
    expect(voteCapInput).not.toBeVisible();

    openAdvancedSettings();

    expect(voteCapInput).toBeVisible();
    expect(screen.getByTestId("time-weighted")).toHaveAttribute(
      "data-enabled",
      "false"
    );
    expect(screen.getByText("Approval hold")).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: /^No hold/ })).toBeChecked();
    expect(
      screen.getByRole("radio", { name: /^Require hold time/ })
    ).not.toBeChecked();
    expect(screen.queryByLabelText("Minimum time above threshold")).toBeNull();
    expect(screen.queryByTestId("approval-hold-detail")).toBeNull();
    expect(
      screen.getByTestId("max-votes-per-identity-per-drop-setting")
    ).toHaveAttribute("data-surface", "plain");
    expect(
      screen.getByTestId("max-votes-per-identity-per-drop-setting")
    ).not.toHaveClass("tw-rounded-xl", "tw-border", "tw-shadow-inner");
    expect(screen.getByTestId("approval-threshold-setting")).toHaveClass(
      "tw-rounded-xl",
      "tw-border-white/5",
      "tw-bg-iron-900/60",
      "tw-shadow-inner"
    );
    expect(
      thresholdInput.compareDocumentPosition(voteCapInput) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
  });

  it("renders approve threshold time when hold is set", () => {
    render(
      <CreateWaveVoting
        {...baseProps}
        waveType={ApiWaveType.Approve}
        approvalThresholdTimeMs={60_000}
      />
    );

    openAdvancedSettings();

    expect(
      screen.getByRole("radio", { name: /^Require hold time/ })
    ).toBeChecked();
    expect(
      screen.getByLabelText("Minimum time above threshold")
    ).toBeInTheDocument();
    expect(screen.getByTestId("approval-hold-detail")).toBeVisible();
    expect(screen.getByTestId("time-weighted")).toBeInTheDocument();
  });

  it("renders approve threshold time when the stored duration is invalid", () => {
    render(
      <CreateWaveVoting
        {...baseProps}
        waveType={ApiWaveType.Approve}
        approvalThresholdTimeMs={0}
      />
    );

    openAdvancedSettings();

    expect(
      screen.getByRole("radio", { name: /^Require hold time/ })
    ).toBeChecked();
    expect(
      screen.getByLabelText("Minimum time above threshold")
    ).toBeInTheDocument();
  });

  it("renders approve time weighted settings separately from approval hold", () => {
    render(
      <CreateWaveVoting
        {...baseProps}
        waveType={ApiWaveType.Approve}
        timeWeighted={{
          enabled: true,
          averagingInterval: 1,
          averagingIntervalUnit: "hours",
        }}
      />
    );

    openAdvancedSettings();

    expect(screen.getByTestId("time-weighted")).toHaveAttribute(
      "data-enabled",
      "true"
    );
    expect(screen.getByRole("radio", { name: /^No hold/ })).toBeChecked();
    expect(screen.queryByLabelText("Minimum time above threshold")).toBeNull();
  });

  it("selecting hold preserves approve time weighted voting", () => {
    const setApprovalThresholdTimeMs = jest.fn();
    const onTimeWeightedChange = jest.fn();

    render(
      <CreateWaveVoting
        {...baseProps}
        waveType={ApiWaveType.Approve}
        setApprovalThresholdTimeMs={setApprovalThresholdTimeMs}
        onTimeWeightedChange={onTimeWeightedChange}
        timeWeighted={{
          enabled: true,
          averagingInterval: 1,
          averagingIntervalUnit: "hours",
        }}
      />
    );

    openAdvancedSettings();

    fireEvent.click(screen.getByRole("radio", { name: /^Require hold time/ }));

    expect(setApprovalThresholdTimeMs).toHaveBeenCalledWith(60_000);
    expect(onTimeWeightedChange).not.toHaveBeenCalled();
  });

  it("selecting time weighted preserves approve threshold time", () => {
    const setApprovalThresholdTimeMs = jest.fn();
    const onTimeWeightedChange = jest.fn();

    render(
      <CreateWaveVoting
        {...baseProps}
        waveType={ApiWaveType.Approve}
        approvalThresholdTimeMs={120_000}
        setApprovalThresholdTimeMs={setApprovalThresholdTimeMs}
        onTimeWeightedChange={onTimeWeightedChange}
      />
    );

    openAdvancedSettings();

    fireEvent.click(screen.getByTestId("time-weighted"));

    expect(setApprovalThresholdTimeMs).not.toHaveBeenCalled();
    expect(onTimeWeightedChange).toHaveBeenCalledWith({
      enabled: true,
      averagingInterval: 0,
      averagingIntervalUnit: "minutes",
    });
  });

  it("selecting no hold clears only approve threshold time", () => {
    const setApprovalThresholdTimeMs = jest.fn();
    const onTimeWeightedChange = jest.fn();

    render(
      <CreateWaveVoting
        {...baseProps}
        waveType={ApiWaveType.Approve}
        approvalThresholdTimeMs={120_000}
        timeWeighted={{
          enabled: true,
          averagingInterval: 1,
          averagingIntervalUnit: "hours",
        }}
        setApprovalThresholdTimeMs={setApprovalThresholdTimeMs}
        onTimeWeightedChange={onTimeWeightedChange}
      />
    );

    openAdvancedSettings();

    fireEvent.click(screen.getByRole("radio", { name: /^No hold/ }));

    expect(setApprovalThresholdTimeMs).toHaveBeenCalledWith(null);
    expect(onTimeWeightedChange).not.toHaveBeenCalled();
  });

  it("updates the interval error in place without changing the averaging period", () => {
    const onTimeWeightedChange = jest.fn();
    const view = render(
      <CreateWaveVoting
        {...baseProps}
        waveType={ApiWaveType.Approve}
        onTimeWeightedChange={onTimeWeightedChange}
        timeWeighted={{
          enabled: true,
          averagingInterval: 2,
          averagingIntervalUnit: "hours",
        }}
        errors={[
          CREATE_WAVE_VALIDATION_ERROR.TIME_WEIGHTED_VOTING_INTERVAL_EXCEEDS_WAVE_DURATION,
        ]}
      />
    );
    try {
      openAdvancedSettings();
      act(() => saveLanguagePreference("fr-FR"));
      expect(screen.getByTestId("time-weighted")).toHaveTextContent(
        t("fr-FR", "waveCreationSettings.voting.intervalDuration")
      );
      expect(onTimeWeightedChange).not.toHaveBeenCalled();
    } finally {
      view.unmount();
      saveLanguagePreference(null);
    }
  });

  it("passes approve time lock duration errors to time weighted voting", () => {
    render(
      <CreateWaveVoting
        {...baseProps}
        waveType={ApiWaveType.Approve}
        timeWeighted={{
          enabled: true,
          averagingInterval: 2,
          averagingIntervalUnit: "hours",
        }}
        errors={[
          CREATE_WAVE_VALIDATION_ERROR.TIME_WEIGHTED_VOTING_INTERVAL_EXCEEDS_WAVE_DURATION,
        ]}
      />
    );

    openAdvancedSettings();

    expect(screen.getByTestId("time-weighted")).toHaveTextContent(
      "This interval is longer than the wave duration. Choose a shorter interval, extend the wave end date, or clear the end date."
    );
  });

  it("updates max votes per identity per drop", async () => {
    const user = userEvent.setup();
    const setMaxVotesPerIdentityPerDrop = jest.fn();

    render(
      <CreateWaveVoting
        {...baseProps}
        setMaxVotesPerIdentityPerDrop={setMaxVotesPerIdentityPerDrop}
      />
    );

    openAdvancedSettings();

    await user.type(screen.getByLabelText("Vote cap per identity"), "1");

    expect(setMaxVotesPerIdentityPerDrop).toHaveBeenCalledWith(1);
  });

  it("updates approval threshold for approve waves", () => {
    const setApprovalThreshold = jest.fn();

    render(
      <CreateWaveVoting
        {...baseProps}
        waveType={ApiWaveType.Approve}
        setApprovalThreshold={setApprovalThreshold}
      />
    );

    fireEvent.change(screen.getByLabelText("Approval threshold"), {
      target: { value: "50" },
    });

    expect(setApprovalThreshold).toHaveBeenCalledWith(50);
  });

  it("updates approval threshold time for approve waves", () => {
    const setApprovalThresholdTimeMs = jest.fn();

    render(
      <CreateWaveVoting
        {...baseProps}
        waveType={ApiWaveType.Approve}
        approvalThresholdTimeMs={60_000}
        setApprovalThresholdTimeMs={setApprovalThresholdTimeMs}
      />
    );

    openAdvancedSettings();

    fireEvent.click(screen.getByLabelText("Minimum time above threshold unit"));
    fireEvent.click(screen.getByRole("option", { name: "Hours" }));
    fireEvent.change(screen.getByLabelText("Minimum time above threshold"), {
      target: { value: "2" },
    });

    expect(setApprovalThresholdTimeMs).toHaveBeenLastCalledWith(7_200_000);
  });

  it("keeps hold timing visible after clearing or entering an invalid duration", () => {
    const thresholdTimeChanges = jest.fn();

    function StatefulVoting() {
      const [approvalThresholdTimeMs, setApprovalThresholdTimeMs] = useState<
        number | null
      >(120_000);
      const [timeWeighted, setTimeWeighted] = useState(baseProps.timeWeighted);

      return (
        <CreateWaveVoting
          {...baseProps}
          waveType={ApiWaveType.Approve}
          approvalThresholdTimeMs={approvalThresholdTimeMs}
          setApprovalThresholdTimeMs={(value) => {
            thresholdTimeChanges(value);
            setApprovalThresholdTimeMs(value);
          }}
          timeWeighted={timeWeighted}
          onTimeWeightedChange={setTimeWeighted}
        />
      );
    }

    render(<StatefulVoting />);

    openAdvancedSettings();

    fireEvent.change(screen.getByLabelText("Minimum time above threshold"), {
      target: { value: "" },
    });

    expect(thresholdTimeChanges).toHaveBeenLastCalledWith(null);
    expect(
      screen.getByRole("radio", { name: /^Require hold time/ })
    ).toBeChecked();
    expect(screen.getByLabelText("Minimum time above threshold")).toHaveValue(
      ""
    );

    fireEvent.change(screen.getByLabelText("Minimum time above threshold"), {
      target: { value: "1.5" },
    });

    expect(thresholdTimeChanges).toHaveBeenLastCalledWith(0);
    expect(
      screen.getByRole("radio", { name: /^Require hold time/ })
    ).toBeChecked();
    expect(screen.getByLabelText("Minimum time above threshold")).toHaveValue(
      "1.5"
    );
  });

  it("shows approval threshold time errors near the field", () => {
    render(
      <CreateWaveVoting
        {...baseProps}
        waveType={ApiWaveType.Approve}
        approvalThresholdTimeMs={60_000}
        errors={[CREATE_WAVE_VALIDATION_ERROR.APPROVAL_THRESHOLD_TIME_INVALID]}
      />
    );

    expect(
      screen.getByRole("button", { name: /Needs attention/ })
    ).toHaveAttribute("aria-expanded", "true");

    expect(
      screen.getByText(
        "Enter a whole number greater than 0, or leave blank for immediate approval."
      )
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText("Minimum time above threshold")
    ).toHaveAttribute("aria-invalid", "true");
  });

  it("explains that hold checks the time-weighted score when both are enabled", () => {
    render(
      <CreateWaveVoting
        {...baseProps}
        waveType={ApiWaveType.Approve}
        approvalThresholdTimeMs={60_000}
        timeWeighted={{
          enabled: true,
          averagingInterval: 1,
          averagingIntervalUnit: "hours",
        }}
      />
    );

    openAdvancedSettings();

    expect(
      screen.getByText(/This hold checks the time-weighted score./)
    ).toBeInTheDocument();
  });

  describe("for a decision on the 6529 Network", () => {
    const creditTypesOffered = () =>
      screen
        .getAllByTestId(/^radio-/)
        .map((radio) => radio.getAttribute("data-testid"));

    it("offers only TDH and Rep credits", () => {
      const { rerender } = render(
        <CreateWaveVoting {...baseProps} chainDecision />
      );

      expect(creditTypesOffered()).toEqual([
        `radio-${ApiWaveCreditType.Tdh}`,
        `radio-${ApiWaveCreditType.Rep}`,
      ]);

      rerender(
        <CreateWaveVoting
          {...baseProps}
          chainDecision
          waveType={ApiWaveType.Approve}
        />
      );

      expect(creditTypesOffered()).toEqual([
        `radio-${ApiWaveCreditType.Tdh}`,
        `radio-${ApiWaveCreditType.Rep}`,
      ]);
    });

    it("shows an approval no time weighting and no hold, even when the draft has both", () => {
      render(
        <CreateWaveVoting
          {...baseProps}
          chainDecision
          waveType={ApiWaveType.Approve}
          approvalThresholdTimeMs={60_000}
          timeWeighted={{
            enabled: true,
            averagingInterval: 1,
            averagingIntervalUnit: "hours",
          }}
        />
      );

      openAdvancedSettings();

      expect(screen.getByLabelText("Vote cap per identity")).toBeVisible();
      expect(screen.getByTestId("negative")).toBeVisible();
      expect(screen.queryByTestId("time-weighted")).toBeNull();
      expect(screen.queryByText("Approval hold")).toBeNull();
      expect(screen.queryByRole("radio", { name: /^No hold/ })).toBeNull();
      expect(
        screen.queryByRole("radio", { name: /^Require hold time/ })
      ).toBeNull();
      expect(screen.queryByTestId("approval-hold-detail")).toBeNull();
      expect(
        screen.queryByLabelText("Minimum time above threshold")
      ).toBeNull();
    });
  });
});
