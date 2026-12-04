import SignedWriteDecisionHost from "@/components/device-signing/SignedWriteDecisionHost";
import {
  getCurrentSigningDecision,
  reportSigningUnavailable,
  requestSigningDecision,
  resolveSigningDecision,
  type SigningDecision,
} from "@/lib/device-signing/signing-decision";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

// next/dynamic as the app router runs it in the app: React.lazy in Suspense,
// so a prompt that fails to load reaches the host's error boundary.
jest.mock("next/dynamic", () =>
  jest.requireActual("next/dist/shared/lib/app-dynamic")
);

const mockPrewarm = jest.fn();
jest.mock("@/hooks/device-signing/useDeviceSigningPrewarm", () => ({
  useDeviceSigningPrewarm: () => mockPrewarm(),
}));

// The "turn on signed posts" prompt has its own tests
// (SigningSetupPrompt.test.tsx). Here it can fail to load, as its chunk can
// after a deploy.
let mockPromptFails = false;
jest.mock("@/components/device-signing/SigningSetupPrompt", () => ({
  __esModule: true,
  default: ({ request }: { request: { action: string } }) => {
    if (mockPromptFails) {
      throw Object.assign(new Error("Loading chunk failed"), {
        name: "ChunkLoadError",
      });
    }
    return (
      <div role="alertdialog" aria-label="setup prompt">
        {request.action}
      </div>
    );
  },
}));

const mockNoteChunkFailure = jest.fn();
jest.mock("@/components/providers/walletChunkRecovery", () => ({
  noteWalletChunkFailure: (error: unknown) => mockNoteChunkFailure(error),
}));

const mockRequestGrant = jest.fn();
const mockSetToast = jest.fn();
let mockCanEnable = true;
jest.mock("@/components/auth/Auth", () => ({
  useAuth: () => ({
    requestSignedMessagesGrant: mockCanEnable ? mockRequestGrant : undefined,
    setToast: mockSetToast,
  }),
}));

const ask = (request: Parameters<typeof requestSigningDecision>[0]) => {
  let decision!: Promise<SigningDecision>;
  act(() => {
    decision = requestSigningDecision(request);
  });
  return decision;
};

describe("SignedWriteDecisionHost", () => {
  // The prompts still load lazily. The app fetches them once the page is
  // idle; here they load once up front, inside the tests' scope.
  beforeAll(async () => {
    await import("@/components/device-signing/SignedWriteDecisionPrompt");
  });

  beforeEach(() => {
    mockPrewarm.mockClear();
    mockRequestGrant.mockReset();
    mockSetToast.mockReset();
    mockNoteChunkFailure.mockReset();
    mockPromptFails = false;
    mockCanEnable = true;
  });

  // A failed test can leave its write waiting; it must not hold up the next.
  afterEach(() => {
    act(() => {
      for (
        let pending = getCurrentSigningDecision();
        pending;
        pending = getCurrentSigningDecision()
      ) {
        resolveSigningDecision(pending.id, "cancel");
      }
    });
  });

  it("warms the device key and shows nothing until a write needs a decision", () => {
    render(<SignedWriteDecisionHost />);
    expect(mockPrewarm).toHaveBeenCalled();
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("renders prompts in only one host when two are mounted", async () => {
    const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
    const user = userEvent.setup();
    render(
      <>
        <SignedWriteDecisionHost />
        <SignedWriteDecisionHost />
      </>
    );
    expect(warn).toHaveBeenCalledTimes(1);
    const decision = ask({ action: "post", reason: "timeout" });

    expect(await screen.findAllByRole("alertdialog")).toHaveLength(1);
    await user.click(screen.getByRole("button", { name: "Try again" }));
    await expect(decision).resolves.toBe("retry");
    warn.mockRestore();
  });

  it("stacks above the dialogs a signed write can start from", async () => {
    render(<SignedWriteDecisionHost />);
    void ask({ action: "delete", reason: "timeout" });
    const prompt = await screen.findByRole("alertdialog");

    const zIndexOf = (element: Element | null): number => {
      for (let node = element; node; node = node.parentElement) {
        const match = /tw-z-\[(\d+)\]/.exec(node.className);
        if (match) {
          return Number(match[1]);
        }
      }
      return 0;
    };
    // The delete confirmation (1020), the touch drop menu (1010), the
    // single-drop view (1030) and the guidelines and preview shells (1000001).
    expect(zIndexOf(prompt)).toBeGreaterThan(1_000_001);
    act(() => {
      screen.getByRole("button", { name: "Cancel" }).click();
    });
  });

  it("asks before a post goes unsigned and resolves the user's choice", async () => {
    const user = userEvent.setup();
    render(<SignedWriteDecisionHost />);
    const decision = ask({ action: "post", reason: "timeout" });

    const dialog = await screen.findByRole("alertdialog", {
      name: "Couldn't sign this post",
    });
    expect(dialog).toHaveAccessibleDescription(
      /Nothing has been sent yet\. This browser couldn't finish signing it\./
    );
    expect(
      screen.queryByRole("button", { name: "Cancel" })
    ).not.toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Try again" })).toHaveFocus()
    );

    await user.click(screen.getByRole("button", { name: "Send unsigned" }));
    await expect(decision).resolves.toBe("unsigned");
    await waitFor(() =>
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument()
    );
  });

  it("keeps a post's prompt open on Escape and retries on Try again", async () => {
    const user = userEvent.setup();
    render(<SignedWriteDecisionHost />);
    const decision = ask({ action: "edit", reason: "rejected" });

    await screen.findByRole("alertdialog", { name: "Couldn't sign this edit" });
    expect(screen.getByRole("button", { name: "Save unsigned" })).toBeVisible();
    await user.keyboard("{Escape}");
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Try again" }));
    await expect(decision).resolves.toBe("retry");
  });

  it("explains a server that does not accept device signatures as a rejection", async () => {
    const user = userEvent.setup();
    render(<SignedWriteDecisionHost />);
    const decision = ask({ action: "post", reason: "unsupported" });

    const dialog = await screen.findByRole("alertdialog", {
      name: "Couldn't sign this post",
    });
    expect(dialog).toHaveTextContent(
      "6529.io didn't accept this browser's signature."
    );
    await user.click(screen.getByRole("button", { name: "Send unsigned" }));
    await expect(decision).resolves.toBe("unsigned");
  });

  it("offers Cancel for reactions and deletes, and Escape cancels", async () => {
    const user = userEvent.setup();
    render(<SignedWriteDecisionHost />);
    const reaction = ask({ action: "react", reason: "crypto-error" });

    await screen.findByRole("alertdialog", {
      name: "Couldn't sign this reaction",
    });
    expect(
      screen.getByRole("button", { name: "Do it unsigned" })
    ).toBeVisible();
    await user.keyboard("{Escape}");
    await expect(reaction).resolves.toBe("cancel");

    const deletion = ask({ action: "delete", reason: "lock" });
    await screen.findByRole("alertdialog", {
      name: "Couldn't sign this deletion",
    });
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    await expect(deletion).resolves.toBe("cancel");
  });

  it("shows prompts one at a time in order", async () => {
    const user = userEvent.setup();
    render(<SignedWriteDecisionHost />);
    const first = ask({ action: "post", reason: "timeout" });
    const second = ask({ action: "react", reason: "timeout" });

    await screen.findByRole("alertdialog", { name: "Couldn't sign this post" });
    await user.click(screen.getByRole("button", { name: "Try again" }));
    await expect(first).resolves.toBe("retry");

    await screen.findByRole("alertdialog", {
      name: "Couldn't sign this reaction",
    });
    await user.click(screen.getByRole("button", { name: "Do it unsigned" }));
    await expect(second).resolves.toBe("unsigned");
  });

  it("offers to turn signed posts back on when the grant can no longer sign", async () => {
    const user = userEvent.setup();
    mockRequestGrant.mockResolvedValueOnce({ success: true });
    render(<SignedWriteDecisionHost />);
    const decision = ask({ action: "post", reason: "grant-unusable" });

    const dialog = await screen.findByRole("alertdialog", {
      name: "Couldn't sign this post",
    });
    expect(dialog).toHaveAccessibleDescription(/revoked or has expired/);
    expect(
      screen.queryByRole("button", { name: "Try again" })
    ).not.toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: "Turn on Signed Posts" })
    );
    expect(mockRequestGrant).toHaveBeenCalledTimes(1);
    await expect(decision).resolves.toBe("retry");
  });

  it("keeps the choice open when turning signed posts on fails", async () => {
    const user = userEvent.setup();
    mockRequestGrant.mockResolvedValueOnce({ success: false });
    render(<SignedWriteDecisionHost />);
    const decision = ask({ action: "post", reason: "grant-unusable" });

    await user.click(
      await screen.findByRole("button", { name: "Turn on Signed Posts" })
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Couldn't turn on signed posts."
    );
    await user.click(screen.getByRole("button", { name: "Send unsigned" }));
    await expect(decision).resolves.toBe("unsigned");
  });

  it("offers only the unsigned choice, focused, when signed posts cannot be turned on here", async () => {
    mockCanEnable = false;
    render(<SignedWriteDecisionHost />);
    void ask({ action: "post", reason: "grant-unusable" });

    await screen.findByRole("alertdialog");
    expect(
      screen.queryByRole("button", { name: "Turn on Signed Posts" })
    ).not.toBeInTheDocument();
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Send unsigned" })
      ).toHaveFocus()
    );
    act(() => {
      screen.getByRole("button", { name: "Send unsigned" }).click();
    });
  });

  describe("in a wave that takes no unsigned write", () => {
    it("offers Cancel and Try again, and its text never offers an unsigned send", async () => {
      const user = userEvent.setup();
      render(<SignedWriteDecisionHost />);
      const decision = ask({
        action: "post",
        reason: "timeout",
        signatureRequired: true,
      });

      const prompt = await screen.findByRole("alertdialog", {
        name: "Couldn't sign this post",
      });
      expect(prompt).toHaveTextContent(
        "Nothing has been sent yet. This browser couldn't finish signing it. Try again, or cancel."
      );
      expect(
        screen.queryByRole("button", { name: "Send unsigned" })
      ).not.toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: "Cancel" }));

      await expect(decision).resolves.toBe("cancel");
    });

    it("says a rejected signature the same way, and Escape cancels", async () => {
      const user = userEvent.setup();
      render(<SignedWriteDecisionHost />);
      const decision = ask({
        action: "edit",
        reason: "rejected",
        signatureRequired: true,
      });

      expect(
        await screen.findByRole("alertdialog", {
          name: "Couldn't sign this edit",
        })
      ).toHaveTextContent(
        "Nothing has been sent yet. 6529.io didn't accept this browser's signature. Try again, or cancel."
      );
      await user.keyboard("{Escape}");

      await expect(decision).resolves.toBe("cancel");
    });

    it("keeps the page when the sign-in prompt fails to load, and cancels the write", async () => {
      mockPromptFails = true;
      const error = jest.spyOn(console, "error").mockImplementation(() => {});
      render(<SignedWriteDecisionHost />);
      const decision = ask({
        action: "post",
        reason: "setup-required",
        signatureRequired: true,
      });

      await expect(decision).resolves.toBe("cancel");
      expect(mockSetToast).toHaveBeenCalledWith({
        type: "error",
        message: "Posting couldn't load. Reload the page to try again.",
        toastId: "signed-messages-load-failed",
      });
      expect(mockNoteChunkFailure).toHaveBeenCalledWith(
        expect.objectContaining({ name: "ChunkLoadError" })
      );

      // The host is still there for the next write.
      mockPromptFails = false;
      void ask({ action: "react", reason: "timeout" });
      expect(
        await screen.findByRole("alertdialog", {
          name: "Couldn't sign this reaction",
        })
      ).toBeVisible();
      act(() => {
        screen.getByRole("button", { name: "Cancel" }).click();
      });
      error.mockRestore();
    });

    it("says to reload when the code a write needs couldn't load", () => {
      render(<SignedWriteDecisionHost />);

      act(() => reportSigningUnavailable());

      expect(mockSetToast).toHaveBeenCalledWith({
        type: "error",
        message: "Posting couldn't load. Reload the page to try again.",
        toastId: "signed-messages-load-failed",
      });
    });

    it("hands a sign-in request to the sign-in prompt", async () => {
      render(<SignedWriteDecisionHost />);
      void ask({
        action: "react",
        reason: "setup-required",
        signatureRequired: true,
      });

      expect(
        await screen.findByRole("alertdialog", { name: "setup prompt" })
      ).toHaveTextContent("react");
    });
  });
});
