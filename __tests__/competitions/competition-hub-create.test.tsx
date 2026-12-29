import { render, screen } from "@testing-library/react";
import { formatDate } from "@/i18n/format";
import CompetitionHub from "@/components/competitions/CompetitionHub";

let mockCanCreate = true;
let mockIsPhone = false;
let mockDecisions: unknown[] = [];

afterEach(() => {
  mockDecisions = [];
});

jest.mock("@/helpers/competition.helpers", () => ({
  ...jest.requireActual("@/helpers/competition.helpers"),
}));
jest.mock("@/hooks/competitions/useCompetitionQueries", () => ({
  useCompetitionHub: () => ({
    data: {
      id: "wave",
      name: "Wave",
      permissions: { administer: false, create_competition: mockCanCreate },
    },
  }),
  useCompetitionList: () => ({ data: { pages: [{ data: mockDecisions }] } }),
}));
jest.mock("@/hooks/useDeviceInfo", () => ({
  __esModule: true,
  default: () => ({ isApp: false }),
}));
jest.mock("@/hooks/useIsMobileLayoutViewport", () => ({
  __esModule: true,
  default: () => mockIsPhone,
}));

it.each([
  [true, true, true],
  [true, false, false],
  [false, true, true],
  [false, false, false],
])(
  "preserves competition creation permission independently of retired rollout settings (%s, %s)",
  (_enabled, canCreate, visible) => {
    mockCanCreate = canCreate;
    render(<CompetitionHub waveId="wave" embedded />);
    const action = screen.queryByRole("link", {
      name: "Decision",
    });
    if (visible) {
      expect(action).toHaveAttribute("href", "/waves/wave/decisions/new");
      expect(screen.queryByRole("tab", { name: "Drafts" })).toBeNull();
    } else {
      expect(action).toBeNull();
    }
  }
);

it.each([true, false])(
  "offers New decision in an empty phone collection only with creation permission (%s)",
  (canCreate) => {
    mockCanCreate = canCreate;
    mockIsPhone = true;
    render(<CompetitionHub waveId="wave" embedded />);
    const action = screen.queryByRole("link", {
      name: "New decision",
    });
    if (canCreate)
      expect(action).toHaveAttribute("href", "/waves/wave/decisions/new");
    else expect(action).not.toBeInTheDocument();
    mockIsPhone = false;
  }
);

it("shows the next result only for Rank rows with a date", () => {
  const date = Date.UTC(2035, 6, 12, 14);
  const row = {
    wave_id: "wave",
    type: "RANK",
    computed_phase: "UPCOMING",
    participation: { starts_at: null },
    voting: { ends_at: null },
    decisions: { next_decision_time: date },
  };
  mockDecisions = [
    { ...row, id: "rank", title: "Scheduled" },
    { ...row, id: "approve", title: "Approval", type: "APPROVE" },
    {
      ...row,
      id: "open",
      title: "Perpetual",
      decisions: { next_decision_time: null },
    },
  ];
  render(<CompetitionHub waveId="wave" embedded />);
  expect(screen.getByText("Next result").closest("a")).toHaveAttribute(
    "href",
    "/waves/wave/decisions/rank"
  );
  expect(
    screen.getByText(
      formatDate("en-US", date, {
        dateStyle: "medium",
        timeStyle: "short",
      })
    )
  ).toBeVisible();
  expect(screen.getByRole("link", { name: /Perpetual/ })).not.toHaveTextContent(
    "·"
  );
});
