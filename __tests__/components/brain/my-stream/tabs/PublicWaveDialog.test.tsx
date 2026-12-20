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

function renderDialog(canPost = true) {
  return render(
    <PublicWaveDialog
      installation={{ route: {} } as PeerInstallation}
      viewer={{ address: "owner", profileId: "direct" }}
      sign={jest.fn()}
      canPost={canPost}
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
    deliveryUncertain: false,
    peers: 2,
    posts: [],
  };
});

it("explains how to recheck access before Join without requesting approval", () => {
  mockState = { ...mockState, phase: "offline", canLeave: false };
  renderDialog();
  const status = screen.getByRole("status");
  expect(status).toHaveTextContent(
    "We couldn’t verify access to this chat. Select Check again. If Join on this device appears, select it to continue. Your wallet may ask for approval."
  );
  expect(
    screen.queryByRole("button", { name: "Join on this device" })
  ).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Check again" }));
  expect(status).toHaveFocus();
  expect(mockRetry).toHaveBeenCalledTimes(1);
  transition({ phase: "pending" });
  expect(status).not.toHaveTextContent("We couldn’t verify access");
  expect(mockJoin).not.toHaveBeenCalled();
  expect(mockSend).not.toHaveBeenCalled();
});

it("keeps the pre-Join hint out of withdrawal and other recovery states", () => {
  renderDialog();
  transition({ phase: "offline", canLeave: true });
  const status = screen.getByRole("status");
  expect(status).not.toHaveTextContent("We couldn’t verify access");
  expect(screen.getByRole("button", { name: "Leave" })).toBeEnabled();
  transition({ canLeave: false, notice: "sessionEnded" });
  expect(status).not.toHaveTextContent("We couldn’t verify access");
  expect(screen.queryByRole("button", { name: "Check again" })).toBeNull();
});

it("keeps the delivery warning instead of suggesting a fresh join after a send", () => {
  mockState = {
    ...mockState,
    phase: "offline",
    canLeave: false,
    deliveryUncertain: true,
  };
  renderDialog();
  expect(screen.getByRole("status")).not.toHaveTextContent(
    "We couldn’t verify access"
  );
  expect(screen.getByRole("alert")).toHaveTextContent(
    "Delivery is unconfirmed. Check the chat before sending again."
  );
  expect(screen.getByRole("button", { name: "Check again" })).toBeEnabled();
  expect(mockJoin).not.toHaveBeenCalled();
  expect(mockSend).not.toHaveBeenCalled();
});

it("does not suggest checking again without posting permission", () => {
  mockState = { ...mockState, phase: "offline", canLeave: false };
  renderDialog(false);
  expect(screen.getByRole("status")).not.toHaveTextContent(
    "We couldn’t verify access"
  );
  expect(screen.queryByRole("button", { name: "Check again" })).toBeNull();
});

it("explains a rejected sign-in without requesting approval or hiding Leave", () => {
  renderDialog();
  transition({ phase: "offline", notice: "accessDenied", canLeave: true });
  expect(screen.getByRole("alert")).toHaveTextContent(
    "We couldn’t verify access with this sign-in. Sign in again with your own profile, then reopen P2P. On the web, sign in directly with your wallet."
  );
  expect(screen.getByRole("status")).not.toHaveTextContent(
    "We couldn’t verify access"
  );
  expect(screen.getByRole("button", { name: "Leave" })).toBeEnabled();
  expect(
    screen.queryByRole("button", { name: "Join on this device" })
  ).toBeNull();
  expect(mockJoin).not.toHaveBeenCalled();
  expect(mockSend).not.toHaveBeenCalled();
});

it("explains the time mismatch without prompting the wallet", () => {
  renderDialog();
  transition({ phase: "offline", notice: "clockMismatch", canLeave: false });
  expect(screen.getByRole("status")).not.toHaveTextContent(
    "We couldn’t verify access"
  );
  expect(screen.getByRole("alert")).toHaveTextContent(
    "The verification time didn’t match this device’s clock. Check your date and time settings, then select Check again."
  );
  expect(screen.queryByRole("textbox")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Check again" }));
  expect(mockRetry).toHaveBeenCalledTimes(1);
  expect(mockJoin).not.toHaveBeenCalled();
  expect(mockSend).not.toHaveBeenCalled();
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
      deliveryUncertain: true,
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

it.each([3, 4])(
  "keeps the private draft only for the same verified roster after a background pause (%i)",
  (generation) => {
    renderDialog();
    fireEvent.change(screen.getByRole("textbox"), {
      target: { value: "Unsent" },
    });
    transition({
      phase: "paused",
      canLeave: false,
      posts: [],
      generation: null,
    });
    expect(screen.getByRole("status")).toHaveTextContent(
      "P2P disconnected when this page went into the background. Select Check again to verify access."
    );
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.queryByRole("log")).toBeNull();
    expect(screen.queryByText("Unsent")).toBeNull();
    expect(mockRetry).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Check again" }));
    expect(screen.getByRole("status")).toHaveFocus();
    transition({ phase: "pending" });
    expect(screen.queryByRole("textbox")).toBeNull();
    transition({ phase: "connected", canLeave: true, generation });
    expect(screen.getByRole("textbox")).toHaveValue(
      generation === 3 ? "Unsent" : ""
    );
    expect(mockRetry).toHaveBeenCalledTimes(1);
    expect(mockJoin).not.toHaveBeenCalled();
    expect(mockSend).not.toHaveBeenCalled();
  }
);

it("drops any paused draft when the original sign-in ends", () => {
  renderDialog();
  fireEvent.change(screen.getByRole("textbox"), {
    target: { value: "Unsent" },
  });
  transition({ phase: "paused", canLeave: false, generation: null });
  transition({ phase: "offline", notice: "sessionEnded" });
  expect(screen.queryByRole("button", { name: "Check again" })).toBeNull();
  transition({
    phase: "connected",
    canLeave: true,
    generation: 3,
    notice: null,
  });
  expect(screen.getByRole("textbox")).toHaveValue("");
});

it("explains inactive membership without choosing Leave or Join for the user", () => {
  mockState = { ...mockState, phase: "offline", notice: "membershipInactive" };
  renderDialog();
  expect(screen.getByRole("alert")).toHaveTextContent(
    "This device’s previous P2P connection is no longer active. To join again, select Leave, then Check again. Select Join on this device if it appears."
  );
  expect(
    screen.queryByRole("button", { name: "Join on this device" })
  ).toBeNull();
  expect(mockLeave).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Leave" }));
  expect(mockLeave).toHaveBeenCalledTimes(1);
  expect(mockRetry).not.toHaveBeenCalled();
  transition({ phase: "left", notice: null, canLeave: false });
  fireEvent.click(screen.getByRole("button", { name: "Check again" }));
  expect(mockRetry).toHaveBeenCalledTimes(1);
  expect(mockJoin).not.toHaveBeenCalled();
});

it("shows delivery uncertainty alongside verified inactivity without taking action", () => {
  renderDialog();
  transition({
    phase: "offline",
    notice: "membershipInactive",
    deliveryUncertain: true,
  });
  const warning =
    "Delivery is unconfirmed. Check the chat before sending again.";
  const alert = screen.getByRole("alert");
  expect(alert).toHaveTextContent(warning);
  expect(alert).toHaveTextContent(
    "To join again, select Leave, then Check again."
  );
  expect(screen.getByRole("button", { name: "Leave" })).toBeEnabled();
  expect(screen.getByRole("button", { name: "Check again" })).toBeEnabled();
  expect(
    screen.queryByRole("button", { name: "Join on this device" })
  ).toBeNull();
  expect(screen.queryByRole("textbox")).toBeNull();
  expect(mockRetry).not.toHaveBeenCalled();
  expect(mockLeave).not.toHaveBeenCalled();
  expect(mockJoin).not.toHaveBeenCalled();
  expect(mockSend).not.toHaveBeenCalled();
  transition({ phase: "pending", notice: null });
  expect(screen.getByRole("alert")).toHaveTextContent(warning);
  expect(screen.queryByText(/select Leave/)).toBeNull();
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
