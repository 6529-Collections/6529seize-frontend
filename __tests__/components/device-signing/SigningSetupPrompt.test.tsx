import SigningSetupPrompt from "@/components/device-signing/SigningSetupPrompt";
import type { SignedMessagesEnableStatus } from "@/components/device-signing/signedMessagesEnableFlow";
import {
  getCurrentSigningDecision,
  registerSigningDecisionHost,
  requestSigningDecision,
  resolveSigningDecision,
  type PendingSigningDecision,
  type SigningDecision,
} from "@/lib/device-signing/signing-decision";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const mockSetToast = jest.fn();
jest.mock("@/components/auth/Auth", () => ({
  useAuth: () => ({ setToast: mockSetToast }),
}));

// The shared "turn on" flow: connects or reconnects the wallet and switches
// network as needed, then calls onEnabled once the grant is set up.
const mockEnable = jest.fn();
const mockReconnect = jest.fn();
let mockOnEnabled: (() => void) | undefined;
let mockFlow: {
  canEnable: boolean;
  isEnabling: boolean;
  status: SignedMessagesEnableStatus | null;
};
jest.mock("@/hooks/device-signing/useEnableSignedMessages", () => ({
  useEnableSignedMessages: (options: { onEnabled?: () => void }) => {
    mockOnEnabled = options.onEnabled;
    return {
      ...mockFlow,
      enable: mockEnable,
      reconnect: mockReconnect,
    };
  },
}));

const ask = (request: Parameters<typeof requestSigningDecision>[0]) => {
  let decision!: Promise<SigningDecision>;
  act(() => {
    decision = requestSigningDecision(request);
  });
  return decision;
};

const renderPrompt = () =>
  render(
    <SigningSetupPrompt
      locale="en-US"
      request={getCurrentSigningDecision() as PendingSigningDecision}
    />
  );

describe("SigningSetupPrompt", () => {
  let unregister: () => void;
  beforeEach(() => {
    unregister = registerSigningDecisionHost("test-host");
    mockSetToast.mockReset();
    mockEnable.mockReset();
    mockReconnect.mockReset();
    mockOnEnabled = undefined;
    mockFlow = { canEnable: true, isEnabling: false, status: null };
  });
  afterEach(() => {
    // Cancels prompts a test left open, so none leaks into the next test.
    for (
      let current = getCurrentSigningDecision();
      current;
      current = getCurrentSigningDecision()
    ) {
      resolveSigningDecision(current.id, "cancel");
    }
    unregister();
  });

  it("asks to sign in again and signs every waiting write once signed in", async () => {
    const user = userEvent.setup();
    const post = ask({
      action: "post",
      reason: "setup-required",
      signatureRequired: true,
    });
    const reaction = ask({
      action: "react",
      reason: "setup-required",
      signatureRequired: true,
    });
    renderPrompt();

    const prompt = screen.getByRole("alertdialog", {
      name: "Sign in again on this device",
    });
    expect(prompt).toHaveTextContent(
      "Posts in this wave are signed by your device. Sign in again once with your wallet to set it up. Nothing has been sent yet."
    );
    expect(
      screen.queryByRole("button", { name: "Send unsigned" })
    ).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Sign in again" }));
    expect(mockEnable).toHaveBeenCalledWith("signing-setup");

    act(() => mockOnEnabled?.());

    await expect(post).resolves.toBe("retry");
    await expect(reaction).resolves.toBe("retry");
    expect(mockSetToast).not.toHaveBeenCalled();
  });

  it("steps aside while a wallet on this device is asked", () => {
    mockFlow.isEnabling = true;
    mockFlow.status = { kind: "waiting", remote: false };
    void ask({ action: "post", reason: "setup-required" });
    renderPrompt();

    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("stays while a phone wallet is asked, saying where to approve", async () => {
    const user = userEvent.setup();
    mockFlow.isEnabling = true;
    mockFlow.status = { kind: "waiting", remote: true };
    const decision = ask({ action: "post", reason: "setup-required" });
    renderPrompt();

    expect(
      screen.getByText(
        "Open your wallet app on your phone and approve the signature"
      )
    ).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Not now" }));
    await expect(decision).resolves.toBe("cancel");
  });

  it("offers to reconnect a phone wallet that stopped answering", async () => {
    const user = userEvent.setup();
    mockFlow.isEnabling = true;
    mockFlow.status = { kind: "stalled" };
    void ask({ action: "post", reason: "setup-required" });
    renderPrompt();

    await user.click(screen.getByRole("button", { name: "Reconnect wallet" }));

    expect(mockReconnect).toHaveBeenCalledTimes(1);
  });

  it("on Not now sends nothing and says plainly what posting here takes", async () => {
    const user = userEvent.setup();
    const decision = ask({ action: "post", reason: "setup-required" });
    renderPrompt();

    await user.click(screen.getByRole("button", { name: "Not now" }));

    await expect(decision).resolves.toBe("cancel");
    expect(mockSetToast).toHaveBeenCalledWith({
      type: "info",
      message: "To post in this wave, sign in again once on this device.",
    });
  });

  it("treats Escape on a reaction as Not now, naming edits, deletes and reactions", async () => {
    const user = userEvent.setup();
    const decision = ask({ action: "react", reason: "setup-required" });
    renderPrompt();

    await user.keyboard("{Escape}");

    await expect(decision).resolves.toBe("cancel");
    expect(mockSetToast).toHaveBeenCalledWith({
      type: "info",
      message:
        "To edit, delete or react in this wave, sign in again once on this device.",
    });
  });

  it("offers only Not now when this session can't sign in again", () => {
    mockFlow.canEnable = false;
    void ask({ action: "post", reason: "setup-required" });
    renderPrompt();

    expect(screen.getByRole("button", { name: "Not now" })).toBeVisible();
    expect(
      screen.queryByRole("button", { name: "Sign in again" })
    ).not.toBeInTheDocument();
    act(() => {
      screen.getByRole("button", { name: "Not now" }).click();
    });
  });

  it("says a browser without Ed25519 can't sign posts yet", async () => {
    const user = userEvent.setup();
    const decision = ask({ action: "post", reason: "browser-unsupported" });
    renderPrompt();

    expect(
      screen.getByRole("alertdialog", {
        name: "Your browser can't sign posts yet",
      })
    ).toHaveTextContent("Update it to post in this wave.");
    expect(
      screen.queryByRole("button", { name: "Sign in again" })
    ).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "OK" }));

    await expect(decision).resolves.toBe("cancel");
    expect(mockSetToast).not.toHaveBeenCalled();
  });
});
