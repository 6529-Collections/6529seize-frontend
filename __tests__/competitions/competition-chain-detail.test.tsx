import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import CompetitionDetail from "@/components/competitions/CompetitionDetail";
import { useCompetitionPauseState } from "@/hooks/competitions/useCompetitionQueries";
import { useChainWavesActive } from "@/hooks/useWavesMovePhase";
import { chainIdOf, LegacyObjectKind } from "@/lib/chain-waves/ids";

const COMPETITION_ID = "5c0a2c4e-9a1b-4c3d-8e5f-0a1b2c3d4e5f";
const API_CHAIN_ID = `0x${"5e".repeat(32)}`;
const SITE_PAUSED =
  "Results are paused. Entries and voting continue within their configured periods.";
// What 6529.io's pause query last had before it was turned off.
let mockSiteCache: "none" | "paused" | "error" = "none";

const mockCompetition: {
  id: string;
  wave_id: string;
  title: string;
  description: string;
  type: string;
  lifecycle: string;
  computed_phase: string;
  capabilities: string[];
  config_version: number;
  permissions: {
    submit: boolean;
    administer: boolean;
    edit_rules_after_activity: boolean;
  };
  voting: { ends_at: null };
  presentation: never[];
  chain_id?: string;
} = {
  id: COMPETITION_ID,
  wave_id: "wave",
  title: "Pick of the week",
  description: "A decision",
  type: "RANK",
  lifecycle: "PUBLISHED",
  computed_phase: "VOTING_OPEN",
  capabilities: [],
  config_version: 1,
  permissions: {
    submit: true,
    administer: true,
    edit_rules_after_activity: false,
  },
  voting: { ends_at: null },
  presentation: [],
};

jest.mock("@/hooks/useWavesMovePhase", () => ({
  ...jest.requireActual("@/hooks/useWavesMovePhase"),
  useChainWavesActive: jest.fn(() => true),
}));
jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn() }),
  usePathname: () => "/waves/wave/decisions/native",
  useSearchParams: () => new URLSearchParams(""),
}));
jest.mock("@/hooks/useWaveData", () => ({
  useWaveData: () => ({ data: { id: "wave" } }),
}));
jest.mock("@/hooks/competitions/useCompetitionQueries", () => ({
  useCompetitionHub: () => ({
    data: { id: "wave", legacy_primary_competition_id: null },
  }),
  useCompetitionDetail: () => ({ data: mockCompetition }),
  // As the real query: off, it keeps what it last had.
  useCompetitionPauseState: jest.fn((_identity: unknown, enabled = true) => {
    if (enabled || mockSiteCache === "paused") {
      return { isSuccess: true, isError: false, data: true };
    }
    if (mockSiteCache === "error") {
      return {
        isSuccess: false,
        isError: true,
        data: undefined,
        refetch: jest.fn(),
      };
    }
    return { isSuccess: false, isError: false, data: undefined };
  }),
}));
jest.mock("@/components/brain/my-stream/MyStreamWave", () => () => null);
jest.mock(
  "@/components/competitions/CompetitionAdmin",
  () =>
    ({
      archiveOnly,
      renderActions,
    }: {
      readonly archiveOnly?: boolean;
      readonly renderActions?: (actions: ReactNode) => ReactNode;
    }) => {
      const actions = (
        <button>{archiveOnly ? "Archive" : "Manage decision"}</button>
      );
      return renderActions ? renderActions(actions) : actions;
    }
);
jest.mock("@/components/competitions/ChainDecisionAdmin", () => ({
  __esModule: true,
  default: () => null,
  ChainPausedNotice: () => <p>Paused, as the 6529 Network holds it</p>,
}));
jest.mock("@/components/competitions/ChainDecisionPublish", () => ({
  ChainDecisionDraftPanel: ({
    decisionId,
    actions,
  }: {
    readonly decisionId: string;
    readonly actions?: ReactNode;
  }) => (
    <section aria-label="Draft on the 6529 Network">
      <p>{decisionId}</p>
      {actions}
    </section>
  ),
}));
jest.mock("@/components/competitions/CompetitionResources", () => () => (
  <div>Entries</div>
));
jest.mock("@/components/competitions/CompetitionDraftEditor", () => () => (
  <div>Draft editor on 6529.io</div>
));
jest.mock("@/components/competitions/CompetitionEntryForm", () => () => null);

beforeEach(() => {
  jest.clearAllMocks();
  mockSiteCache = "none";
  jest.mocked(useChainWavesActive).mockReturnValue(true);
  mockCompetition.lifecycle = "PUBLISHED";
  mockCompetition.permissions.administer = true;
  delete mockCompetition.chain_id;
});

describe("a draft in a wave that moved", () => {
  it("opens an imported draft on the 6529 Network by the id the import derived, with Archive", () => {
    mockCompetition.lifecycle = "DRAFT";
    render(<CompetitionDetail waveId="wave" competitionId={COMPETITION_ID} />);
    const panel = screen.getByRole("region", {
      name: "Draft on the 6529 Network",
    });
    expect(panel).toHaveTextContent(
      String(chainIdOf(COMPETITION_ID, LegacyObjectKind.DECISION))
    );
    expect(screen.getByRole("button", { name: "Archive" })).toBeVisible();
    expect(screen.queryByText("Draft editor on 6529.io")).toBeNull();
  });

  it("opens a draft made on the 6529 Network by the id 6529.io's API gives", () => {
    mockCompetition.lifecycle = "DRAFT";
    mockCompetition.chain_id = API_CHAIN_ID;
    render(<CompetitionDetail waveId="wave" competitionId={COMPETITION_ID} />);
    expect(
      screen.getByRole("region", { name: "Draft on the 6529 Network" })
    ).toHaveTextContent(API_CHAIN_ID);
  });

  it("isn't opened there for a viewer who can't administer it", () => {
    mockCompetition.lifecycle = "DRAFT";
    mockCompetition.permissions.administer = false;
    render(<CompetitionDetail waveId="wave" competitionId={COMPETITION_ID} />);
    expect(
      screen.queryByRole("region", { name: "Draft on the 6529 Network" })
    ).toBeNull();
  });
});

describe("whether results are paused", () => {
  it("reads it from the 6529 Network in a wave that moved, with 6529.io's query off", () => {
    render(<CompetitionDetail waveId="wave" competitionId={COMPETITION_ID} />);
    expect(useCompetitionPauseState).toHaveBeenCalledWith(
      { waveId: "wave", competitionId: COMPETITION_ID },
      false
    );
    expect(
      screen.getByText("Paused, as the 6529 Network holds it")
    ).toBeVisible();
    expect(screen.queryByText(SITE_PAUSED)).toBeNull();
  });

  it("shows no answer 6529.io's query kept from before the move, paused or failed", () => {
    mockSiteCache = "paused";
    const { unmount } = render(
      <CompetitionDetail waveId="wave" competitionId={COMPETITION_ID} />
    );
    expect(screen.queryByText(SITE_PAUSED)).toBeNull();
    expect(
      screen.getByText("Paused, as the 6529 Network holds it")
    ).toBeVisible();
    unmount();

    mockSiteCache = "error";
    render(<CompetitionDetail waveId="wave" competitionId={COMPETITION_ID} />);
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
  });

  it("reads it from 6529.io in a wave that stays", () => {
    jest.mocked(useChainWavesActive).mockReturnValue(false);
    render(<CompetitionDetail waveId="wave" competitionId={COMPETITION_ID} />);
    expect(useCompetitionPauseState).toHaveBeenCalledWith(
      { waveId: "wave", competitionId: COMPETITION_ID },
      true
    );
    expect(screen.getByText(SITE_PAUSED)).toBeVisible();
    expect(
      screen.queryByText("Paused, as the 6529 Network holds it")
    ).toBeNull();
  });
});
