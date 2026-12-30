import {
  ApiDropForgeActionKindEnum as ActionKind,
  ApiDropForgeActionStateEnum as ActionState,
} from "@/generated/models/ApiDropForgeAction";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ComponentProps } from "react";
import {
  TEST_TIME_ZONES,
  withHostTimeZone,
} from "../../../utils/timeZoneHarness";
import DropForgeAccordionSection from "@/components/drop-forge/DropForgeAccordionSection";
import DropForgeAutomationStatus from "@/components/drop-forge/launch/DropForgeAutomationStatus";
import DropForgeLaunchClaimContent from "@/components/drop-forge/launch/view/LaunchClaimContent";
import { DropForgePhaseSelectionSection } from "@/components/drop-forge/launch/view/phase-configuration-section";
import type { LaunchPhasePanelProps } from "@/components/drop-forge/launch/view/types";
import type { SupportedLocale } from "@/i18n/locales";
import {
  DropForgeInlineStatus,
  getLaunchInlineStatuses,
  getLaunchResearchStatus,
  withLocalManualSubmission,
} from "@/components/drop-forge/launch/DropForgeInlineStatus";
import { ApiDropForgeManualProgressStateEnum as ManualState } from "@/generated/models/ApiDropForgeManualProgress";
import {
  getDropForgeActionRetryAt,
  isDropForgeActionBlocked,
} from "@/components/drop-forge/launch/drop-forge-action-status";
import CraftLaunchActions from "@/components/drop-forge/craft/CraftLaunchActions";
import ProcessAndFinalize from "@/components/distribution-plan-tool/review-distribution-plan/ProcessAndFinalize";
import {
  finishForgeManual,
  getForgeLaunch,
  requestForgeLaunch,
  latestForgeProcess,
  startForgeProcess,
} from "@/services/api/drop-forge-api";
import {
  ApiDropForgeLaunchStateEnum as LaunchState,
  type ApiDropForgeLaunch,
} from "@/generated/models/ApiDropForgeLaunch";
import { useDropForgeSettings } from "@/hooks/useDropForgeSettings";
import { forgeLaunchKey } from "@/hooks/drop-forge-query-keys";
import {
  dropForgeStatusInterval,
  dropForgeStatusPolling,
  hasActiveLaunchWork,
} from "@/hooks/drop-forge-status-polling";
import { forgeProcessKey } from "@/hooks/useDropForgeProcess";
import { resolveForgePhaseInputs } from "@/services/api/drop-forge-process-inputs";
import { commonApiPost } from "@/services/api/common-api";
import {
  ApiDropForgeJobKindEnum as JobKind,
  ApiDropForgeJobStatusEnum as JobStatus,
  type ApiDropForgeJob,
} from "@/generated/models/ApiDropForgeJob";
jest.mock("@/services/api/drop-forge-api", () => ({
  finishForgeManual: jest.fn(),
  getForgeLaunch: jest.fn(),
  requestForgeLaunch: jest.fn(),
  latestForgeProcess: jest.fn(),
  startForgeProcess: jest.fn(),
}));
jest.mock("@/components/auth/Auth", () => ({
  useAuth: () => ({ requestAuth: mockRequestAuth }),
}));
const mockRequestAuth = jest.fn().mockResolvedValue({ success: true });
jest.mock("@/components/drop-forge/drop-forge-config", () => ({
  useDropForgeMintingConfig: () => ({ contract: "0xcreator" }),
}));
jest.mock("@/hooks/useDropForgeSettings");
jest.mock("@/services/api/common-api", () => ({
  ...jest.requireActual<typeof import("@/services/api/common-api")>(
    "@/services/api/common-api"
  ),
  commonApiPost: jest.fn(),
}));
let mockLocale: SupportedLocale = "en-US";
jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: () => mockLocale,
}));
jest.mock("@/components/drops/view/item/content/media/MediaDisplay", () => ({
  __esModule: true,
  default: () => null,
}));
const clients: QueryClient[] = [];
afterEach(() => {
  clients.forEach((client) => client.clear());
  clients.length = 0;
});
function renderUI(element: React.ReactNode) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  clients.push(client);
  return {
    client,
    ...render(
      <QueryClientProvider client={client}>{element}</QueryClientProvider>
    ),
  };
}
const launch = (initialized: boolean, metadata = "published") =>
  ({
    id: "launch",
    state: "RUNNING",
    revision: 1,
    chain_id: 1,
    contract: "0xcreator",
    claim_id: 123,
    signer: "signer",
    payment_receiver: "receiver",
    distribution_hash: "hash",
    phases: [],
    updated_at: 1,
    metadata_location: metadata,
    actions: [
      {
        id: "initialize",
        kind: "INITIALIZE",
        state: initialized ? "CONFIRMED" : "PENDING",
        phase: 0,
        due: 1,
        deadline: 100,
        recipients: 0,
      },
    ],
  }) as ApiDropForgeLaunch;
beforeEach(() => {
  mockLocale = "en-US";
  jest.clearAllMocks();
  mockRequestAuth.mockResolvedValue({ success: true });
  jest.mocked(useDropForgeSettings).mockReturnValue({
    data: { automation_enabled: true },
  } as ReturnType<typeof useDropForgeSettings>);
});

it.each([
  { locale: "en-US", addresses: "3,283", spots: "3,377" },
  { locale: "de-DE", addresses: "3.283", spots: "3.377" },
] as const)(
  "formats address and spot counts in $locale",
  ({ locale, addresses, spots }) => {
    mockLocale = locale;
    const phasePanelProps: Partial<LaunchPhasePanelProps> = {
      isInitialized: true,
      isPublicPhaseSelected: false,
      mintingClaimActionsByName: {},
      selectedPhasePriceValue: "0.06529",
      onSelectedPhasePriceChange: jest.fn(),
      selectedPhaseWindowStartValue: "",
      selectedPhaseWindowEndValue: "",
      selectedPhaseDiffs: {
        editionSize: false,
        cost: false,
        merkleRoot: false,
        startDate: false,
        endDate: false,
      },
      selectedPhaseConfig: {
        key: "phase1",
        root: {
          phase: "Phase 1",
          merkle_root: "root",
          addresses_count: 3283,
          total_spots: 3377,
        },
      },
      subscriptionAirdropSections: [],
    };
    render(
      <DropForgePhaseSelectionSection
        phasePanelProps={phasePanelProps as LaunchPhasePanelProps}
        phaseSelectionProps={{
          selectedPhase: "phase1",
          onSelectedPhaseChange: jest.fn(),
        }}
      />
    );
    expect(screen.getByText(addresses)).toBeVisible();
    expect(screen.getByText(spots)).toBeVisible();
    expect(screen.getByRole("spinbutton")).toHaveValue(0.06529);
  }
);

it.each([
  ManualState.Submitted,
  ManualState.Mined,
  ManualState.NeedsReview,
  ManualState.Reverted,
])("keeps the active %s proof visible beside prior initialization", (state) => {
  const current = launch(true);
  current.phases = [
    { name: "Phase 0", start: 10, end: 20, root: "0x0", price_wei: "0" },
  ];
  Object.assign(current.actions[0]!, {
    hash: "initialization-hash",
    manual_transaction: { hash: "later-hash", state },
  });
  expect(getLaunchInlineStatuses(current, "phase0")?.setup?.hash).toBe(
    "later-hash"
  );
});

it("refreshes active launches and outstanding manual or signed work only", () => {
  const current = launch(true);
  const initialization = current.actions[0];
  if (!initialization) throw new Error("Initialization fixture missing");
  expect(hasActiveLaunchWork(null)).toBe(false);
  expect(hasActiveLaunchWork(current)).toBe(true);
  current.state = LaunchState.Completed;
  expect(hasActiveLaunchWork(current)).toBe(false);
  current.state = LaunchState.Cancelled;
  expect(hasActiveLaunchWork(current)).toBe(false);
  initialization.state = ActionState.Signed;
  expect(hasActiveLaunchWork(current)).toBe(true);
  initialization.state = ActionState.Confirmed;
  current.state = LaunchState.Paused;
  current.manual_pending = true;
  expect(hasActiveLaunchWork(current)).toBe(true);
});

it.each([401, 403])("stops refreshing and retrying after HTTP %s", (status) => {
  const error = Object.assign(new Error("Access denied"), { status });
  expect(dropForgeStatusInterval({ error, fetchFailureCount: 1 }, 5000)).toBe(
    false
  );
  expect(dropForgeStatusPolling.retry(0, error)).toBe(false);
});

it("backs off failed status reads and resumes the normal interval on success", () => {
  const error = new Error("Unavailable");
  expect(dropForgeStatusInterval({ error, fetchFailureCount: 2 }, 5000)).toBe(
    20_000
  );
  expect(
    dropForgeStatusInterval({ error: null, fetchFailureCount: 0 }, 3000)
  ).toBe(3000);
  expect(dropForgeStatusPolling.refetchIntervalInBackground).toBe(false);
});
it("shows inline prerequisites only for a saved plan and confirms manual artist delivery independently", () => {
  expect(getLaunchInlineStatuses(undefined, "phase0")).toBeUndefined();
  const current = launch(false);
  expect(
    getLaunchInlineStatuses({ ...current, state: LaunchState.Draft }, "phase0")
  ).toBeUndefined();
  current.phases = [
    { name: "Phase 0", start: 10, end: 20, root: "0x0", price_wei: "0" },
  ];
  const initialization = current.actions[0];
  if (!initialization) throw new Error("Initialization fixture missing");
  const artist = {
    ...initialization,
    id: "artist",
    kind: ActionKind.Airdrop,
    label: "Airdrop - Artist",
    recipients: 1,
  };
  current.actions.push(artist, {
    ...artist,
    id: "team",
    label: "Airdrop - Team",
  });
  expect(getLaunchInlineStatuses(current, "phase0")?.artist?.key).toBe(
    "waitingInit"
  );
  initialization.state = ActionState.Confirmed;
  artist.state = ActionState.Confirmed;
  artist.observed = true;
  const verified = getLaunchInlineStatuses(current, "phase0");
  expect(verified?.artist?.key).toBe("completedManually");
  expect(verified?.team).toBeUndefined();
});
it("shows submitted and mined transactions on their own row with the explorer link", () => {
  const current = launch(false);
  current.manual_pending = true;
  current.phases = [
    { name: "Phase 0", start: 10, end: 20, root: "0x0", price_wei: "0" },
  ];
  const setup = current.actions[0]!;
  const hash = "0x" + "1".repeat(64);
  const team = {
    ...setup,
    id: "team",
    kind: ActionKind.Airdrop,
    label: "Airdrop - Team",
  };
  current.actions.push(team);
  expect(getLaunchInlineStatuses(current, "phase0")?.setup).toBeUndefined();
  const local = withLocalManualSubmission(current, {
    claim: current.claim_id,
    action: "TEAM_AIRDROP",
    configPhase: undefined,
    hash,
  });
  expect(getLaunchInlineStatuses(local, "phase0")?.team).toMatchObject({
    key: "submitted",
    hash,
  });
  setup.state = ActionState.Confirmed;
  current.actions[1] = {
    ...team,
    manual_transaction: { hash, state: ManualState.Mined },
  };
  const status = getLaunchInlineStatuses(current, "phase0");
  expect(status?.setup?.key).toBe("initialized");
  render(<DropForgeInlineStatus status={status?.team} />);
  expect(screen.getByText("On-chain · verifying")).toBeVisible();
  expect(
    screen.getByRole("link", { name: /View Tx .* on Etherscan/ })
  ).toHaveAttribute("href", `https://etherscan.io/tx/${hash}`);
});

it("shows a local configuration submission only on the matching phase", () => {
  const current = launch(false);
  current.phases = [
    { name: "Phase 0", start: 10, end: 20, root: "0x0", price_wei: "0" },
    { name: "Public", start: 30, end: 40, root: "0x0", price_wei: "0" },
  ];
  current.actions.push({
    ...current.actions[0]!,
    id: "public",
    phase: 1,
    kind: ActionKind.Update,
    state: ActionState.Confirmed,
    hash: "previous",
    manual_transaction: { hash: "previous", state: ManualState.Confirmed },
  });
  const submission = {
    claim: current.claim_id,
    hash: "0x" + "a".repeat(64),
    action: undefined,
    configPhase: "publicphase",
  };
  const publicLaunch = withLocalManualSubmission(current, submission);
  expect(getLaunchInlineStatuses(publicLaunch, "publicphase")?.setup?.key).toBe(
    "submitted"
  );
  expect(
    getLaunchInlineStatuses(publicLaunch, "phase0")?.setup
  ).toBeUndefined();
  const opening = withLocalManualSubmission(current, {
    ...submission,
    configPhase: "phase0",
  });
  expect(getLaunchInlineStatuses(opening, "phase0")?.setup?.key).toBe(
    "submitted"
  );
});

it.each([
  [ManualState.Submitted, "submitted"],
  [ManualState.Mined, "mined"],
])(
  "keeps an in-flight %s server proof visible after a local submission",
  (state, key) => {
    const current = launch(true);
    current.phases = [
      { name: "Phase 0", start: 10, end: 20, root: "0x0", price_wei: "0" },
    ];
    current.actions.push({
      ...current.actions[0]!,
      id: "team",
      kind: ActionKind.Airdrop,
      label: "Airdrop - Team",
      state: ActionState.Pending,
      manual_transaction: { hash: "recorded", state },
    });
    const local = withLocalManualSubmission(current, {
      claim: current.claim_id,
      hash: "local",
      action: "TEAM_AIRDROP",
      configPhase: undefined,
    });
    expect(getLaunchInlineStatuses(local, "phase0")?.team).toMatchObject({
      key,
      hash: "recorded",
    });
  }
);

it.each([ManualState.Reverted, ManualState.NeedsReview])(
  "shows a new local retry immediately over a %s server proof",
  (state) => {
    const current = launch(false);
    current.phases = [
      { name: "Phase 0", start: 10, end: 20, root: "0x0", price_wei: "0" },
    ];
    const setup = current.actions[0]!;
    setup.manual_transaction = { hash: "old-setup", state };
    current.actions.push({
      ...setup,
      id: "team",
      kind: ActionKind.Airdrop,
      label: "Airdrop - Team",
      manual_transaction: { hash: "old-airdrop", state },
    });
    const configurationRetry = withLocalManualSubmission(current, {
      claim: current.claim_id,
      hash: "new-setup",
      action: undefined,
      configPhase: "phase0",
    });
    expect(
      getLaunchInlineStatuses(configurationRetry, "phase0")?.setup
    ).toMatchObject({ key: "submitted", hash: "new-setup" });
    const airdropRetry = withLocalManualSubmission(current, {
      claim: current.claim_id,
      hash: "new-airdrop",
      action: "TEAM_AIRDROP",
      configPhase: undefined,
    });
    expect(getLaunchInlineStatuses(airdropRetry, "phase0")?.team).toMatchObject(
      { key: "submitted", hash: "new-airdrop" }
    );
  }
);

it("labels initialization as manual when only the confirmed proof supplies a hash", () => {
  const current = launch(true);
  current.phases = [
    { name: "Phase 0", start: 10, end: 20, root: "0x0", price_wei: "0" },
  ];
  current.actions[0]!.manual_transaction = {
    hash: "verified-setup",
    state: ManualState.Confirmed,
  };
  expect(getLaunchInlineStatuses(current, "phase0")?.setup).toMatchObject({
    key: "initializedManually",
    hash: "verified-setup",
  });
});

it("links a verified phase update to its confirmed manual receipt", () => {
  const current = launch(true);
  current.phases = [
    { name: "Phase 1", start: 10, end: 20, root: "0x0", price_wei: "0" },
  ];
  const hash = "0x" + "2".repeat(64);
  current.actions[0] = {
    ...current.actions[0]!,
    kind: ActionKind.Update,
    hash: "0x" + "1".repeat(64),
    manual_transaction: { hash, state: ManualState.Confirmed },
  };
  const status = getLaunchInlineStatuses(current, "phase1")?.setup;
  render(<DropForgeInlineStatus status={status} />);

  expect(screen.getByText("Phase update verified")).toBeVisible();
  expect(
    screen.getByRole("link", { name: /View Tx .* on Etherscan/ })
  ).toHaveAttribute("href", `https://etherscan.io/tx/${hash}`);
});

it("shows a fully verified manual receipt without the observed flag", () => {
  const current = launch(true);
  current.phases = [
    { name: "Phase 0", start: 10, end: 20, root: "0x0", price_wei: "0" },
  ];
  current.actions.push({
    ...current.actions[0]!,
    id: "team",
    kind: ActionKind.Airdrop,
    label: "Airdrop - Team",
    manual_transaction: { hash: "verified", state: ManualState.Confirmed },
  });
  expect(getLaunchInlineStatuses(current, "phase0")?.team).toMatchObject({
    key: "transactionVerified",
    hash: "verified",
  });
});

it("keeps a blocker visible when another part of the airdrop has a verified receipt", () => {
  const current = launch(true);
  current.phases = [
    { name: "Phase 0", start: 10, end: 20, root: "0x0", price_wei: "0" },
  ];
  const team = {
    ...current.actions[0]!,
    id: "team-1",
    kind: ActionKind.Airdrop,
    label: "Airdrop - Team",
    state: ActionState.Pending,
  };
  current.actions.push(
    {
      ...team,
      manual_transaction: { hash: "first", state: ManualState.Confirmed },
    },
    {
      ...team,
      id: "team-2",
      wallet_blocked: true,
      attempt_error: "Signer is blocked",
    }
  );
  expect(getLaunchInlineStatuses(current, "phase0")?.team).toMatchObject({
    key: "blocked",
    detail: "Signer is blocked",
  });
});

it.each([
  { state: undefined, expected: "blocked" },
  { state: ManualState.NeedsReview, expected: "needsReview" },
  { state: ManualState.Submitted, expected: "submitted" },
])(
  "shows $expected with a failed batch and confirmation progress",
  ({ state, expected }) => {
    const current = launch(true);
    current.phases = [
      { name: "Phase 0", start: 10, end: 20, root: "0x0", price_wei: "0" },
    ];
    const team = {
      ...current.actions[0]!,
      id: "team-1",
      kind: ActionKind.Airdrop,
      label: "Airdrop - Team",
      state: ActionState.Signed,
      hash: "automated-hash",
      confirmations: 3,
      required_confirmations: 6,
    };
    current.actions.push(team, {
      ...team,
      id: "team-2",
      state: ActionState.Failed,
      attempt_error: "Signer is blocked",
      ...(state ? { manual_transaction: { hash: "manual-hash", state } } : {}),
    });
    expect(getLaunchInlineStatuses(current, "phase0")?.team).toMatchObject({
      key: expected,
      ...(state ? { hash: "manual-hash" } : { detail: "Signer is blocked" }),
    });
  }
);

it("keeps the automation-off status above a stale blocker", () => {
  const current = launch(true);
  const team = {
    ...current.actions[0]!,
    id: "team-1",
    kind: ActionKind.Airdrop,
    label: "Airdrop - Team",
    state: ActionState.Pending,
  };
  current.actions.push(
    { ...team, disabled_reason: "launch automation disabled" },
    { ...team, id: "team-2", state: ActionState.Failed }
  );
  expect(getLaunchInlineStatuses(current, "phase0")?.team?.key).toBe(
    "automationOff"
  );
});

const mintTimeByZone = {
  UTC: "Jan 2, 12:15 AM UTC",
  "America/Los_Angeles": "Jan 1, 4:15 PM PST",
  "Pacific/Auckland": "Jan 2, 1:15 PM GMT+13",
} as const;

it.each(TEST_TIME_ZONES)(
  "shows the local mint day and time in the collapsed header in %s",
  async (zone) => {
    const now = jest
      .spyOn(Date, "now")
      .mockReturnValue(Date.parse("2026-01-01T00:00:00Z"));
    try {
      await withHostTimeZone(zone, async () => {
        const current = launch(true);
        const start = Date.parse("2026-01-02T00:15:00Z") / 1000;
        current.phases = [
          {
            name: "Phase 0",
            start,
            end: start + 1800,
            root: "0x0",
            price_wei: "0",
          },
        ];
        jest.mocked(getForgeLaunch).mockResolvedValue(current);
        const { client } = renderUI(
          <DropForgeAutomationStatus
            claimId={123}
            onConfirmedWork={() => undefined}
          />
        );
        const toggle = await screen.findByRole("button", {
          name: "Automatic launch progress",
        });
        expect(toggle).toHaveAttribute("aria-expanded", "false");
        expect(
          screen.getByText(
            `Phase 0 setup complete · Mint opens at ${mintTimeByZone[zone]}`
          )
        ).toBeVisible();
        act(() => {
          client.setQueryData(forgeLaunchKey("0xcreator", 123), {
            ...current,
            manual_pending: true,
          });
        });
        await waitFor(() =>
          expect(screen.getByText("Manual transaction pending")).toBeVisible()
        );
        expect(toggle).toHaveAttribute("aria-expanded", "false");
      });
    } finally {
      now.mockRestore();
    }
  }
);

it("shows the next future action while an earlier action is overdue", async () => {
  const current = launch(false);
  const now = Math.floor(Date.now() / 1000);
  const opening = current.actions[0]!;
  opening.due = now - 60;
  opening.deadline = now + 60;
  current.actions.push({
    ...opening,
    id: "airdrop-team",
    kind: ActionKind.Airdrop,
    label: "Airdrop - Team",
    due: now + 1800,
    deadline: now + 3600,
  });
  jest.mocked(getForgeLaunch).mockResolvedValue(current);
  renderUI(
    <DropForgeAutomationStatus
      claimId={123}
      onConfirmedWork={() => undefined}
    />
  );
  fireEvent.click(
    await screen.findByRole("button", {
      name: "Automatic launch progress",
    })
  );
  expect(screen.getByText(/Next automatic action/)).toHaveTextContent(
    "Airdrop - Team"
  );
});

it("only offers Retry now when the server allows it and submits the current revision", async () => {
  const current = launch(false);
  const action = current.actions[0]!;
  action.wallet_blocked = true;
  action.wallet_retry_available = false;
  jest.mocked(getForgeLaunch).mockResolvedValue(current);
  jest.mocked(commonApiPost).mockResolvedValue(current);
  const { client } = renderUI(
    <DropForgeAutomationStatus
      claimId={123}
      onConfirmedWork={() => undefined}
    />
  );
  const toggle = await screen.findByRole("button", {
    name: "Automatic launch progress",
  });
  expect(toggle).toHaveAttribute("aria-expanded", "false");
  expect(screen.getByText("Auto Launch blocked")).toBeVisible();
  fireEvent.click(toggle);
  await screen.findByText("No automatic retry scheduled.");
  expect(screen.queryByRole("button", { name: "Retry now" })).toBeNull();
  act(() => {
    client.setQueryData(forgeLaunchKey("0xcreator", 123), {
      ...current,
      actions: [{ ...action, wallet_retry_available: true }],
    });
  });
  fireEvent.click(await screen.findByRole("button", { name: "Retry now" }));
  await waitFor(() =>
    expect(commonApiPost).toHaveBeenCalledWith({
      endpoint: "drop-forge/launches/0xcreator/123/control",
      body: { revision: current.revision, operation: "RETRY" },
    })
  );
  expect(mockRequestAuth).toHaveBeenCalledTimes(1);
});
it.each([
  [1, "https://etherscan.io"],
  [11155111, "https://sepolia.etherscan.io"],
  [137, null],
])(
  "uses only the explicitly supported explorer for chain %i",
  async (chain, explorer) => {
    const current = launch(true);
    current.chain_id = chain as number;
    const action = current.actions[0];
    if (!action) throw new Error("Launch fixture must contain initialization");
    action.hash = "0x" + "a".repeat(64);
    jest.mocked(getForgeLaunch).mockResolvedValue(current);
    renderUI(
      <DropForgeAutomationStatus
        claimId={123}
        onConfirmedWork={() => undefined}
      />
    );
    fireEvent.click(
      await screen.findByRole("button", { name: "Automatic launch progress" })
    );
    fireEvent.click(screen.getByText("Phase 0 setup").closest("summary")!);
    expect(screen.getByText("Initialized on-chain")).toBeVisible();
    if (explorer)
      expect(
        screen.getByRole("link", { name: /^View Tx for transaction/ })
      ).toHaveAttribute("href", `${explorer}/tx/${action.hash}`);
    else
      expect(
        screen.queryByRole("link", { name: /^View Tx for transaction/ })
      ).not.toBeInTheDocument();
  }
);
it.each([
  [true, "Initialized manually"],
  [false, "Initialized on-chain"],
  [null, "Initialized manually"],
])(
  "labels confirmed initialization with a matching manual receipt (%s)",
  async (matches, label) => {
    const current = launch(true);
    const action = current.actions[0]!;
    const hash = `0x${"a".repeat(64)}`;
    Object.assign(action, {
      hash: matches === null ? null : hash,
      observed: true,
      manual_transaction: {
        hash: matches === false ? `0x${"b".repeat(64)}` : hash,
        state: ManualState.Confirmed,
      },
    });
    jest.mocked(getForgeLaunch).mockResolvedValue(current);
    renderUI(
      <DropForgeAutomationStatus
        claimId={123}
        onConfirmedWork={() => undefined}
      />
    );
    fireEvent.click(
      await screen.findByRole("button", { name: "Automatic launch progress" })
    );
    const phase = screen.getByText("Phase 0 setup").closest("summary")!;
    expect(phase).toHaveTextContent("Completed");
    fireEvent.click(phase);
    expect(screen.getByText(label)).toBeVisible();
    expect(
      screen.getByRole("link", { name: /^View Tx for transaction/ })
    ).toHaveAttribute("href", `https://etherscan.io/tx/${hash}`);
  }
);

it("queues Launch once and shows durable initialization rather than a wallet transaction prompt", async () => {
  jest.mocked(getForgeLaunch).mockResolvedValue(null);
  jest.mocked(requestForgeLaunch).mockResolvedValue(launch(false));
  renderUI(
    <CraftLaunchActions claimId={123} metadata="published" dirty={false} />
  );
  await waitFor(() =>
    expect(screen.getByRole("button", { name: "Launch" })).toBeEnabled()
  );
  fireEvent.click(screen.getByRole("button", { name: "Launch" }));
  await waitFor(() =>
    expect(requestForgeLaunch).toHaveBeenCalledWith("0xcreator", 123, false)
  );
  const button = await screen.findByRole("button", { name: "Initializing…" });
  expect(button).toBeDisabled();
  expect(button).toHaveAttribute("aria-busy", "true");
  fireEvent.click(button);
  expect(requestForgeLaunch).toHaveBeenCalledTimes(1);
});
it("shows a durable blocked state when the initialization wallet lacks permission", async () => {
  const retryAt = Math.floor(Date.now() / 1000) + 3600;
  const current = launch(false);
  const reason = "Operational signer lacks creator-admin permission";
  Object.assign(current.actions[0]!, {
    wallet_blocked: true,
    attempt_error: reason,
    retry_at: retryAt,
  });
  jest.mocked(getForgeLaunch).mockResolvedValue(current);
  renderUI(
    <CraftLaunchActions claimId={123} metadata="published" dirty={false} />
  );

  const button = await screen.findByRole("button", {
    name: "Initialization blocked",
  });
  expect(button).toBeDisabled();
  expect(button).not.toHaveAttribute("aria-busy", "true");
  expect(screen.getByText(reason)).toBeVisible();
  expect(screen.getByText(/^Next attempt · /)).toBeVisible();
  expect(
    screen.getByText("A Launch admin can initialize the claim manually.")
  ).toBeVisible();
  fireEvent.click(button);
  expect(requestForgeLaunch).not.toHaveBeenCalled();
});
it("shows a scheduled initialization retry separately from a wallet block", async () => {
  const retryAt = Math.floor(Date.now() / 1000) + 3600;
  const current = launch(false);
  current.phases = [
    { name: "Phase 0", start: 10, end: 20, root: "0x0", price_wei: "0" },
  ];
  Object.assign(current.actions[0]!, {
    wallet_blocked: false,
    attempt_error: "Temporary provider error",
    retry_at: retryAt,
  });
  jest.mocked(getForgeLaunch).mockResolvedValue(current);
  renderUI(
    <CraftLaunchActions claimId={123} metadata="published" dirty={false} />
  );
  const button = await screen.findByRole("button", { name: "Retry scheduled" });
  expect(button).toBeDisabled();
  expect(button).not.toHaveAttribute("aria-busy", "true");
  expect(screen.getByText(/^Next attempt · /)).toBeVisible();
  expect(getLaunchInlineStatuses(current, "phase0")?.setup?.key).toBe(
    "retryScheduled"
  );
});

const retryAt = Date.UTC(2026, 11, 4, 15, 28) / 1000;
const expectedRetryByZone = {
  UTC: "Next attempt · Dec 4, 2026, 3:28 PM UTC",
  "America/Los_Angeles": "Next attempt · Dec 4, 2026, 7:28 AM PST",
  "Pacific/Auckland": "Next attempt · Dec 5, 2026, 4:28 AM GMT+13",
} satisfies Record<(typeof TEST_TIME_ZONES)[number], string>;

it.each(TEST_TIME_ZONES)(
  "shows the earliest future retry in %s even with another action blocked",
  async (zone) => {
    const clock = jest
      .spyOn(Date, "now")
      .mockReturnValue((retryAt - 60) * 1000);
    try {
      await withHostTimeZone(zone, async () => {
        const current = launch(false);
        const initial = current.actions[0]!;
        current.actions = [
          { ...initial, wallet_blocked: true },
          {
            ...initial,
            id: "due-action",
            attempt_error: "Temporary provider error",
            retry_at: retryAt - 60,
          },
          {
            ...initial,
            id: "signed",
            state: ActionState.Signed,
            retry_at: retryAt,
          },
        ];
        jest.mocked(getForgeLaunch).mockResolvedValue(current);
        renderUI(
          <DropForgeAutomationStatus
            claimId={123}
            onConfirmedWork={jest.fn()}
          />
        );
        const header = await screen.findByRole("status");
        expect(header).toHaveTextContent("Auto Launch blocked");
        expect(header).toHaveTextContent(expectedRetryByZone[zone]);
        const due = current.actions[1]!;
        expect(
          getDropForgeActionRetryAt(due, (retryAt - 60) * 1000)
        ).toBeUndefined();
        expect(isDropForgeActionBlocked(due)).toBe(false);
      });
    } finally {
      clock.mockRestore();
    }
  }
);

it("starts collapsed on each visit and only toggles when the operator chooses", async () => {
  const current = launch(false);
  jest.mocked(getForgeLaunch).mockResolvedValue({
    ...current,
    manual_pending: true,
    manual_wallet_hold: false,
  });
  const { client, unmount } = renderUI(
    <DropForgeAutomationStatus claimId={123} onConfirmedWork={jest.fn()} />
  );
  const toggle = await screen.findByRole("button", {
    name: "Automatic launch progress",
  });
  const status = screen.getByRole("status");
  const setManualPending = (manual_pending: boolean) => {
    act(() => {
      client.setQueryData(forgeLaunchKey("0xcreator", 123), {
        ...current,
        manual_pending,
        manual_wallet_hold: false,
      });
    });
  };

  expect(toggle).toHaveAttribute("aria-expanded", "false");
  expect(status).toHaveTextContent("Manual transaction pending");
  expect(
    screen.queryByRole("textbox", { name: "Manual transaction hash" })
  ).not.toBeInTheDocument();

  setManualPending(false);
  await waitFor(() => expect(status).toHaveTextContent("In progress"));
  setManualPending(true);
  await waitFor(() =>
    expect(status).toHaveTextContent("Manual transaction pending")
  );
  expect(toggle).toHaveAttribute("aria-expanded", "false");

  fireEvent.click(toggle);
  expect(
    screen.queryByRole("textbox", { name: "Manual transaction hash" })
  ).not.toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Clear wallet hold" })
  ).not.toBeInTheDocument();
  setManualPending(false);
  await waitFor(() => expect(status).toHaveTextContent("In progress"));
  expect(toggle).toHaveAttribute("aria-expanded", "true");

  unmount();
  renderUI(
    <DropForgeAutomationStatus claimId={123} onConfirmedWork={jest.fn()} />
  );
  expect(
    await screen.findByRole("button", { name: "Automatic launch progress" })
  ).toHaveAttribute("aria-expanded", "false");
  expect(screen.getByRole("status")).toHaveTextContent(
    "Manual transaction pending"
  );
});

it("updates the animation panel's default and disabled state without remounting its content", () => {
  const onOpen = jest.fn();
  const section = (defaultOpen: boolean, disabled = false) => (
    <DropForgeAccordionSection
      title="Animation"
      defaultOpen={defaultOpen}
      disabled={disabled}
      onOpen={onOpen}
    >
      <input aria-label="Animation URL" />
    </DropForgeAccordionSection>
  );
  const { rerender } = render(section(false));
  const toggle = screen.getByRole("button", { name: "Animation" });
  expect(toggle).toHaveAttribute("aria-expanded", "false");

  rerender(section(true));
  expect(toggle).toHaveAttribute("aria-expanded", "true");
  const field = screen.getByRole("textbox", { name: "Animation URL" });
  expect(onOpen).not.toHaveBeenCalled();

  rerender(section(true, true));
  expect(toggle).toBeDisabled();
  expect(toggle).toHaveAttribute("aria-expanded", "false");
  rerender(section(true));
  expect(toggle).toHaveAttribute("aria-expanded", "false");

  fireEvent.click(toggle);
  expect(screen.getByRole("textbox", { name: "Animation URL" })).toBe(field);
  expect(onOpen).toHaveBeenCalledTimes(1);
});

it("preserves the recovery hash and collapse choice when the claim details load", async () => {
  jest.mocked(getForgeLaunch).mockResolvedValue({
    ...launch(false),
    manual_pending: true,
    manual_wallet_hold: true,
  });
  type ContentProps = ComponentProps<typeof DropForgeLaunchClaimContent>;
  const props = {
    claimId: 123,
    activeMediaTab: "image",
    hasPublishedMetadata: false,
    automationStatus: (
      <DropForgeAutomationStatus claimId={123} onConfirmedWork={jest.fn()} />
    ),
  } satisfies Partial<ContentProps>;
  const { client, rerender } = renderUI(
    <DropForgeLaunchClaimContent {...(props as ContentProps)} claim={null} />
  );
  const toggle = await screen.findByRole("button", {
    name: "Automatic launch progress",
  });
  fireEvent.click(toggle);
  fireEvent.click(
    screen.getByRole("button", { name: "I sent the transaction" })
  );
  expect(
    screen.getByRole("textbox", { name: "Manual transaction hash" })
  ).toHaveFocus();
  fireEvent.click(screen.getByRole("button", { name: "Back to wallet hold" }));
  expect(
    screen.getByRole("button", { name: "I sent the transaction" })
  ).toHaveFocus();
  fireEvent.click(
    screen.getByRole("button", { name: "I sent the transaction" })
  );
  const hashField = screen.getByRole("textbox", {
    name: "Manual transaction hash",
  });
  const hash = `0x${"a".repeat(64)}`;
  fireEvent.change(hashField, { target: { value: hash } });
  fireEvent.click(toggle);

  rerender(
    <QueryClientProvider client={client}>
      <DropForgeLaunchClaimContent
        {...(props as ContentProps)}
        claim={{
          drop_id: "claim-drop",
          contract: "0xcreator",
          claim_id: 123,
          name: "Test claim",
          description: "",
          attributes: [],
        }}
      />
    </QueryClientProvider>
  );

  expect(
    screen.getByRole("button", { name: "Automatic launch progress" })
  ).toBe(toggle);
  expect(toggle).toHaveAttribute("aria-expanded", "false");
  fireEvent.click(toggle);
  expect(hashField).toBeVisible();
  expect(hashField).toHaveValue(hash);
});

it("offers the hash form only after the operator identifies a missing submission", async () => {
  jest.mocked(getForgeLaunch).mockResolvedValue({
    ...launch(false),
    manual_pending: true,
    manual_wallet_hold: true,
  });
  renderUI(
    <DropForgeAutomationStatus claimId={123} onConfirmedWork={jest.fn()} />
  );
  fireEvent.click(
    await screen.findByRole("button", { name: "Automatic launch progress" })
  );
  expect(
    screen.getByRole("button", { name: "Clear wallet hold" })
  ).toBeVisible();
  expect(
    screen.queryByRole("textbox", { name: "Manual transaction hash" })
  ).not.toBeInTheDocument();

  fireEvent.click(
    screen.getByRole("button", { name: "I sent the transaction" })
  );
  expect(
    screen.queryByRole("button", { name: "Clear wallet hold" })
  ).not.toBeInTheDocument();
  const hash = `0x${"a".repeat(64)}`;
  fireEvent.change(
    screen.getByRole("textbox", { name: "Manual transaction hash" }),
    {
      target: { value: hash },
    }
  );
  fireEvent.change(screen.getByRole("combobox", { name: "Airdrop category" }), {
    target: { value: "TEAM_AIRDROP" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Record transaction" }));
  await waitFor(() => {
    expect(finishForgeManual).toHaveBeenCalledWith(
      "0xcreator",
      123,
      null,
      hash,
      "TEAM_AIRDROP"
    );
  });
});

it("uses the captured hash for a failed recording without offering to clear its hold", async () => {
  const retry = jest.fn();
  const replace = jest.fn().mockResolvedValue(undefined);
  jest.mocked(getForgeLaunch).mockResolvedValue({
    ...launch(false),
    manual_pending: true,
    manual_wallet_hold: true,
  });
  renderUI(
    <DropForgeAutomationStatus
      claimId={123}
      onConfirmedWork={jest.fn()}
      recording={{ failed: true, busy: false, retry, replace }}
    />
  );
  fireEvent.click(
    await screen.findByRole("button", { name: "Automatic launch progress" })
  );
  expect(
    screen.queryByRole("button", { name: "Clear wallet hold" })
  ).not.toBeInTheDocument();
  expect(
    screen.getByRole("textbox", { name: "Manual transaction hash" })
  ).not.toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Retry recording" }));
  expect(retry).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByText("Use a different transaction hash"));
  const hash = `0x${"b".repeat(64)}`;
  fireEvent.change(
    screen.getByRole("textbox", { name: "Manual transaction hash" }),
    {
      target: { value: hash },
    }
  );
  fireEvent.click(screen.getByRole("button", { name: "Record transaction" }));
  await waitFor(() => expect(replace).toHaveBeenCalledWith(hash, undefined));
});

it("retains wallet-hold recovery with the older API", async () => {
  jest.mocked(getForgeLaunch).mockResolvedValue({
    ...launch(false),
    manual_pending: true,
  });
  renderUI(
    <DropForgeAutomationStatus claimId={123} onConfirmedWork={jest.fn()} />
  );
  fireEvent.click(
    await screen.findByRole("button", { name: "Automatic launch progress" })
  );
  expect(
    screen.getByRole("button", { name: "Clear wallet hold" })
  ).toBeVisible();
});

it.each([
  { recoverableHashes: undefined, expected: 1 },
  { recoverableHashes: [], expected: 0 },
])(
  "offers $expected review form(s) with the recovery list $recoverableHashes",
  async ({ recoverableHashes, expected }) => {
    const current = launch(false);
    const initialization = current.actions[0]!;
    const artist = {
      ...initialization,
      id: "artist",
      kind: ActionKind.Airdrop,
      label: "Airdrop - Artist",
    };
    const recoverable = `0x${"a".repeat(64)}`;
    const mismatch = `0x${"b".repeat(64)}`;
    jest.mocked(getForgeLaunch).mockResolvedValue({
      ...current,
      manual_pending: true,
      ...(recoverableHashes
        ? { recoverable_manual_transaction_hashes: recoverableHashes }
        : {}),
      actions: [
        initialization,
        artist,
        { ...artist, id: "team", label: "Airdrop - Team" },
      ].map((action, index) => ({
        ...action,
        manual_transaction: {
          state: ManualState.NeedsReview,
          hash: index === 0 ? mismatch : recoverable,
          ...(index === 0 ? {} : { error: "Verify the airdrop category" }),
        },
      })),
    });
    renderUI(
      <DropForgeAutomationStatus claimId={123} onConfirmedWork={jest.fn()} />
    );
    fireEvent.click(
      await screen.findByRole("button", { name: "Automatic launch progress" })
    );
    const review = screen.queryAllByText(/Review transaction 0x/);
    expect(review).toHaveLength(expected);
    if (expected === 0) return;
    fireEvent.click(review[0]!);
    expect(
      screen.getByRole("textbox", { name: "Manual transaction hash" })
    ).toHaveValue(recoverable);
    expect(
      screen.getByRole("button", { name: "Clear wallet hold" })
    ).not.toBeVisible();
  }
);

it.each([false, true])(
  "shows the automated confirmation target only when unblocked (wallet blocked = %s)",
  async (walletBlocked) => {
    const current = launch(false);
    Object.assign(current.actions[0]!, {
      state: ActionState.Signed,
      hash: `0x${"a".repeat(64)}`,
      confirmations: 5,
      required_confirmations: 6,
      wallet_blocked: walletBlocked,
    });
    jest.mocked(getForgeLaunch).mockResolvedValue(current);
    renderUI(
      <DropForgeAutomationStatus claimId={123} onConfirmedWork={jest.fn()} />
    );
    fireEvent.click(
      await screen.findByRole("button", { name: "Automatic launch progress" })
    );
    const setup = screen.getByText("Phase 0 setup").closest("summary");
    if (setup && !setup.parentElement?.hasAttribute("open"))
      fireEvent.click(setup);
    const confirmations = "On-chain · 5 of 6 confirmations";
    if (walletBlocked) {
      expect(screen.getByText("Blocked")).toBeVisible();
      expect(screen.queryByText(confirmations)).not.toBeInTheDocument();
    } else {
      expect(screen.getByText(confirmations)).toBeVisible();
    }
    expect(
      screen.getByRole("link", { name: /^View Tx for transaction/ })
    ).toBeVisible();
  }
);

it("keeps manual initialization actionable under the closed blocked automation panel", async () => {
  const current = launch(false);
  Object.assign(current.actions[0]!, {
    wallet_blocked: true,
    attempt_error: "Operational signer lacks creator-admin permission",
  });
  jest.mocked(getForgeLaunch).mockResolvedValue(current);
  const initializeManually = jest.fn();
  const props: Partial<ComponentProps<typeof DropForgeLaunchClaimContent>> = {
    claim: {
      drop_id: "claim-drop",
      contract: "0xcreator",
      claim_id: 123,
      metadata_location: "published",
      name: "Test claim",
      description: "",
      attributes: [],
    },
    claimId: 123,
    activeMediaTab: "image",
    hasPublishedMetadata: true,
    isInitialized: false,
    manifoldClaim: null,
    automationLaunch: current,
    selectedPhase: "phase0",
    selectedPhaseDiffs: {
      editionSize: false,
      cost: false,
      merkleRoot: false,
      startDate: false,
      endDate: false,
    },
    selectedPhasePriceValue: "",
    selectedPhaseWindowStartValue: "",
    selectedPhaseWindowEndValue: "",
    mintingClaimActionsByName: {},
    subscriptionAirdropSections: [],
    selectedPhaseActionDisabled: false,
    selectedPhaseActionLabel: "Initialize Claim",
    onSelectedPhaseAction: initializeManually,
    automationStatus: (
      <DropForgeAutomationStatus claimId={123} onConfirmedWork={jest.fn()} />
    ),
  };
  renderUI(
    <DropForgeLaunchClaimContent
      {...(props as ComponentProps<typeof DropForgeLaunchClaimContent>)}
    />
  );

  const onChain = screen.getByRole("button", {
    name: "On-Chain Claim - Not Initialized",
  });
  const panel = await screen.findByRole("region", {
    name: "Automatic launch progress",
  });
  expect(panel.querySelector("[aria-expanded]")).toHaveAttribute(
    "aria-expanded",
    "false"
  );
  const initialize = screen.getByRole("button", { name: "Initialize Claim" });
  expect(panel).not.toContainElement(initialize);
  expect(onChain.compareDocumentPosition(panel)).toBe(
    Node.DOCUMENT_POSITION_FOLLOWING
  );
  expect(panel.compareDocumentPosition(initialize)).toBe(
    Node.DOCUMENT_POSITION_FOLLOWING
  );
  expect(initialize).toBeEnabled();
  fireEvent.click(initialize);
  expect(initializeManually).toHaveBeenCalledTimes(1);
  expect(commonApiPost).not.toHaveBeenCalled();
});
it("offers Update Claim only for republished changes and retains state after loading", async () => {
  jest.mocked(getForgeLaunch).mockResolvedValue(launch(true, "old"));
  jest.mocked(requestForgeLaunch).mockResolvedValue({
    ...launch(true, "old"),
    actions: [
      ...launch(true).actions,
      {
        id: "metadata",
        kind: "METADATA",
        state: "PENDING",
        phase: 0,
        due: 1,
        deadline: 100,
        recipients: 0,
      },
    ],
  } as ApiDropForgeLaunch);
  renderUI(<CraftLaunchActions claimId={123} metadata="new" dirty={false} />);
  await waitFor(() =>
    expect(screen.getByRole("button", { name: "Update Claim" })).toBeEnabled()
  );
  fireEvent.click(screen.getByRole("button", { name: "Update Claim" }));
  expect(
    await screen.findByRole("button", { name: "Updating…" })
  ).toBeDisabled();
  expect(requestForgeLaunch).toHaveBeenCalledWith("0xcreator", 123, true);
});
it("disables Launch and explains that Automatic launch is off", async () => {
  jest.mocked(getForgeLaunch).mockResolvedValue(null);
  jest.mocked(useDropForgeSettings).mockReturnValue({
    data: { automation_enabled: false },
  } as ReturnType<typeof useDropForgeSettings>);
  renderUI(
    <CraftLaunchActions claimId={123} metadata="published" dirty={false} />
  );
  await screen.findByText("Automatic launch is off.");
  const launchButton = screen.getByRole("button", { name: "Launch" });
  expect(launchButton).toBeDisabled();
  fireEvent.click(launchButton);
  expect(requestForgeLaunch).not.toHaveBeenCalled();
});
it("shows the Auto Launch pill and initialized state with current metadata", async () => {
  jest.mocked(getForgeLaunch).mockResolvedValue(launch(true));
  renderUI(
    <CraftLaunchActions claimId={123} metadata="published" dirty={false} />
  );
  await screen.findByText("Claim initialized");
  expect(screen.getByText("Auto Launch")).toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Update Claim" })
  ).not.toBeInTheDocument();
});
it("prevents launch for unpublished or unsaved changes", async () => {
  jest.mocked(getForgeLaunch).mockResolvedValue(null);
  renderUI(<CraftLaunchActions claimId={123} metadata={null} dirty />);
  const section = within(await screen.findByRole("region", { name: "Launch" }));
  expect(section.getByRole("heading", { name: "Launch" })).toBeInTheDocument();
  expect(section.getByRole("status")).toHaveTextContent(
    "Save and publish Craft changes before continuing."
  );
  expect(section.getByRole("button", { name: "Launch" })).toBeDisabled();
  expect(requestForgeLaunch).not.toHaveBeenCalled();
});
it.each<[number, string]>([
  [123, ""],
  [123, "   "],
  [Number.NaN, "plan"],
  [0, "plan"],
  [1.5, "plan"],
])("blocks processing for claim %s and plan %j", (claim, plan) => {
  renderUI(
    <ProcessAndFinalize
      contract="0xcreator"
      claim={claim}
      plan={plan}
      phaseIds={["p0", "p1", "p2"]}
    />
  );

  const button = screen.getByRole("button", { name: "Process and Finalize" });
  expect(button).toBeDisabled();
  fireEvent.click(button);
  expect(latestForgeProcess).not.toHaveBeenCalled();
  expect(mockRequestAuth).not.toHaveBeenCalled();
  expect(startForgeProcess).not.toHaveBeenCalled();
});

it.each(["Phase 1", "phase1", "P 1", "p1", " 1 "])(
  "accepts the phase alias %s and keeps numeric phase order",
  (name) => {
    expect(
      resolveForgePhaseInputs([
        { id: "third", name: "P2" },
        { id: "second", name },
        { id: "first", name: "0" },
        { id: "public", name: "Public" },
      ])
    ).toEqual({
      phaseIds: ["first", "second", "third"],
      missing: [],
      duplicates: [],
    });
  }
);

it("offers a read-only retry when processing status is unavailable", async () => {
  jest
    .mocked(latestForgeProcess)
    .mockRejectedValue(new Error("Status unavailable"));
  renderUI(
    <ProcessAndFinalize
      contract="0xcreator"
      claim={123}
      plan="plan"
      phaseIds={["p0", "p1", "p2"]}
    />
  );
  expect(
    await screen.findByText(
      "Couldn’t load processing status",
      {},
      { timeout: 5000 }
    )
  ).toBeVisible();
  expect(
    screen.queryByRole("button", { name: "Process and Finalize" })
  ).not.toBeInTheDocument();
  jest.mocked(latestForgeProcess).mockResolvedValue(null);
  fireEvent.click(screen.getByRole("button", { name: "Retry status check" }));
  expect(
    await screen.findByRole("button", { name: "Process and Finalize" })
  ).toBeEnabled();
  expect(startForgeProcess).not.toHaveBeenCalled();
});

it("explains missing and duplicate phases without submitting a job", async () => {
  jest.mocked(latestForgeProcess).mockResolvedValue(null);
  const phases = resolveForgePhaseInputs([
    { id: "second", name: "P1" },
    { id: "duplicate", name: "1" },
    { id: "unrelated", name: "Phase 20" },
    { id: "first", name: "0" },
  ]);
  renderUI(
    <ProcessAndFinalize
      contract="0xcreator"
      claim={123}
      plan="plan"
      phaseIds={phases.phaseIds}
      phaseIssues={phases}
      manualAction={<button type="button">Prepare manually</button>}
    />
  );

  const button = screen.getByRole("button", { name: "Process and Finalize" });
  const manual = screen.getByRole("button", { name: "Prepare manually" });
  const reason = screen.getByText(/^Missing from this plan: Phase 2/);
  expect(button.parentElement).toContainElement(manual);
  expect(button.parentElement).not.toContainElement(reason);
  expect(button).toBeDisabled();
  expect(button).toHaveAccessibleDescription(
    "Missing from this plan: Phase 2. Multiple phases match Phase 1. Rename the duplicates in EMMA."
  );
  fireEvent.click(button);
  expect(startForgeProcess).not.toHaveBeenCalled();
});

it("shows the saved checkpoint while a background job is pending", async () => {
  jest.mocked(latestForgeProcess).mockResolvedValue({
    id: "job",
    contract: "0xcreator",
    claim_id: 123,
    kind: JobKind.ProcessAll,
    status: JobStatus.Pending,
    step: 2,
    updated_at: 1,
  } as ApiDropForgeJob);
  renderUI(
    <ProcessAndFinalize
      contract="0xcreator"
      claim={123}
      plan="plan"
      phaseIds={["p0", "p1", "p2"]}
    />
  );
  await waitFor(() =>
    expect(screen.getByRole("status")).toHaveTextContent(
      "Processing and finalizing… · Step 3 of 5"
    )
  );
  expect(screen.queryByRole("button")).not.toBeInTheDocument();
  expect(startForgeProcess).not.toHaveBeenCalled();
});

it("runs one Process and Finalize operation and restores its completed state on refresh", async () => {
  const job = {
    id: "job",
    contract: "0xcreator",
    claim_id: 123,
    kind: "PROCESS_ALL",
    status: "PENDING",
    step: 0,
    updated_at: 1,
  } as ApiDropForgeJob;
  jest.mocked(latestForgeProcess).mockResolvedValue(null);
  jest.mocked(startForgeProcess).mockResolvedValue(job);
  const mounted = renderUI(
    <ProcessAndFinalize
      contract="0xcreator"
      claim={123}
      plan="plan"
      phaseIds={["p0", "p1", "p2"]}
    />
  );
  await waitFor(() =>
    expect(
      screen.getByRole("button", { name: "Process and Finalize" })
    ).toBeEnabled()
  );
  fireEvent.click(screen.getByRole("button", { name: "Process and Finalize" }));
  await waitFor(() =>
    expect(screen.getByRole("status")).toHaveTextContent(
      "Processing and finalizing… · Step 1 of 5"
    )
  );
  expect(screen.queryByRole("button")).not.toBeInTheDocument();
  expect(startForgeProcess).toHaveBeenCalledTimes(1);
  mounted.unmount();
  jest.mocked(latestForgeProcess).mockResolvedValue({
    ...job,
    status: "COMPLETED",
    phase_ids: ["p0", "p1", "p2"],
    step: 4,
  } as ApiDropForgeJob);
  renderUI(
    <ProcessAndFinalize
      contract="0xcreator"
      claim={123}
      plan="plan"
      phaseIds={["p0", "p1", "p2"]}
    />
  );
  await waitFor(() =>
    expect(screen.getByRole("status")).toHaveTextContent(
      "Completed · Lists ready to download"
    )
  );
  expect(screen.queryByRole("button")).not.toBeInTheDocument();
  expect(startForgeProcess).toHaveBeenCalledTimes(1);
});

it("uses a fresh request ID when processing again after a reset", async () => {
  jest.mocked(latestForgeProcess).mockResolvedValue(null);
  jest
    .mocked(startForgeProcess)
    .mockImplementation(async (_contract, _claim, _plan, phaseIds, id) => ({
      id,
      contract: "0xcreator",
      claim_id: 123,
      kind: JobKind.ProcessAll,
      status: JobStatus.Pending,
      phase_ids: phaseIds,
      step: 0,
      result_json: null,
      error: null,
      updated_at: 1,
    }));
  const { client } = renderUI(
    <ProcessAndFinalize
      contract="0xcreator"
      claim={123}
      plan="plan"
      phaseIds={["p0", "p1", "p2"]}
    />
  );
  const readyButton = () =>
    screen.getByRole("button", { name: "Process and Finalize" });
  await waitFor(() => expect(readyButton()).toBeEnabled());
  fireEvent.click(readyButton());
  expect(await screen.findByText("Processing and finalizing…")).toBeVisible();
  await waitFor(() => expect(startForgeProcess).toHaveBeenCalledTimes(1));

  await act(async () => {
    await client.refetchQueries({
      queryKey: forgeProcessKey("0xcreator", 123, "plan"),
    });
  });
  await waitFor(() => expect(readyButton()).toBeEnabled());
  fireEvent.click(readyButton());
  await waitFor(() => expect(startForgeProcess).toHaveBeenCalledTimes(2));
  const [firstCall, secondCall] = jest.mocked(startForgeProcess).mock.calls;
  expect(secondCall?.[4]).not.toBe(firstCall?.[4]);
});

it("refreshes the existing manual view only when another action confirms", async () => {
  jest.mocked(getForgeLaunch).mockResolvedValue(launch(false));
  const refresh = jest.fn();
  const { client, rerender } = renderUI(
    <DropForgeAutomationStatus claimId={123} onConfirmedWork={refresh} />
  );
  await screen.findByRole("button", { name: "Automatic launch progress" });
  expect(refresh).not.toHaveBeenCalled();
  await act(async () => {
    client.setQueryData(forgeLaunchKey("0xcreator", 123), launch(true));
  });
  await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
  await act(async () => {
    client.setQueryData(forgeLaunchKey("0xcreator", 123), {
      ...launch(true),
      revision: 2,
    });
  });
  expect(refresh).toHaveBeenCalledTimes(1);
  const nextCallback = jest.fn();
  rerender(
    <QueryClientProvider client={client}>
      <DropForgeAutomationStatus claimId={123} onConfirmedWork={nextCallback} />
    </QueryClientProvider>
  );
  expect(nextCallback).not.toHaveBeenCalled();
});

it("allows a newer publication to replace a blocked unsigned metadata request", async () => {
  jest.mocked(getForgeLaunch).mockResolvedValue({
    ...launch(true, "old"),
    state: "BLOCKED",
    error: "A newer Craft publication exists; request its metadata update",
    actions: [
      ...launch(true).actions,
      {
        id: "metadata-old",
        kind: "METADATA",
        state: "PENDING",
        phase: 0,
        due: 1,
        deadline: 100,
        recipients: 0,
      },
    ],
  } as ApiDropForgeLaunch);
  jest.mocked(requestForgeLaunch).mockResolvedValue(launch(true, "latest"));
  renderUI(
    <CraftLaunchActions claimId={123} metadata="latest" dirty={false} />
  );
  await waitFor(() =>
    expect(screen.getByRole("button", { name: "Update Claim" })).toBeEnabled()
  );
  fireEvent.click(screen.getByRole("button", { name: "Update Claim" }));
  await waitFor(() =>
    expect(requestForgeLaunch).toHaveBeenCalledWith("0xcreator", 123, true)
  );
});

it.each([
  [JobStatus.Completed, undefined],
  [JobStatus.Completed, ["old0", "old1", "old2"]],
  [JobStatus.AwaitingAuth, ["old0", "old1", "old2"]],
])(
  "requires reset for a %s job with stale phase evidence %j",
  async (status, phaseIds) => {
    jest.mocked(latestForgeProcess).mockResolvedValue({
      id: "job",
      status,
      phase_ids: phaseIds,
      kind: "PROCESS_ALL",
      step: 5,
    } as ApiDropForgeJob);
    renderUI(
      <ProcessAndFinalize
        contract="creator"
        claim={123}
        plan="plan"
        phaseIds={["p0", "p1", "p2"]}
      />
    );
    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent(
        /^Inputs changed\. Reset the distribution before processing again\.$/
      )
    );
    const button = screen.getByRole("button", {
      name:
        status === JobStatus.AwaitingAuth
          ? "Sign in to resume"
          : "Process and Finalize",
    });
    expect(button).toBeDisabled();
    fireEvent.click(button);
    expect(mockRequestAuth).not.toHaveBeenCalled();
    expect(startForgeProcess).not.toHaveBeenCalled();
  }
);

it("shows progress while a job with changed phase inputs is still running", async () => {
  jest.mocked(latestForgeProcess).mockResolvedValue({
    id: "job",
    status: JobStatus.Pending,
    phase_ids: ["old0", "old1", "old2"],
    kind: JobKind.ProcessAll,
    step: 1,
  } as ApiDropForgeJob);
  renderUI(
    <ProcessAndFinalize
      contract="creator"
      claim={123}
      plan="plan"
      phaseIds={["p0", "p1", "p2"]}
    />
  );
  await waitFor(() =>
    expect(screen.getByRole("status")).toHaveTextContent(
      "Processing and finalizing… · Step 2 of 5"
    )
  );
  expect(screen.queryByRole("button")).not.toBeInTheDocument();
});

it("allows processing changed phases after an explicit reset invalidates the prior job", async () => {
  jest.mocked(latestForgeProcess).mockResolvedValue({
    id: "old-job",
    status: JobStatus.Failed,
    phase_ids: ["old0", "old1", "old2"],
    kind: JobKind.ProcessAll,
    step: 5,
    error: "Distribution reset; process again",
  } as ApiDropForgeJob);
  jest.mocked(startForgeProcess).mockResolvedValue({
    id: "new-job",
    status: JobStatus.Pending,
    phase_ids: ["p0", "p1", "p2"],
    kind: JobKind.ProcessAll,
    step: 0,
  } as ApiDropForgeJob);
  renderUI(
    <ProcessAndFinalize
      contract="creator"
      claim={123}
      plan="plan"
      phaseIds={["p0", "p1", "p2"]}
    />
  );
  const button = await screen.findByRole("button", {
    name: "Process and Finalize",
  });
  await waitFor(() => expect(button).toBeEnabled());
  expect(
    screen.queryByText(
      "Inputs changed. Reset the distribution before processing again."
    )
  ).not.toBeInTheDocument();
  fireEvent.click(button);
  await waitFor(() =>
    expect(startForgeProcess).toHaveBeenCalledWith(
      "creator",
      123,
      "plan",
      ["p0", "p1", "p2"],
      expect.any(String)
    )
  );
  expect(jest.mocked(startForgeProcess).mock.calls[0]?.[4]).not.toBe("old-job");
});

it("queues processing with a UUID even when the browser lacks randomUUID", async () => {
  const descriptor = Object.getOwnPropertyDescriptor(
    globalThis.crypto,
    "randomUUID"
  );
  Object.defineProperty(globalThis.crypto, "randomUUID", {
    configurable: true,
    value: undefined,
  });
  try {
    jest.mocked(latestForgeProcess).mockResolvedValue(null);
    jest.mocked(startForgeProcess).mockResolvedValue({
      id: "job",
      contract: "creator",
      claim_id: 123,
      kind: "PROCESS_ALL",
      status: "PENDING",
      step: 0,
      updated_at: 1,
    } as ApiDropForgeJob);
    renderUI(
      <ProcessAndFinalize
        contract="creator"
        claim={123}
        plan="plan"
        phaseIds={["p0", "p1", "p2"]}
      />
    );
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Process and Finalize" })
      ).toBeEnabled()
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Process and Finalize" })
    );
    await waitFor(() =>
      expect(startForgeProcess).toHaveBeenCalledWith(
        "creator",
        123,
        "plan",
        ["p0", "p1", "p2"],
        expect.stringMatching(
          /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i
        )
      )
    );
  } finally {
    if (descriptor)
      Object.defineProperty(globalThis.crypto, "randomUUID", descriptor);
    else Reflect.deleteProperty(globalThis.crypto, "randomUUID");
  }
});
it("reauthenticates and resumes the existing job after refresh without generating another operation", async () => {
  const waiting: ApiDropForgeJob = {
    id: "11111111-1111-4111-8111-111111111111",
    contract: "creator",
    claim_id: 123,
    kind: JobKind.ProcessAll,
    phase_ids: ["p0", "p1", "p2"],
    status: JobStatus.AwaitingAuth,
    step: 0,
    updated_at: 1,
  };
  jest.mocked(latestForgeProcess).mockResolvedValue(waiting);
  jest
    .mocked(startForgeProcess)
    .mockResolvedValue({ ...waiting, status: JobStatus.Pending });
  renderUI(
    <ProcessAndFinalize
      contract="creator"
      claim={123}
      plan="plan"
      phaseIds={["p0", "p1", "p2"]}
    />
  );
  fireEvent.click(
    await screen.findByRole("button", { name: "Sign in to resume" })
  );
  await waitFor(() =>
    expect(startForgeProcess).toHaveBeenCalledWith(
      "creator",
      123,
      "plan",
      ["p0", "p1", "p2"],
      waiting.id
    )
  );
  expect(mockRequestAuth).toHaveBeenCalledWith({ serverRejected: true });
  expect(await screen.findByText("Processing and finalizing…")).toBeVisible();
  expect(screen.queryByRole("button")).not.toBeInTheDocument();
});
it("leaves the waiting job intact when the operator cancels authentication", async () => {
  jest.mocked(latestForgeProcess).mockResolvedValue({
    id: "job",
    contract: "creator",
    claim_id: 123,
    kind: JobKind.ProcessAll,
    phase_ids: ["p0", "p1", "p2"],
    status: JobStatus.AwaitingAuth,
    step: 0,
    updated_at: 1,
  });
  mockRequestAuth.mockResolvedValue({ success: false });
  renderUI(
    <ProcessAndFinalize
      contract="creator"
      claim={123}
      plan="plan"
      phaseIds={["p0", "p1", "p2"]}
    />
  );
  fireEvent.click(
    await screen.findByRole("button", { name: "Sign in to resume" })
  );
  await waitFor(() => expect(mockRequestAuth).toHaveBeenCalled());
  expect(startForgeProcess).not.toHaveBeenCalled();
  expect(
    screen.getByRole("button", { name: "Sign in to resume" })
  ).toBeEnabled();
});

it("groups phase actions and shows independent errors, skips and later pending work", async () => {
  const current = launch(true);
  const initialized = current.actions[0];
  if (!initialized) throw new Error("Initialization fixture missing");
  initialized.group = "phase-0";
  initialized.observed = true;
  current.phases = [
    { name: "Phase 0", start: 10, end: 20, root: "root", price_wei: "0" },
    { name: "Phase 1", start: 30, end: 40, root: "next", price_wei: "0" },
    { name: "Public", start: 50, end: 60, root: "public", price_wei: "0" },
  ];
  const retryAt = Math.floor(Date.now() / 1000) + 60;
  current.actions.push(
    {
      ...initialized,
      id: "airdrop-0",
      label: "Phase 0 subscriber airdrops",
      kind: ActionKind.Airdrop,
      state: ActionState.Pending,
      observed: false,
      attempt_error: "Insufficient gas funds",
      attempt_count: 1,
      retry_at: retryAt,
      wallet_blocked: true,
    },
    {
      ...initialized,
      id: "team",
      label: "Airdrop - Team",
      kind: ActionKind.Airdrop,
      state: ActionState.Pending,
      observed: false,
      attempt_error: "Signer is unavailable",
      retry_at: retryAt,
      wallet_blocked: true,
    },
    {
      ...initialized,
      id: "phase-1",
      kind: ActionKind.Update,
      state: ActionState.Pending,
      group: "phase-1",
      phase: 1,
      observed: false,
    },
    {
      ...initialized,
      id: "pay-artist",
      kind: ActionKind.PayArtist,
      label: "Pay Artist",
      state: ActionState.Pending,
      group: "post-mint",
      phase: 2,
      observed: false,
    }
  );
  jest.mocked(getForgeLaunch).mockResolvedValue(current);
  renderUI(
    <DropForgeAutomationStatus
      claimId={123}
      onConfirmedWork={() => undefined}
    />
  );
  fireEvent.click(
    await screen.findByRole("button", { name: "Automatic launch progress" })
  );
  const openingSummary = screen.getByText("Phase 0 setup").closest("summary")!;
  const opening = openingSummary.closest("details")!;
  expect(opening).not.toHaveAttribute("open");
  expect(openingSummary).toHaveTextContent("Blocked · 1 of 3 complete");
  expect(within(opening).getByText("Initialized on-chain")).not.toBeVisible();
  expect(screen.getAllByText(/Next attempt/)).toHaveLength(1);
  const postMint = screen.getByText("Post-mint").closest("details")!;
  expect(postMint).not.toHaveAttribute("open");
  expect(within(postMint).getByText("Pay Artist")).toBeInTheDocument();
  const alert = screen.getByRole("alert");
  expect(alert).toHaveTextContent("Insufficient gas funds");
  expect(alert).toHaveTextContent("Signer is unavailable");
  expect(opening).not.toContainElement(alert);
  expect(screen.getByText("Phase 1").closest("summary")).toHaveTextContent(
    "Pending"
  );
  const pause = screen.getByRole("button", { name: "Pause automation" });
  expect(pause).toBeVisible();
  expect(opening).not.toContainElement(pause);
  fireEvent.click(openingSummary);
  expect(within(opening).getByText("Initialized on-chain")).toBeVisible();
  fireEvent.click(openingSummary);
  expect(opening).not.toHaveAttribute("open");
});

it("updates the collapsed Phase 0 row when a batched airdrop finishes", async () => {
  const current = launch(true);
  const initialization = current.actions[0]!;
  const hash = `0x${"a".repeat(64)}`;
  Object.assign(initialization, { hash });
  const airdrop = {
    ...initialization,
    kind: ActionKind.Airdrop,
    label: "Team airdrops",
    hash: null,
  };
  current.actions.push(
    { ...airdrop, id: "team-1", state: ActionState.Confirmed },
    { ...airdrop, id: "team-2", state: ActionState.Pending }
  );
  jest.mocked(getForgeLaunch).mockResolvedValue(current);
  const { client } = renderUI(
    <DropForgeAutomationStatus claimId={123} onConfirmedWork={jest.fn()} />
  );
  fireEvent.click(
    await screen.findByRole("button", { name: "Automatic launch progress" })
  );
  const summary = screen.getByText("Phase 0 setup").closest("summary")!;
  const opening = summary.closest("details")!;
  expect(summary).toHaveTextContent("1 of 2 complete");
  expect(
    within(opening).getByRole("link", { name: /^View Tx for transaction/ })
  ).not.toBeVisible();

  act(() => {
    client.setQueryData(forgeLaunchKey("0xcreator", 123), {
      ...current,
      actions: current.actions.map((action) => ({
        ...action,
        state: ActionState.Confirmed,
      })),
    });
  });
  await waitFor(() => expect(summary).toHaveTextContent("Completed"));
  expect(opening).not.toHaveAttribute("open");
  fireEvent.click(summary);
  expect(
    within(opening).getByRole("link", { name: /^View Tx for transaction/ })
  ).toHaveAttribute("href", `https://etherscan.io/tx/${hash}`);
});

it("shows the current phase first and only one future retry in the expanded panel", async () => {
  const current = launch(false);
  const now = Math.floor(Date.now() / 1000);
  const retryAt = now + 60;
  const [opening] = current.actions;
  Object.assign(opening!, {
    wallet_blocked: true,
    retry_at: retryAt,
    deadline: now + 600,
  });
  current.phases = [
    {
      name: "Phase 0",
      start: now + 600,
      end: now + 900,
      root: "0x0",
      price_wei: "0",
    },
    {
      name: "Phase 1",
      start: now + 1200,
      end: now + 1800,
      root: "0x0",
      price_wei: "0",
    },
  ];
  current.actions.push(
    {
      ...opening!,
      id: "artist",
      kind: ActionKind.Airdrop,
      label: "Artist airdrop",
    },
    {
      ...opening!,
      id: "phase-1",
      phase: 1,
      kind: ActionKind.Update,
      due: now + 1000,
      wallet_blocked: false,
      retry_at: null,
    }
  );
  jest.mocked(getForgeLaunch).mockResolvedValue(current);
  const { client } = renderUI(
    <DropForgeAutomationStatus claimId={123} onConfirmedWork={jest.fn()} />
  );
  fireEvent.click(
    await screen.findByRole("button", { name: "Automatic launch progress" })
  );
  expect(screen.getAllByText(/^Next attempt · /)).toHaveLength(1);
  fireEvent.click(screen.getByText("Phase 0 setup").closest("summary")!);
  expect(screen.getByText("Waiting for initialization")).toBeVisible();
  const later = screen.getByText("Phase 1").closest("details");
  expect(later).not.toHaveAttribute("open");
  act(() => {
    client.setQueryData(forgeLaunchKey("0xcreator", 123), {
      ...current,
      actions: current.actions.map((action) => ({
        ...action,
        retry_at: now - 60,
      })),
    });
  });
  await waitFor(() =>
    expect(screen.queryByText(/Next attempt/)).not.toBeInTheDocument()
  );
});

it("shows the block count and the Research finality status with its receipt link", () => {
  const current = launch(false);
  const hash = "0x" + "1".repeat(64);
  current.phases = [
    { name: "Phase 0", start: 10, end: 100, root: "0x0", price_wei: "0" },
  ];
  current.actions[0]!.manual_transaction = {
    hash,
    state: ManualState.Mined,
    confirmations: 8,
    required_confirmations: 12,
  };
  const { rerender } = render(
    <DropForgeInlineStatus
      status={getLaunchInlineStatuses(current, "phase0")?.setup}
    />
  );
  expect(screen.getByText("On-chain · 8 of 12 confirmations")).toBeVisible();
  current.actions[0]!.manual_transaction.confirmations = 0;
  current.actions[0]!.manual_transaction.required_confirmations = 0;
  rerender(
    <DropForgeInlineStatus
      status={getLaunchInlineStatuses(current, "phase0")?.setup}
    />
  );
  expect(screen.getByText("On-chain · verifying")).toBeVisible();
  current.actions.push({
    ...current.actions[0]!,
    id: "research-airdrop",
    kind: ActionKind.Airdrop,
    waiting_for_finalized_supply: true,
    manual_transaction: { hash, state: ManualState.Confirmed },
  });
  current.state = LaunchState.Paused;
  expect(hasActiveLaunchWork(current)).toBe(true);
  rerender(<DropForgeInlineStatus status={getLaunchResearchStatus(current)} />);
  expect(screen.getByText("Waiting for finalized supply")).toBeVisible();
  expect(screen.getByRole("link")).toHaveAttribute(
    "href",
    `https://etherscan.io/tx/${hash}`
  );
});

it.each([
  {
    name: "verified phase edit",
    state: ActionState.Confirmed,
    actionHasHash: true,
  },
  {
    name: "unsettled manual action",
    state: ActionState.Pending,
    actionHasHash: false,
  },
])(
  "keeps the correct receipt link for a %s",
  async ({ state, actionHasHash }) => {
    const current = launch(true);
    const oldHash = "0x" + "1".repeat(64);
    const manualHash = "0x" + "2".repeat(64);
    current.phases = [
      { name: "Phase 0", start: 10, end: 20, root: "root", price_wei: "0" },
      { name: "Phase 1", start: 30, end: 40, root: "root", price_wei: "0" },
    ];
    current.actions.push({
      ...current.actions[0]!,
      id: "update",
      kind: ActionKind.Update,
      phase: 1,
      state,
      hash: actionHasHash ? oldHash : null,
      manual_transaction: { hash: manualHash, state: ManualState.Confirmed },
    });
    jest.mocked(getForgeLaunch).mockResolvedValue(current);
    renderUI(
      <DropForgeAutomationStatus claimId={123} onConfirmedWork={jest.fn()} />
    );
    fireEvent.click(
      await screen.findByRole("button", { name: "Automatic launch progress" })
    );
    const phase = screen.getByText("Phase 1").closest("details")!;
    fireEvent.click(phase.querySelector("summary")!);
    if (state === ActionState.Confirmed)
      expect(within(phase).getByText("Completed manually")).toBeVisible();
    const receipt = within(phase).getByRole("link", {
      name: /^View Tx for transaction/,
    });
    expect(receipt).toHaveAttribute(
      "href",
      `https://etherscan.io/tx/${manualHash}`
    );
    expect(receipt.parentElement).toHaveTextContent("Phase configuration");
  }
);

it("shows the Research receipt in the launch page's Research tab", () => {
  const current = launch(true);
  const hash = "0x" + "e".repeat(64);
  current.actions.push({
    ...current.actions[0]!,
    id: "research-airdrop",
    kind: ActionKind.Airdrop,
    state: ActionState.Pending,
    waiting_for_finalized_supply: true,
    manual_transaction: { hash, state: ManualState.Confirmed },
  });
  const props: Partial<ComponentProps<typeof DropForgeLaunchClaimContent>> = {
    claim: {
      drop_id: "claim-drop",
      contract: "0xcreator",
      claim_id: 123,
      metadata_location: "published",
      name: "Test claim",
      description: "",
      attributes: [],
    },
    claimId: 123,
    activeMediaTab: "image",
    hasPublishedMetadata: true,
    isInitialized: true,
    manifoldClaim: null,
    automationLaunch: current,
    selectedPhase: "research",
    mintingClaimActionsByName: {},
    claimWritePending: false,
    mintingClaimActionPending: null,
    totalMinted: 200,
    researchTargetEditionSize: 310,
    researchAirdropCount: 110,
  };
  const { client, rerender } = renderUI(
    <DropForgeLaunchClaimContent
      {...(props as ComponentProps<typeof DropForgeLaunchClaimContent>)}
    />
  );
  expect(screen.getByText("Waiting for finalized supply")).toBeVisible();
  expect(
    screen.getByRole("link", { name: /View Tx .* on Etherscan/ })
  ).toHaveAttribute("href", `https://etherscan.io/tx/${hash}`);
  expect(
    screen.getByRole("button", { name: "Airdrop to Research x110" })
  ).toBeEnabled();
  rerender(
    <QueryClientProvider client={client}>
      <DropForgeLaunchClaimContent
        {...(props as ComponentProps<typeof DropForgeLaunchClaimContent>)}
        claimWritePending
      />
    </QueryClientProvider>
  );
  expect(screen.getByRole("button", { name: "Processing…" })).toBeDisabled();
});
