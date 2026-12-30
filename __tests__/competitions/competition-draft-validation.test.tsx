import type { ReactNode } from "react";
import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
} from "@testing-library/react";
import CompetitionDraftEditor from "@/components/competitions/CompetitionDraftEditor";
import { useWaveConfig } from "@/components/waves/create-wave/hooks/useWaveConfig";
import { competitionFormToDraft } from "@/helpers/competition-config.helpers";
import { ApiWaveType } from "@/generated/models/ApiWaveType";
import type { ApiWave } from "@/generated/models/ApiWave";
import type { ApiCompetition } from "@/generated/models/ApiCompetition";
import type { ApiCompetitionDraftInput } from "@/generated/models/ApiCompetitionDraftInput";
import {
  createCompetition,
  updateCompetition,
  performCompetitionAction,
} from "@/services/api/competitions-api";

let mockConfiguration: ApiCompetitionDraftInput | undefined;
let mockHasEntries = false;
let mockStepProps: {
  lockSubmissionStrategy?: boolean;
  lockOutcomeDefinitions?: boolean;
  lockVotingCredits?: boolean;
} = {};
const mockRequestAuth = jest.fn().mockResolvedValue({ success: true });
// The 6529 Network's publisher in a wave that moved; null where writes stay
// on 6529.io.
let mockChainPublisher: {
  publish: jest.Mock;
  open: jest.Mock;
  busy: boolean;
  done: boolean;
  created: boolean;
  status: ReactNode;
} | null = null;
// What the editor gives the publisher: whenFinal drops its copy of the draft.
let mockPublisherOptions: { whenFinal?: () => void } | undefined;
jest.mock("@/components/competitions/ChainDecisionPublish", () => ({
  useChainDecisionPublisher: (
    _wave: unknown,
    options?: { whenFinal?: () => void }
  ) => {
    mockPublisherOptions = options;
    return mockChainPublisher;
  },
}));
const mockReplace = jest.fn();
jest.mock("next/navigation", () => ({
  useRouter: () => ({ replace: mockReplace }),
}));
jest.mock("@tanstack/react-query", () => ({
  useQuery: () => ({
    data: mockConfiguration,
    isPending: false,
    isError: false,
  }),
  useQueryClient: () => ({}),
}));
jest.mock("@/components/auth/Auth", () => ({
  useAuth: () => ({
    connectedProfile: { handle: "admin" },
    requestAuth: mockRequestAuth,
  }),
}));
jest.mock("@/hooks/groups/useGroupMutations", () => ({
  useGroupMutations: () => ({ submit: jest.fn() }),
}));
jest.mock("@/hooks/competitions/useCompetitionQueries", () => ({
  useCompetitionViewer: () => "admin:self",
  useCompetitionResource: () => ({
    isError: false,
    data: { pages: [{ data: mockHasEntries ? [{}] : [] }] },
  }),
}));
jest.mock("@/components/waves/create-wave/hooks/useMemeCardCount", () => ({
  useMemeCardCount: () => ({}),
}));
jest.mock(
  "@/components/waves/create-wave/hooks/useWaveGroupValidation",
  () => ({ useWaveGroupValidation: () => ({}) })
);
jest.mock(
  "@/components/waves/create-wave/groups/CreateWaveGroup",
  () => () => null
);
jest.mock(
  "@/components/waves/create-wave/overview/CreateWaveDisplaySettings",
  () => () => null
);
jest.mock(
  "@/components/mobile-wrapper-dialog/MobileWrapperConfirmationDialog",
  () => () => null
);
jest.mock("@/components/waves/create-wave/CreateWaveStepContent", () => {
  const Threshold =
    require("@/components/waves/create-wave/voting/CreateWaveVotingThreshold").default;
  const Review =
    require("@/components/waves/create-wave/review/CreateWaveReview").default;
  const Outcomes =
    require("@/components/waves/create-wave/outcomes/CreateWaveOutcomes").default;
  const { CreateWaveStep } = require("@/types/waves.types");
  const {
    CREATE_WAVE_VALIDATION_ERROR,
  } = require("@/helpers/waves/create-wave.validation");
  return {
    __esModule: true,
    default: ({
      controller,
      chatRestricted,
      ...locks
    }: {
      controller: ReturnType<typeof useWaveConfig>;
      chatRestricted?: boolean | undefined;
      lockSubmissionStrategy?: boolean;
      lockOutcomeDefinitions?: boolean;
      lockVotingCredits?: boolean;
    }) => {
      mockStepProps = locks;
      if (controller.step === CreateWaveStep.VOTING)
        return (
          <Threshold
            threshold={controller.config.approval.threshold}
            error={controller.errors.includes(
              CREATE_WAVE_VALIDATION_ERROR.APPROVAL_THRESHOLD_REQUIRED
            )}
            setThreshold={controller.onThresholdChange}
          />
        );
      if (controller.step === CreateWaveStep.REVIEW)
        return (
          <Review
            config={controller.config}
            isCompetition
            chatRestricted={chatRestricted}
            groupsCache={{}}
            description={null}
          />
        );
      if (controller.step === CreateWaveStep.OUTCOMES)
        return (
          <Outcomes
            outcomes={controller.config.outcomes}
            outcomeType={controller.selectedOutcomeType}
            waveType={controller.config.overview.type}
            errors={controller.errors}
            dates={controller.config.dates}
            display={controller.config.display}
            maxWinners={controller.config.approval.maxWinners}
            setOutcomeType={controller.onOutcomeTypeChange}
            setOutcomes={controller.setOutcomes}
            setDisplay={controller.setDisplay}
            setMaxWinners={controller.onApprovalMaxWinnersChange}
          />
        );
      return <output>{controller.step}</output>;
    },
  };
});
jest.mock("@/services/api/competitions-api", () => ({
  competitionScope: () => ({}),
  competitionEndpoint: () => "competitions/draft",
  createCompetition: jest
    .fn()
    .mockResolvedValue({ id: "draft", config_version: 1 }),
  updateCompetition: jest
    .fn()
    .mockResolvedValue({ id: "draft", config_version: 2 }),
  invalidateCompetition: jest.fn().mockResolvedValue(undefined),
  performCompetitionAction: jest
    .fn()
    .mockResolvedValue({ id: "draft", config_version: 3 }),
}));

const wave = {
  id: "wave",
  visibility: { scope: { group: null } },
  chat: { scope: { group: null }, enabled: true },
  wave: { admin_group: { group: null } },
} as ApiWave;
const draft = {
  id: "draft",
  lifecycle: "DRAFT",
  config_version: 1,
  permissions: {},
} as ApiCompetition;

beforeEach(() => {
  jest.clearAllMocks();
  localStorage.clear();
  mockConfiguration = undefined;
  mockHasEntries = false;
  mockStepProps = {};
  mockChainPublisher = null;
  mockPublisherOptions = undefined;
  HTMLElement.prototype.scrollIntoView = jest.fn();
});
afterEach(() => jest.useRealTimers());

it("shows the local save message after an edit and when the draft reopens", () => {
  const view = render(
    <CompetitionDraftEditor wave={wave} onClose={jest.fn()} />
  );
  expect(screen.queryByText("Saved on this device")).toBeNull();
  view.unmount();
  const reopened = render(
    <CompetitionDraftEditor wave={wave} onClose={jest.fn()} />
  );
  expect(screen.queryByText("Saved on this device")).toBeNull();
  fireEvent.change(screen.getByRole("textbox", { name: "Description" }), {
    target: { value: "A draft without a name" },
  });
  expect(screen.getByText("Saved on this device")).toBeVisible();
  reopened.unmount();
  render(<CompetitionDraftEditor wave={wave} onClose={jest.fn()} />);
  expect(screen.getByText("Saved on this device")).toBeVisible();
  expect(createCompetition).not.toHaveBeenCalled();
});

it.each(["Anonymous submissions", "Perpetual Ranking", "Approve"])(
  "shows the local save message after reopening a draft with only %s selected",
  (setting) => {
    const view = render(
      <CompetitionDraftEditor wave={wave} onClose={jest.fn()} />
    );
    if (setting === "Approve") {
      fireEvent.click(screen.getByRole("combobox", { name: "Decision type" }));
      fireEvent.click(screen.getByRole("option", { name: setting }));
    } else {
      fireEvent.click(screen.getByLabelText(setting));
    }
    expect(screen.getByText("Saved on this device")).toBeVisible();
    view.unmount();
    render(<CompetitionDraftEditor wave={wave} onClose={jest.fn()} />);
    expect(screen.getByText("Saved on this device")).toBeVisible();
    expect(createCompetition).not.toHaveBeenCalled();
  }
);

it.each([
  {
    enabled: true,
    group: {
      chain_id: null,
      id: "chat-club",
      name: "Chat Club",
      is_hidden: true,
    },
    expected:
      "Chat is limited to its selected group. Submission group access is public. Voting access is separate.",
  },
  {
    enabled: true,
    group: { chain_id: null, is_hidden: true },
    expected:
      "Chat is limited to its selected group. Submission group access is public. Voting access is separate.",
  },
  {
    enabled: false,
    group: { chain_id: null, is_hidden: true },
    expected:
      "Chat is disabled. Submission group access is public. Voting access is separate.",
  },
])(
  "reviews a new competition with the parent's actual chat: $expected",
  ({ enabled, group, expected }) => {
    const parent: ApiWave = {
      ...wave,
      chat: {
        ...wave.chat,
        enabled,
        scope: {
          ...wave.chat.scope,
          group,
        },
      },
    };
    render(<CompetitionDraftEditor wave={parent} onClose={jest.fn()} />);
    // Switching type resets form defaults; review must still read the parent chat.
    fireEvent.click(screen.getByRole("combobox", { name: "Decision type" }));
    fireEvent.click(screen.getByRole("option", { name: "Approve" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Decision name" }), {
      target: { value: "Review chat access" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByText(expected)).toBeVisible();
    for (let step = 0; step < 3; step++) {
      fireEvent.click(screen.getByRole("button", { name: "Next" }));
    }
    fireEvent.change(
      screen.getByRole("textbox", { name: "Approval threshold" }),
      {
        target: { value: "50" },
      }
    );
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    fireEvent.click(screen.getByRole("button", { name: "Add outcome" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Manual action" }), {
      target: { value: "Recognize the winner" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    for (let step = 0; step < 2; step++) {
      fireEvent.click(screen.getByRole("button", { name: "Next" }));
    }
    expect(screen.getByText(expected)).toBeVisible();
  }
);

it("publishes a new decision on the 6529 Network in a wave that moved, with nothing sent to 6529.io's API", async () => {
  const publish = jest.fn().mockResolvedValue(true);
  mockChainPublisher = {
    publish,
    open: jest.fn(),
    busy: false,
    done: false,
    created: false,
    status: <p>Two signatures, step by step</p>,
  };
  render(<CompetitionDraftEditor wave={wave} onClose={jest.fn()} />);
  // What the 6529 Network doesn't take yet is hidden, and the page says so.
  expect(
    screen.queryByRole("checkbox", { name: "Anonymous submissions" })
  ).not.toBeInTheDocument();
  expect(
    screen.getByText(/The 6529 Network doesn't take these settings yet/)
  ).toBeInTheDocument();
  fireEvent.click(screen.getByRole("combobox", { name: "Decision type" }));
  fireEvent.click(screen.getByRole("option", { name: "Approve" }));
  fireEvent.change(screen.getByRole("textbox", { name: "Decision name" }), {
    target: { value: "Approve on the network" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Next" }));
  expect(
    screen.getByText(/New groups can't be made on this page/)
  ).toBeInTheDocument();
  for (let step = 0; step < 3; step++) {
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
  }
  expect(mockStepProps).toMatchObject({ chainDecision: true });
  fireEvent.change(
    screen.getByRole("textbox", { name: "Approval threshold" }),
    { target: { value: "50" } }
  );
  fireEvent.click(screen.getByRole("button", { name: "Next" }));
  fireEvent.click(screen.getByRole("button", { name: "Add outcome" }));
  fireEvent.change(screen.getByRole("textbox", { name: "Manual action" }), {
    target: { value: "Recognize the winner" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  for (let step = 0; step < 2; step++) {
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
  }
  expect(screen.getByText("Two signatures, step by step")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Publish" }));

  await waitFor(() => expect(publish).toHaveBeenCalledTimes(1));
  expect(publish.mock.calls[0]?.[0]).toMatchObject({
    title: "Approve on the network",
    participation: { anonymous_submissions: false },
    rules: {
      type: "APPROVE",
      winning_threshold: 50,
      time_lock_ms: null,
      winning_threshold_min_duration_ms: null,
    },
  });
  expect(createCompetition).not.toHaveBeenCalled();
  expect(updateCompetition).not.toHaveBeenCalled();
  expect(performCompetitionAction).not.toHaveBeenCalled();
  expect(mockReplace).not.toHaveBeenCalled();
  // This browser's copy of the draft stays until step 2 is final.
  const copies = () =>
    Array.from({ length: localStorage.length }, (_, index) =>
      localStorage.key(index)
    ).filter((key) => key?.startsWith("competition-editor:"));
  expect(copies()).toHaveLength(1);
  act(() => mockPublisherOptions?.whenFinal?.());
  expect(copies()).toEqual([]);
});

it.each([
  { done: false, status: "Open the decision (step 2 of 2)" },
  { done: true, status: "Done. Final in a few minutes." },
])(
  "offers no second Publish once step 1 is in a block (done: $done)",
  ({ done, status }) => {
    mockChainPublisher = {
      publish: jest.fn(),
      open: jest.fn(),
      busy: false,
      done,
      created: true,
      status: <p>{status}</p>,
    };
    const form = renderHook(() =>
      useWaveConfig({ initialWaveType: ApiWaveType.Rank })
    );
    mockConfiguration = competitionFormToDraft(
      {
        ...form.result.current.config,
        overview: { ...form.result.current.config.overview, name: "Done" },
        dates: { ...form.result.current.config.dates, ongoingRanking: true },
      },
      ""
    );
    form.unmount();
    render(
      <CompetitionDraftEditor
        wave={wave}
        competition={draft}
        onClose={jest.fn()}
      />
    );
    for (let step = 0; step < 6; step++)
      fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByText(status)).toBeVisible();
    expect(
      screen
        .getAllByRole("button")
        .map(
          (button) => button.getAttribute("aria-label") ?? button.textContent
        )
    ).toEqual(["Close", "Close editor", "Previous"]);
  }
);

it("defaults anonymous submissions off and saves the creator's explicit choice", async () => {
  render(<CompetitionDraftEditor wave={wave} onClose={jest.fn()} />);
  const anonymity = screen.getByRole("checkbox", {
    name: "Anonymous submissions",
  });
  expect(anonymity).not.toBeChecked();
  fireEvent.click(anonymity);
  expect(anonymity).toBeChecked();
  fireEvent.change(screen.getByRole("textbox", { name: "Decision name" }), {
    target: { value: "Anonymous art" },
  });
  await waitFor(() =>
    expect(createCompetition).toHaveBeenCalledWith(
      "wave",
      expect.objectContaining({
        config: expect.objectContaining({
          participation: expect.objectContaining({
            anonymous_submissions: true,
          }),
        }),
      })
    )
  );
});

it("keeps anonymity fixed after publication even before the first entry", () => {
  const form = renderHook(() =>
    useWaveConfig({ initialWaveType: ApiWaveType.Rank })
  );
  mockConfiguration = competitionFormToDraft(form.result.current.config, "");
  mockConfiguration.participation.anonymous_submissions = true;
  form.unmount();
  render(
    <CompetitionDraftEditor
      wave={wave}
      competition={{ ...draft, lifecycle: "PUBLISHED" } as ApiCompetition}
      onClose={jest.fn()}
    />
  );
  expect(
    screen.getByRole("checkbox", { name: "Anonymous submissions" })
  ).toBeChecked();
  expect(
    screen.getByRole("checkbox", { name: "Anonymous submissions" })
  ).toBeDisabled();
});

it.each([false, true])(
  "retains published original rule editing and protects credits when permitted=%s",
  (editCredits) => {
    const form = renderHook(() =>
      useWaveConfig({ initialWaveType: ApiWaveType.Rank })
    );
    mockConfiguration = competitionFormToDraft(
      {
        ...form.result.current.config,
        overview: {
          ...form.result.current.config.overview,
          name: "Original competition",
        },
        dates: { ...form.result.current.config.dates, ongoingRanking: true },
      },
      ""
    );
    form.unmount();
    mockHasEntries = true;
    render(
      <CompetitionDraftEditor
        wave={wave}
        competition={
          {
            ...draft,
            lifecycle: "PUBLISHED",
            permissions: {
              edit_rules_after_activity: true,
              edit_credit_rules: editCredits,
            },
          } as ApiCompetition
        }
        onClose={jest.fn()}
      />
    );
    expect(
      screen.getByRole("combobox", { name: "Decision type" })
    ).toBeDisabled();
    expect(screen.queryByText(/already has entries/)).not.toBeInTheDocument();
    for (let step = 0; step < 2; step++)
      fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(mockStepProps).toMatchObject({
      lockSubmissionStrategy: true,
      lockOutcomeDefinitions: true,
      lockVotingCredits: !editCredits,
    });
    expect(screen.getByText("DATES", { exact: true })).toBeInTheDocument();
  }
);

it("keeps sibling rule editing locked after accepted entries", () => {
  const form = renderHook(() =>
    useWaveConfig({ initialWaveType: ApiWaveType.Rank })
  );
  mockConfiguration = competitionFormToDraft(
    {
      ...form.result.current.config,
      overview: {
        ...form.result.current.config.overview,
        name: "Sibling competition",
      },
    },
    ""
  );
  form.unmount();
  mockHasEntries = true;
  render(
    <CompetitionDraftEditor
      wave={wave}
      competition={
        { ...draft, lifecycle: "PUBLISHED", permissions: {} } as ApiCompetition
      }
      onClose={jest.fn()}
    />
  );
  expect(
    screen.getByRole("region", { name: "Edit decision" })
  ).toHaveAccessibleDescription(
    "This decision already has entries, so its credit, signing, submission, timing, result and outcome rules can no longer change. Access, name, description and presentation can still be edited."
  );
  const progress = screen.getByTestId("competition-step-progress");
  expect(progress).toHaveAttribute("aria-hidden", "true");
  expect(progress.children).toHaveLength(4);
  for (let step = 0; step < 2; step++)
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
  expect(screen.getByText("RULES", { exact: true })).toBeInTheDocument();
});

it("saves a published original through review without publishing again", async () => {
  const form = renderHook(() =>
    useWaveConfig({ initialWaveType: ApiWaveType.Rank })
  );
  mockConfiguration = competitionFormToDraft(
    {
      ...form.result.current.config,
      overview: {
        ...form.result.current.config.overview,
        name: "Original competition",
      },
      dates: { ...form.result.current.config.dates, ongoingRanking: true },
    },
    ""
  );
  form.unmount();
  mockHasEntries = true;
  const onClose = jest.fn();
  render(
    <CompetitionDraftEditor
      wave={wave}
      competition={
        {
          ...draft,
          lifecycle: "PUBLISHED",
          permissions: {
            edit_rules_after_activity: true,
            edit_credit_rules: false,
          },
        } as ApiCompetition
      }
      onClose={onClose}
    />
  );
  fireEvent.change(screen.getByRole("textbox", { name: "Description" }), {
    target: { value: "Updated original" },
  });
  for (let step = 0; step < 6; step++)
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
  fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
  await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
  expect(updateCompetition).toHaveBeenCalledWith(
    { waveId: "wave", competitionId: "draft" },
    expect.objectContaining({
      config: expect.objectContaining({ description: "Updated original" }),
    })
  );
  expect(performCompetitionAction).not.toHaveBeenCalled();
});

it("keeps an incomplete Approve draft locally and validates the threshold before the next step", async () => {
  jest.useFakeTimers();
  render(<CompetitionDraftEditor wave={wave} onClose={jest.fn()} />);
  fireEvent.click(screen.getByRole("combobox", { name: "Decision type" }));
  fireEvent.click(screen.getByRole("option", { name: "Approve" }));
  fireEvent.change(screen.getByRole("textbox", { name: "Decision name" }), {
    target: { value: "Approve test" },
  });
  await act(async () => {
    jest.advanceTimersByTime(1000);
  });
  expect(createCompetition).not.toHaveBeenCalled();
  expect(
    screen.queryByRole("button", { name: "Save changes" })
  ).not.toBeInTheDocument();
  for (let step = 0; step < 5; step++)
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
  const threshold = screen.getByRole("textbox", { name: "Approval threshold" });
  expect(threshold).toHaveFocus();
  expect(threshold).toHaveAttribute("aria-invalid", "true");
  fireEvent.change(threshold, { target: { value: "50" } });
  await act(async () => {
    jest.advanceTimersByTime(1000);
  });
  expect(createCompetition).toHaveBeenCalledTimes(1);
  expect(createCompetition).toHaveBeenCalledWith(
    "wave",
    expect.objectContaining({
      config: expect.objectContaining({
        title: "Approve test",
        rules: expect.objectContaining({ winning_threshold: 50 }),
      }),
    })
  );
});

it("continues to save Rank drafts without an approval threshold", async () => {
  render(<CompetitionDraftEditor wave={wave} onClose={jest.fn()} />);
  fireEvent.change(screen.getByRole("textbox", { name: "Decision name" }), {
    target: { value: "Rank test" },
  });
  await waitFor(() => expect(createCompetition).toHaveBeenCalledTimes(1), {
    timeout: 1500,
  });
  expect(createCompetition).toHaveBeenCalledWith(
    "wave",
    expect.objectContaining({
      config: expect.objectContaining({
        rules: expect.objectContaining({
          type: "RANK",
          winning_threshold: null,
        }),
      }),
    })
  );
});

it("does not autosave an empty threshold and resumes autosaving after it is corrected", async () => {
  const form = renderHook(() =>
    useWaveConfig({ initialWaveType: ApiWaveType.Approve })
  );
  mockConfiguration = competitionFormToDraft(
    {
      ...form.result.current.config,
      overview: {
        ...form.result.current.config.overview,
        name: "Existing draft",
      },
      approval: { ...form.result.current.config.approval, threshold: 50 },
    },
    ""
  );
  form.unmount();
  jest.useFakeTimers();
  render(
    <CompetitionDraftEditor
      wave={wave}
      competition={draft}
      onClose={jest.fn()}
    />
  );
  for (let step = 0; step < 4; step++) {
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
  }
  const threshold = screen.getByRole("textbox", { name: "Approval threshold" });
  fireEvent.change(threshold, { target: { value: "" } });
  await act(async () => {
    jest.advanceTimersByTime(2000);
  });
  expect(updateCompetition).not.toHaveBeenCalled();
  expect(mockRequestAuth).not.toHaveBeenCalled();
  expect(threshold).toHaveAttribute("aria-invalid", "false");

  fireEvent.click(screen.getByRole("button", { name: "Next" }));
  expect(threshold).toHaveAttribute("aria-invalid", "true");
  expect(updateCompetition).not.toHaveBeenCalled();
  fireEvent.change(threshold, { target: { value: "75" } });
  await act(async () => {
    jest.advanceTimersByTime(1500);
  });
  expect(updateCompetition).toHaveBeenCalledTimes(1);
  expect(updateCompetition).toHaveBeenCalledWith(
    { waveId: "wave", competitionId: "draft" },
    expect.objectContaining({
      config_version: 1,
      config: expect.objectContaining({
        rules: expect.objectContaining({ winning_threshold: 75 }),
      }),
    })
  );
});

it("flushes the latest edit when closing without publishing", async () => {
  const onClose = jest.fn();
  render(<CompetitionDraftEditor wave={wave} onClose={onClose} />);
  fireEvent.change(screen.getByRole("textbox", { name: "Decision name" }), {
    target: { value: "Quick close" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Close editor" }));
  await waitFor(() => expect(createCompetition).toHaveBeenCalledTimes(1));
  await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
  expect(mockReplace).not.toHaveBeenCalled();
});

it("restores incomplete edits after closing and reopening", async () => {
  const onClose = jest.fn();
  const view = render(<CompetitionDraftEditor wave={wave} onClose={onClose} />);
  fireEvent.click(screen.getByRole("combobox", { name: "Decision type" }));
  fireEvent.click(screen.getByRole("option", { name: "Approve" }));
  fireEvent.change(screen.getByRole("textbox", { name: "Decision name" }), {
    target: { value: "Incomplete Approve" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Close editor" }));
  await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
  view.unmount();
  render(<CompetitionDraftEditor wave={wave} onClose={onClose} />);
  expect(screen.getByRole("textbox", { name: "Decision name" })).toHaveValue(
    "Incomplete Approve"
  );
  expect(
    screen.getByRole("combobox", { name: "Decision type" })
  ).toHaveTextContent("Approve");
  expect(createCompetition).not.toHaveBeenCalled();
});

it("saves edits made during creation using the returned draft version before closing", async () => {
  jest.useFakeTimers();
  let completeCreate!: (value: ApiCompetition) => void;
  jest.mocked(createCompetition).mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        completeCreate = resolve;
      })
  );
  const onClose = jest.fn();
  render(<CompetitionDraftEditor wave={wave} onClose={onClose} />);
  fireEvent.change(screen.getByRole("textbox", { name: "Decision name" }), {
    target: { value: "First name" },
  });
  await act(async () => {
    jest.advanceTimersByTime(1000);
  });
  expect(createCompetition).toHaveBeenCalledTimes(1);
  expect(screen.getByRole("textbox", { name: "Decision name" })).toBeEnabled();
  fireEvent.change(screen.getByRole("textbox", { name: "Decision name" }), {
    target: { value: "Latest name" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Close editor" }));
  await act(async () => {
    completeCreate({ id: "draft", config_version: 1 } as ApiCompetition);
  });
  expect(createCompetition).toHaveBeenCalledTimes(1);
  expect(updateCompetition).toHaveBeenCalledWith(
    { waveId: "wave", competitionId: "draft" },
    expect.objectContaining({
      config_version: 1,
      config: expect.objectContaining({ title: "Latest name" }),
    })
  );
  expect(onClose).toHaveBeenCalledTimes(1);
  expect(mockReplace).not.toHaveBeenCalled();
});

it("replays an uncertain create before saving newer edits after reopening", async () => {
  jest.useFakeTimers();
  jest
    .mocked(createCompetition)
    .mockRejectedValueOnce(new TypeError("Lost response"));
  const view = render(
    <CompetitionDraftEditor wave={wave} onClose={jest.fn()} />
  );
  fireEvent.change(screen.getByRole("textbox", { name: "Decision name" }), {
    target: { value: "Original name" },
  });
  await act(async () => {
    jest.advanceTimersByTime(1000);
  });
  expect(createCompetition).toHaveBeenCalledTimes(1);
  const originalRequest = jest.mocked(createCompetition).mock.calls[0];
  view.unmount();
  const onClose = jest.fn();
  render(<CompetitionDraftEditor wave={wave} onClose={onClose} />);
  fireEvent.change(screen.getByRole("textbox", { name: "Decision name" }), {
    target: { value: "Recovered name" },
  });
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Close editor" }));
  });
  expect(createCompetition).toHaveBeenCalledTimes(2);
  expect(jest.mocked(createCompetition).mock.calls[1]).toEqual(originalRequest);
  expect(updateCompetition).toHaveBeenCalledWith(
    { waveId: "wave", competitionId: "draft" },
    expect.objectContaining({
      config_version: 1,
      config: expect.objectContaining({ title: "Recovered name" }),
    })
  );
  expect(onClose).toHaveBeenCalledTimes(1);
});

it("resolves a lost update response before reverting to the last saved values", async () => {
  jest.useFakeTimers();
  const view = render(
    <CompetitionDraftEditor wave={wave} onClose={jest.fn()} />
  );
  const name = screen.getByRole("textbox", { name: "Decision name" });
  fireEvent.change(name, { target: { value: "Saved name" } });
  await act(async () => {
    jest.advanceTimersByTime(1000);
  });
  mockConfiguration = jest.mocked(createCompetition).mock.calls[0]![1].config;
  jest
    .mocked(updateCompetition)
    .mockRejectedValueOnce(new TypeError("Lost response"));
  fireEvent.change(name, { target: { value: "Uncertain name" } });
  await act(async () => {
    jest.advanceTimersByTime(1000);
  });
  const uncertainRequest = jest.mocked(updateCompetition).mock.calls[0];
  fireEvent.change(name, { target: { value: "Saved name" } });
  view.unmount();
  const onClose = jest.fn();
  render(
    <CompetitionDraftEditor wave={wave} competition={draft} onClose={onClose} />
  );
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Close editor" }));
  });
  expect(updateCompetition).toHaveBeenCalledTimes(3);
  expect(jest.mocked(updateCompetition).mock.calls[1]).toEqual(
    uncertainRequest
  );
  expect(jest.mocked(updateCompetition).mock.calls[2]).toEqual([
    { waveId: "wave", competitionId: "draft" },
    expect.objectContaining({
      config_version: 2,
      config: expect.objectContaining({ title: "Saved name" }),
    }),
  ]);
  expect(onClose).toHaveBeenCalledTimes(1);
});

it("offers Close editor, Previous and Publish on review and publishes the saved version", async () => {
  const form = renderHook(() =>
    useWaveConfig({ initialWaveType: ApiWaveType.Rank })
  );
  mockConfiguration = competitionFormToDraft(
    {
      ...form.result.current.config,
      overview: {
        ...form.result.current.config.overview,
        name: "Publish test",
      },
      dates: { ...form.result.current.config.dates, ongoingRanking: true },
    },
    ""
  );
  form.unmount();
  render(
    <CompetitionDraftEditor
      wave={wave}
      competition={draft}
      onClose={jest.fn()}
    />
  );
  fireEvent.change(screen.getByRole("textbox", { name: "Description" }), {
    target: { value: "Latest description" },
  });
  for (let step = 0; step < 6; step++)
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
  expect(
    screen
      .getAllByRole("button")
      .map((button) => button.getAttribute("aria-label") ?? button.textContent)
  ).toEqual(["Close", "Close editor", "Previous", "Publish"]);
  fireEvent.click(screen.getByRole("button", { name: "Publish" }));
  await waitFor(() =>
    expect(performCompetitionAction).toHaveBeenCalledWith(
      { waveId: "wave", competitionId: "draft" },
      "publish",
      expect.objectContaining({ config_version: 2 })
    )
  );
  expect(updateCompetition).toHaveBeenCalledWith(
    expect.anything(),
    expect.objectContaining({
      config: expect.objectContaining({ description: "Latest description" }),
    })
  );
  expect(mockReplace).toHaveBeenCalledWith("/waves/wave/decisions/draft");
});

it.each([false, true])(
  "warns before leaving an unsaved draft only when local backup is unavailable: %s",
  (storageUnavailable) => {
    const storage = jest.spyOn(Storage.prototype, "setItem");
    if (storageUnavailable)
      storage.mockImplementation(() => {
        throw new Error("Storage unavailable");
      });
    try {
      const view = render(
        <CompetitionDraftEditor wave={wave} onClose={jest.fn()} />
      );
      fireEvent.click(screen.getByRole("combobox", { name: "Decision type" }));
      fireEvent.click(screen.getByRole("option", { name: "Approve" }));
      fireEvent.change(screen.getByRole("textbox", { name: "Decision name" }), {
        target: { value: "Unfinished approve draft" },
      });
      const leaving = new Event("beforeunload", { cancelable: true });
      globalThis.dispatchEvent(leaving);
      expect(leaving.defaultPrevented).toBe(storageUnavailable);
      view.unmount();
      const afterClosing = new Event("beforeunload", { cancelable: true });
      globalThis.dispatchEvent(afterClosing);
      expect(afterClosing.defaultPrevented).toBe(false);
    } finally {
      storage.mockRestore();
    }
  }
);
