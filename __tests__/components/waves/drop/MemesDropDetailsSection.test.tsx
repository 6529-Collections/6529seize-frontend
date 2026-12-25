import { act, render, screen } from "@testing-library/react";
import { MemesDropDetailsSection } from "@/components/waves/drop/MemesDropDetailsSection";
import { ApiDropType } from "@/generated/models/ApiDropType";
import { useDropInteractionRules } from "@/hooks/drops/useDropInteractionRules";
import {
  useWaveMovedToChain,
  useWavesWritesPaused,
} from "@/hooks/useWavesMovePhase";

jest.mock("@/hooks/drops/useDropInteractionRules");
jest.mock("@/hooks/useWavesMovePhase", () => ({
  useWavesWritesPaused: jest.fn(),
  useWaveMovedToChain: jest.fn(),
}));
jest.mock("@/components/auth/Auth", () => ({ useAuth: () => ({}) }));
jest.mock("@/helpers/waves/drop-reply-eligibility", () => ({
  canReplyFromSession: () => true,
}));
jest.mock("@/components/waves/memes/LazyMemesArtSubmissionModal", () => ({
  __esModule: true,
  default: () => null,
}));
// Entry editing on, as it will be once its API route is live; one test
// turns it off.
let mockEntryEditEnabled = true;
jest.mock("@/components/waves/memes/submission/edit/entryEditFeature", () => ({
  isEntryEditEnabled: () => mockEntryEditEnabled,
}));
jest.mock("@/components/waves/memes/submission/MemesArtResubmitAction", () => ({
  MemesArtResubmitAction: ({ emphasis }: { readonly emphasis: string }) => (
    <div data-testid="resubmit" data-emphasis={emphasis} />
  ),
}));
// The section's other parts.
jest.mock("@/components/waves/drop/SingleWaveDropTraits", () => ({
  SingleWaveDropTraits: () => null,
}));
jest.mock("@/components/waves/drop/SingleWaveDropInfoDetails", () => ({
  SingleWaveDropInfoDetails: () => null,
}));
jest.mock("@/components/waves/drop/WaveDropAdditionalInfo", () => ({
  WaveDropAdditionalInfo: () => null,
}));
jest.mock("@/components/waves/drop/MemesDropSourceAddress", () => ({
  MemesDropSourceAddress: () => null,
}));
jest.mock("@/components/utils/button/WaveDropDeleteButton", () => ({
  __esModule: true,
  default: () => null,
}));
// The 6529 Network's Edit for a moved wave's entry, which reads the chain.
jest.mock("@/components/chain-waves/ChainEntryEditSlot", () => ({
  ChainEntryEditSlot: () => null,
}));

const submittedAt = Date.UTC(2026, 11, 1, 12, 0, 0);
const drop = {
  id: "drop-1",
  drop_type: ApiDropType.Participatory,
  created_at: submittedAt,
  wave: { id: "wave-1" },
} as any;
const wave = { id: "wave-1" } as any;

const renderSection = () =>
  render(
    <MemesDropDetailsSection
      drop={drop}
      voteSummary={{} as any}
      wave={wave}
      fileInfo={null}
      previewImageData={null}
      promoVideoData={null}
      fileName="artwork"
      canDelete={false}
    />
  );

describe("MemesDropDetailsSection", () => {
  beforeEach(() => {
    mockEntryEditEnabled = true;
    jest.useFakeTimers();
    jest.setSystemTime(submittedAt + 3 * 60_000);
    jest.mocked(useDropInteractionRules).mockReturnValue({
      isAuthor: true,
      isWinner: false,
    } as any);
    jest.mocked(useWavesWritesPaused).mockReturnValue(false);
    jest.mocked(useWaveMovedToChain).mockReturnValue(false);
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.clearAllMocks();
  });

  it("puts Edit first and Resubmit second in the artist's edit window", async () => {
    renderSection();
    expect(
      await screen.findByRole("button", { name: /Edit submission/ })
    ).toBeInTheDocument();
    expect(screen.getByTestId("resubmit")).toHaveAttribute(
      "data-emphasis",
      "secondary"
    );
  });

  it("keeps Resubmit the main action, with no Edit, while entry editing is off", async () => {
    // The Edit UI has loaded, as on a page that showed it before.
    const { unmount } = renderSection();
    await screen.findByRole("button", { name: /Edit submission/ });
    unmount();

    mockEntryEditEnabled = false;
    renderSection();
    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.getByTestId("resubmit")).toHaveAttribute(
      "data-emphasis",
      "primary"
    );
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(screen.queryByText(/left/)).not.toBeInTheDocument();
  });
});
