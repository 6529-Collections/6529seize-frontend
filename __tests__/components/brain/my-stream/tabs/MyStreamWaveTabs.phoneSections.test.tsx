import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import type { PhoneWaveTab } from "@/components/brain/my-stream/tabs/PhoneWaveTabs";

jest.mock("next/navigation", () => ({
  usePathname: () => "/waves/w1",
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ replace: jest.fn() }),
}));
jest.mock("@/components/brain/ContentTabContext", () => ({
  useContentTab: () => ({ setActiveContentTab: jest.fn() }),
}));
jest.mock("@/contexts/wave/WaveChatScrollContext", () => ({
  useWaveChatScrollOptional: () => null,
}));
jest.mock("@/components/waves/drops/search/LazyWaveDropsSearchModal", () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock("@/components/header/header-search/LazyHeaderSearchModal", () => ({
  __esModule: true,
  default: () => null,
}));
// The sheet uses the layout's viewport lock: only the tabs' ref is faked.
jest.mock("@/components/brain/my-stream/layout/LayoutContext", () => ({
  ...jest.requireActual("@/components/brain/my-stream/layout/LayoutContext"),
  useLayout: () => ({ registerRef: jest.fn() }),
}));
jest.mock("@/hooks/useWave", () => ({
  useWave: jest.fn(),
}));

// A signed-out Main Stage on a phone: more than five sections, so FAQ is in
// the "Wave sections" sheet behind More.
const mockSections: PhoneWaveTab[] = [
  "Chat",
  "Leaderboard",
  "Winners",
  "Votes",
  "FAQ",
  "Settings",
  "Polls",
].map((label) => ({ key: label.toLowerCase(), label, onSelect: jest.fn() }));
const mockPrimaryKeys = ["chat", "leaderboard", "winners", "votes", "polls"];

// Both rows show the phone tabs, as each does through its own desktop tabs:
// two different components, so swapping one for the other remounts the row.
jest.mock("@/components/brain/my-stream/tabs/MyStreamWaveTabsDefault", () => ({
  __esModule: true,
  default: function MockDefaultRow() {
    const PhoneWaveTabs = jest.requireActual(
      "@/components/brain/my-stream/tabs/PhoneWaveTabs"
    ).default;
    return (
      <div data-testid="default-row">
        <PhoneWaveTabs
          tabs={mockSections}
          primaryKeys={mockPrimaryKeys}
          activeKey="chat"
        />
      </div>
    );
  },
}));
jest.mock("@/components/brain/my-stream/tabs/MyStreamWaveTabsMeme", () => ({
  __esModule: true,
  default: function MockCompetitionRow() {
    const PhoneWaveTabs = jest.requireActual(
      "@/components/brain/my-stream/tabs/PhoneWaveTabs"
    ).default;
    return (
      <div data-testid="competition-row">
        <PhoneWaveTabs
          tabs={mockSections}
          primaryKeys={mockPrimaryKeys}
          activeKey="chat"
        />
      </div>
    );
  },
}));

import { MyStreamWaveTabs } from "@/components/brain/my-stream/tabs/MyStreamWaveTabs";
import type { ApiWave } from "@/generated/models/ApiWave";
import { useWave } from "@/hooks/useWave";

const MAIN_STAGE = { id: "w1", name: "Main Stage" } as ApiWave;

function Row({
  wave = MAIN_STAGE,
  competitionSubmissionReady = false,
}: {
  readonly wave?: ApiWave;
  readonly competitionSubmissionReady?: boolean;
}) {
  return (
    <MyStreamWaveTabs
      wave={wave}
      competitionSubmissionReady={competitionSubmissionReady}
      viewMode="chat"
      onToggleViewMode={jest.fn()}
      showGalleryToggle={false}
    />
  );
}

async function openSections() {
  fireEvent.click(screen.getByRole("button", { name: "More" }));
  return screen.findByRole("dialog", { name: "Wave sections" });
}

describe("MyStreamWaveTabs on a phone", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (useWave as jest.Mock).mockReturnValue({ isMemesWave: false });
  });

  it("keeps the open sections sheet, with FAQ, when the competition row replaces the default one", async () => {
    const { rerender } = render(<Row />);
    expect(screen.getByTestId("default-row")).toBeInTheDocument();
    const sheet = await openSections();
    expect(within(sheet).getByRole("button", { name: "FAQ" })).toBeVisible();

    // The competition loads while the sheet is open: the wave reads as the
    // Main Stage, ready for submissions, and the row is swapped.
    (useWave as jest.Mock).mockReturnValue({ isMemesWave: true });
    rerender(<Row competitionSubmissionReady />);
    expect(screen.getByTestId("competition-row")).toBeInTheDocument();
    expect(screen.queryByTestId("default-row")).not.toBeInTheDocument();

    const after = await screen.findByRole("dialog", { name: "Wave sections" });
    fireEvent.click(within(after).getByRole("button", { name: "FAQ" }));
    expect(mockSections[4]!.onSelect).toHaveBeenCalledTimes(1);
  });

  it("keeps a closed sheet closed across the swap", async () => {
    const { rerender } = render(<Row />);
    const sheet = await openSections();
    fireEvent.keyDown(sheet, { key: "Escape" });
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Wave sections" })
      ).not.toBeInTheDocument()
    );

    (useWave as jest.Mock).mockReturnValue({ isMemesWave: true });
    rerender(<Row competitionSubmissionReady />);
    expect(screen.getByTestId("competition-row")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "More" })).toHaveAttribute(
      "aria-expanded",
      "false"
    );
    expect(
      screen.queryByRole("dialog", { name: "Wave sections" })
    ).not.toBeInTheDocument();
  });

  it("starts another wave with its sheet closed", async () => {
    const { rerender } = render(<Row />);
    await openSections();
    rerender(<Row wave={{ id: "w2", name: "Another wave" } as ApiWave} />);
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Wave sections" })
      ).not.toBeInTheDocument()
    );
    expect(screen.getByRole("button", { name: "More" })).toHaveAttribute(
      "aria-expanded",
      "false"
    );
  });
});
