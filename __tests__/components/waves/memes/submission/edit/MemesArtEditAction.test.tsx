import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
} from "@testing-library/react";
import { MemesArtEditActionSlot as MemesArtEditAction } from "@/components/waves/memes/submission/edit/MemesArtEditActionSlot";
import { useEntryEditWindowState } from "@/components/waves/memes/submission/edit/useEntryEditWindow";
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

const mockModal = jest.fn((props: any) =>
  props.isOpen ? (
    <div data-testid="edit-modal">
      <button type="button" onClick={props.onClose}>
        close
      </button>
    </div>
  ) : null
);
let mockModalMounts = 0;
jest.mock("@/components/waves/memes/LazyMemesArtSubmissionModal", () => {
  const { useEffect } = jest.requireActual("react");
  function MockModal(props: any) {
    useEffect(() => {
      mockModalMounts += 1;
    }, []);
    return mockModal(props);
  }
  return { __esModule: true, default: MockModal };
});

const submittedAt = Date.UTC(2026, 11, 1, 12, 0, 0);
const drop = {
  id: "drop-1",
  drop_type: ApiDropType.Participatory,
  created_at: submittedAt,
  wave: { id: "wave-1" },
} as any;
const wave = { id: "wave-1" } as any;

describe("MemesArtEditAction", () => {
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

  it("shows the time left on the artist's own entry and opens the edit form", async () => {
    render(<MemesArtEditAction drop={drop} wave={wave} variant="button" />);
    const button = await screen.findByRole("button", {
      name: "Edit submission (12 minutes left)",
    });
    // The time left belongs to the Edit label itself.
    expect(button).toHaveTextContent("Edit · 12 minutes left");
    fireEvent.click(button);
    expect(screen.getByTestId("edit-modal")).toBeInTheDocument();
    expect(mockModal).toHaveBeenLastCalledWith(
      expect.objectContaining({ sourceDrop: drop, editing: true })
    );
  });

  it("delegates opening to a touch menu that closes first", async () => {
    const onOpenModal = jest.fn();
    render(
      <MemesArtEditAction
        drop={drop}
        wave={wave}
        variant="menu"
        onOpenModal={onOpenModal}
      />
    );
    fireEvent.click(
      await screen.findByRole("button", { name: /Edit submission/ })
    );
    expect(onOpenModal).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId("edit-modal")).not.toBeInTheDocument();
  });

  it("counts down and disappears at 15:00", async () => {
    render(<MemesArtEditAction drop={drop} wave={wave} />);
    expect(
      await screen.findByRole("button", {
        name: "Edit submission (12 minutes left)",
      })
    ).toBeInTheDocument();
    act(() => {
      jest.advanceTimersByTime(11 * 60_000 + 1);
    });
    expect(
      screen.getByRole("button", { name: "Edit submission (1 minute left)" })
    ).toBeInTheDocument();
    act(() => {
      jest.advanceTimersByTime(60_000);
    });
    expect(
      screen.queryByRole("button", { name: /Edit submission/ })
    ).not.toBeInTheDocument();
  });

  it.each([
    ["someone else's entry", () => ({ isAuthor: false, isWinner: false })],
    ["a winning entry", () => ({ isAuthor: true, isWinner: true })],
  ])("is not offered on %s", async (_label, rules) => {
    jest.mocked(useDropInteractionRules).mockReturnValue(rules() as any);
    render(<MemesArtEditAction drop={drop} wave={wave} />);
    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("keeps an open edit form mounted, in place, when the window closes", async () => {
    mockModalMounts = 0;
    render(<MemesArtEditAction drop={drop} wave={wave} variant="icon" />);
    fireEvent.click(
      await screen.findByRole("button", { name: /Edit submission/ })
    );
    act(() => {
      jest.advanceTimersByTime(13 * 60_000);
    });
    expect(screen.getByTestId("edit-modal")).toBeInTheDocument();
    // Not remounted: what the artist typed stays in the form.
    expect(mockModalMounts).toBe(1);
    expect(
      screen.queryByRole("button", { name: /Edit submission/ })
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "close" }));
    expect(screen.queryByTestId("edit-modal")).not.toBeInTheDocument();
  });

  it("offers a compact Edit with the short time left on a grid card", async () => {
    render(<MemesArtEditAction drop={drop} wave={wave} variant="compact" />);
    // Its name holds the visible text.
    const button = await screen.findByRole("button", {
      name: "Edit submission (12 min left)",
    });
    expect(button).toHaveTextContent("Edit·12 min left");
    // A full footer row; the time text hides on a narrow card, not the name.
    expect(button.parentElement).toHaveClass("tw-@container", "tw-basis-full");
    expect(button).toHaveClass("tw-w-full");
  });

  it("says editing closed in the details view once the window has passed", async () => {
    jest.setSystemTime(submittedAt + 16 * 60_000);
    const note =
      "Editing closed 15 minutes after you submitted. To change this work, resubmit it.";
    const { unmount } = render(
      <MemesArtEditAction drop={drop} wave={wave} variant="button" />
    );
    expect(await screen.findByText(note)).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    unmount();
    // Not on a card, and not for someone else's entry.
    render(<MemesArtEditAction drop={drop} wave={wave} variant="icon" />);
    jest.mocked(useDropInteractionRules).mockReturnValue({
      isAuthor: false,
      isWinner: false,
    } as any);
    render(<MemesArtEditAction drop={drop} wave={wave} variant="button" />);
    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.queryByText(note)).not.toBeInTheDocument();
  });

  it("is not offered after the window or in a wave that moved to the 6529 Network", () => {
    jest.setSystemTime(submittedAt + 15 * 60_000);
    const { unmount } = render(<MemesArtEditAction drop={drop} wave={wave} />);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    unmount();
    jest.setSystemTime(submittedAt + 60_000);
    jest.mocked(useWaveMovedToChain).mockReturnValue(true);
    render(<MemesArtEditAction drop={drop} wave={wave} />);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("offers no Edit, time left or closed note while entry editing is off", async () => {
    // The Edit UI has loaded, as on a page that showed it before.
    const { unmount } = render(<MemesArtEditAction drop={drop} wave={wave} />);
    await screen.findByRole("button", { name: /Edit submission/ });
    unmount();

    mockEntryEditEnabled = false;
    // The leaderboard card, the touch menu, the details view, the grid card.
    for (const variant of ["icon", "menu", "button", "compact"] as const) {
      const view = render(
        <MemesArtEditAction drop={drop} wave={wave} variant={variant} />
      );
      await act(async () => {
        await Promise.resolve();
      });
      expect(screen.queryByRole("button")).not.toBeInTheDocument();
      expect(screen.queryByText(/left/)).not.toBeInTheDocument();
      view.unmount();
    }
    // After the window, the details view doesn't say editing closed.
    jest.setSystemTime(submittedAt + 16 * 60_000);
    render(<MemesArtEditAction drop={drop} wave={wave} variant="button" />);
    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.queryByText(/Editing closed/)).not.toBeInTheDocument();
  });

  it("gives no edit window while entry editing is off", () => {
    // The details view reads it to put Resubmit first.
    const { result, unmount } = renderHook(() => useEntryEditWindowState(drop));
    expect(result.current).toEqual({ editable: true, minutesLeft: 12 });
    unmount();

    mockEntryEditEnabled = false;
    expect(
      renderHook(() => useEntryEditWindowState(drop)).result.current
    ).toEqual({ editable: false, minutesLeft: 0 });
  });
});
