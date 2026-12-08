import { act, fireEvent, render, screen } from "@testing-library/react";
import { EntryEditFormOwner } from "@/components/waves/memes/submission/edit/EntryEditFormOwner";
import { MemesArtEditActionSlot } from "@/components/waves/memes/submission/edit/MemesArtEditActionSlot";
import { useEntryEditFormOwner } from "@/components/waves/memes/submission/edit/entryEditFormOwnerContext";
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
jest.mock("react-tooltip", () => ({
  Tooltip: ({ children }: any) => children,
}));
// Entry editing on, as it will be once its API route is live; one test
// turns it off.
let mockEntryEditEnabled = true;
jest.mock("@/components/waves/memes/submission/edit/entryEditFeature", () => ({
  isEntryEditEnabled: () => mockEntryEditEnabled,
}));

let mockModalMounts = 0;
jest.mock("@/components/waves/memes/LazyMemesArtSubmissionModal", () => {
  const { useEffect } = jest.requireActual("react");
  function MockModal(props: any) {
    useEffect(() => {
      mockModalMounts += 1;
    }, []);
    return (
      <div data-testid="edit-modal" data-drop={props.sourceDrop.id}>
        <button type="button" onClick={props.onClose}>
          close
        </button>
      </div>
    );
  }
  return { __esModule: true, default: MockModal };
});

const submittedAt = Date.UTC(2026, 11, 1, 12, 0, 0);
const entry = (id: string) =>
  ({
    id,
    drop_type: ApiDropType.Participatory,
    created_at: submittedAt,
    wave: { id: "wave-1" },
  }) as any;
const wave = { id: "wave-1" } as any;

// Rows keyed by position, as the virtualized leaderboard keys them.
function Leaderboard({ order }: { readonly order: readonly string[] }) {
  return (
    <EntryEditFormOwner>
      {order.map((id, index) => (
        <div key={index} data-testid={`row-${index}`}>
          <MemesArtEditActionSlot drop={entry(id)} wave={wave} variant="icon" />
        </div>
      ))}
    </EntryEditFormOwner>
  );
}

describe("EntryEditFormOwner", () => {
  beforeEach(() => {
    mockEntryEditEnabled = true;
    jest.useFakeTimers();
    jest.setSystemTime(submittedAt + 3 * 60_000);
    mockModalMounts = 0;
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

  it("keeps the edit form when a save moves the edited card to another row", async () => {
    const { rerender } = render(<Leaderboard order={["drop-a", "drop-b"]} />);
    const [first] = await screen.findAllByRole("button", {
      name: "Edit submission (12 minutes left)",
    });
    first!.focus();
    fireEvent.click(first!);
    expect(screen.getByTestId("edit-modal")).toHaveAttribute(
      "data-drop",
      "drop-a"
    );
    // The save reset the votes and the refreshed ranks swap the rows: each
    // row's card remounts with the other entry.
    rerender(<Leaderboard order={["drop-b", "drop-a"]} />);
    expect(screen.getByTestId("edit-modal")).toHaveAttribute(
      "data-drop",
      "drop-a"
    );
    expect(mockModalMounts).toBe(1);
    fireEvent.click(screen.getByRole("button", { name: "close" }));
    expect(screen.queryByTestId("edit-modal")).not.toBeInTheDocument();
    // Focus returns to the edited entry's Edit, now in the other row.
    act(() => {
      jest.advanceTimersByTime(50);
    });
    expect(document.activeElement).toHaveAttribute(
      "data-entry-edit-trigger",
      "drop-a"
    );
    expect(screen.getByTestId("row-1")).toContainElement(
      document.activeElement as HTMLElement
    );
  });

  it("offers no owner and opens no form while entry editing is off", async () => {
    // The Edit UI has loaded, as on a page that showed it before.
    const { unmount } = render(<Leaderboard order={["drop-a"]} />);
    await screen.findByRole("button", { name: /Edit submission/ });
    unmount();

    mockEntryEditEnabled = false;
    // A card asking for the owner, as the touch menu's Edit does.
    let owner: unknown = "not read";
    function Card() {
      owner = useEntryEditFormOwner();
      return null;
    }
    render(
      <EntryEditFormOwner>
        <Card />
      </EntryEditFormOwner>
    );
    expect(owner).toBeNull();

    render(<Leaderboard order={["drop-a", "drop-b"]} />);
    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(screen.queryByTestId("edit-modal")).not.toBeInTheDocument();
  });
});
