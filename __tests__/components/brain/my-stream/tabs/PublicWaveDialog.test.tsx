import { act, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import PublicWaveDialog from "@/components/brain/my-stream/tabs/PublicWaveDialog";
import type { PeerInstallation } from "@/lib/wave-peer/public-installation";
import type { PanelState } from "@/lib/wave-peer/public-panel";

const mockSend = jest.fn();
const mockLeave = jest.fn();
const mockJoin = jest.fn();
const mockClose = jest.fn();
const mockStop = jest.fn();
const mockRetry = jest.fn();
let mockNotify: () => void;
let mockState: PanelState;

jest.mock("@/components/e2ee/ui/E2eeDialog", () => ({
  E2eeDialog: ({ children }: { children: ReactNode }) => (
    <div role="dialog">{children}</div>
  ),
}));
jest.mock("@/lib/wave-peer/public-account", () => ({
  openPeerAccount: () => ({}),
}));
jest.mock("@/lib/wave-peer/public-packet", () => ({
  isValidPublicText: (text: string) =>
    text.trim().length > 0 && new TextEncoder().encode(text).length <= 2048,
}));
jest.mock("@/lib/wave-peer/public-panel", () => ({
  get initialPanel() {
    return mockState;
  },
  PublicPanel: jest.fn().mockImplementation(() => ({
    subscribe: (notify: () => void) => {
      mockNotify = notify;
      return mockStop;
    },
    snapshot: () => mockState,
    start: jest.fn(),
    send: mockSend,
    leave: mockLeave,
    join: mockJoin,
    retry: mockRetry,
    close: mockClose,
    suspend: jest.fn(),
  })),
}));

function renderDialog() {
  return render(
    <PublicWaveDialog
      installation={{ route: {} } as PeerInstallation}
      viewer={{ address: "owner", profileId: "direct" }}
      sign={jest.fn()}
      canPost
      onClose={jest.fn()}
    />
  );
}

function transition(update: Partial<PanelState>) {
  act(() => {
    mockState = { ...mockState, ...update };
    mockNotify();
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  mockSend.mockResolvedValue("accepted");
  mockState = {
    phase: "connected",
    generation: 3,
    canLeave: true,
    notice: null,
    peers: 2,
    posts: [],
  };
});

it("offers Leave and pauses sending during renewal, then waits for a new click", async () => {
  const { unmount } = renderDialog();
  const log = screen.getByRole("log");
  const draft = screen.getByRole("textbox", { name: "Message" });
  const send = screen.getByRole("button", { name: "Send" });
  fireEvent.change(draft, { target: { value: "Local draft" } });
  expect(send).toBeEnabled();
  transition({ phase: "checking" });
  expect(screen.getByRole("status")).toHaveTextContent("Verification pending");
  expect(screen.getByRole("log")).toBe(log);
  expect(log).toHaveAttribute("aria-busy", "true");
  expect(screen.getByRole("button", { name: "Leave" })).toBeEnabled();
  expect(send).toBeDisabled();
  fireEvent.click(send);
  transition({ phase: "connected" });
  expect(mockSend).not.toHaveBeenCalled();
  expect(draft).toHaveValue("Local draft");
  await act(async () => {
    fireEvent.click(send);
  });
  expect(mockSend).toHaveBeenCalledTimes(1);
  expect(mockSend).toHaveBeenCalledWith("Local draft");
  expect(screen.getByRole("log")).toBe(log);
  expect(log).toHaveAttribute("aria-busy", "false");
  expect(draft).toHaveValue("");
  expect(draft).toHaveFocus();
  unmount();
  expect(mockStop).toHaveBeenCalledTimes(1);
  expect(mockClose).toHaveBeenCalledTimes(1);
});

it.each(["held", "uncertain"])(
  "keeps a %s draft local through a reconnect and never resends it",
  async (result) => {
    mockSend.mockResolvedValueOnce(result);
    renderDialog();
    const text = "Keep my draft";
    fireEvent.change(screen.getByRole("textbox"), { target: { value: text } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Send" }));
    });
    expect(screen.getByRole("textbox")).toHaveValue(text);
    transition({
      phase: "offline",
      generation: null,
      peers: 0,
      notice: "uncertain",
    });
    expect(screen.queryByRole("textbox")).toBeNull();
    transition({ phase: "connected", generation: 3, peers: 2 });
    expect(screen.getByRole("textbox")).toHaveValue(text);
    expect(mockSend).toHaveBeenCalledTimes(1);
    transition({ phase: "left", generation: null, canLeave: false });
    transition({ phase: "connected", generation: 3, canLeave: true });
    expect(screen.getByRole("textbox")).toHaveValue("");
    expect(mockSend).toHaveBeenCalledTimes(1);
  }
);

it("clears a draft on a changed roster and keeps withdrawal available after proof loss", () => {
  renderDialog();
  fireEvent.change(screen.getByRole("textbox"), {
    target: { value: "Do not send" },
  });
  transition({ phase: "checking" });
  transition({ phase: "connected", generation: 4 });
  expect(screen.getByRole("textbox")).toHaveValue("");
  transition({ phase: "offline", peers: 0, generation: null });
  expect(screen.queryByRole("textbox")).toBeNull();
  expect(screen.queryByRole("log")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Leave" }));
  expect(mockLeave).toHaveBeenCalledTimes(1);
  expect(mockSend).not.toHaveBeenCalled();
});

it("offers a distinct device opt-in after checking the signed-in profile", () => {
  mockState = { ...mockState, phase: "join", peers: 0, canLeave: false };
  renderDialog();
  expect(mockJoin).not.toHaveBeenCalled();
  expect(screen.queryByRole("textbox")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Join on this device" }));
  expect(mockJoin).toHaveBeenCalledTimes(1);
  expect(screen.getByRole("status")).toHaveFocus();
  transition({ phase: "joining" });
  transition({ phase: "connected", canLeave: true, peers: 1 });
  expect(screen.getByRole("textbox")).toHaveFocus();
});

it("checks status after Leave without signing or rejoining the device", () => {
  mockState = { ...mockState, phase: "left", peers: 0, canLeave: false };
  renderDialog();
  fireEvent.click(screen.getByRole("button", { name: "Check again" }));
  expect(mockRetry).toHaveBeenCalledTimes(1);
  expect(mockJoin).not.toHaveBeenCalled();
  expect(mockSend).not.toHaveBeenCalled();
  transition({ phase: "offline", notice: "sessionEnded" });
  expect(screen.queryByRole("button", { name: "Check again" })).toBeNull();
  expect(screen.queryByRole("textbox")).toBeNull();
});

it("shows a byte limit error without truncating a pasted message", () => {
  renderDialog();
  const draft = screen.getByRole("textbox");
  const long = "✋".repeat(2400);
  fireEvent.change(draft, { target: { value: long } });
  expect(draft).not.toHaveAttribute("maxlength");
  expect(draft).toHaveValue(long);
  expect(draft).toHaveAccessibleDescription(
    "Shorten your message to 2,048 bytes or fewer."
  );
  expect(screen.getByRole("button", { name: "Send" })).toBeDisabled();
  expect(mockSend).not.toHaveBeenCalled();
});
