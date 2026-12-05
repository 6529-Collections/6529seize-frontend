import SignedWriteDecisionHost from "@/components/device-signing/SignedWriteDecisionHost";
import type { SigningDecision } from "@/lib/device-signing/signing-decision";
import { enqueueSigningDecision } from "@/lib/device-signing/signing-decision-store";
import { act, cleanup, render, waitFor } from "@testing-library/react";

// Every page loads the host, so it must not load the decision module: that
// comes with the first write that needs signing. Loading it here fails.
jest.mock("@/lib/device-signing/signing-decision", () => {
  throw new Error("The prompt host loaded signing-decision");
});

// The prompts fail to load, as their chunk can after a deploy or on a
// dropped connection. Each attempt to load them is counted.
let mockPromptLoads = 0;
jest.mock("@/components/device-signing/SignedWriteDecisionPrompt", () => {
  mockPromptLoads += 1;
  throw Object.assign(new Error("Loading chunk failed"), {
    name: "ChunkLoadError",
  });
});

// next/dynamic as the app router runs it in the app: React.lazy in Suspense,
// so a prompt that fails to load reaches the host's error boundary.
jest.mock("next/dynamic", () =>
  jest.requireActual("next/dist/shared/lib/app-dynamic")
);

jest.mock("@/hooks/device-signing/useDeviceSigningPrewarm", () => ({
  useDeviceSigningPrewarm: () => undefined,
}));

let mockEnabled = false;
jest.mock("@/lib/device-signing/feature", () => ({
  isSignedMessagesEnabled: () => mockEnabled,
}));

let mockWallet: string | null = null;
jest.mock("@/services/auth/auth.utils", () => ({
  ...jest.requireActual("@/services/auth/auth.utils"),
  getWalletAddress: () => mockWallet,
}));

const mockNoteChunkFailure = jest.fn();
jest.mock("@/components/providers/walletChunkRecovery", () => ({
  noteWalletChunkFailure: (error: unknown) => mockNoteChunkFailure(error),
}));

const mockLogError = jest.fn();
jest.mock("@/utils/error-sanitizer", () => ({
  ...jest.requireActual("@/utils/error-sanitizer"),
  logErrorSecurely: (context: string, error: unknown) =>
    mockLogError(context, error),
}));

const mockSetToast = jest.fn();
jest.mock("@/components/auth/Auth", () => ({
  useAuth: () => ({ setToast: mockSetToast }),
}));

/** A write that waits on a decision, queued as the signing code queues it. */
const queue = (id: number, action: "post" | "react") =>
  new Promise<SigningDecision>((resolve) => {
    act(() => {
      enqueueSigningDecision({ id, action, reason: "timeout", resolve });
    });
  });

describe("SignedWriteDecisionHost when the prompts can't load", () => {
  beforeEach(() => {
    mockEnabled = false;
    mockWallet = null;
    mockNoteChunkFailure.mockReset();
    mockLogError.mockReset();
    mockSetToast.mockReset();
  });

  it("renders on every page without the decision module", () => {
    const { container } = render(<SignedWriteDecisionHost />);

    expect(container).toBeEmptyDOMElement();
  });

  it("cancels every waiting write, says to reload once, and logs the failure", async () => {
    const error = jest.spyOn(console, "error").mockImplementation(() => {});
    render(<SignedWriteDecisionHost />);

    const first = queue(1, "post");
    const second = queue(2, "react");

    await expect(first).resolves.toBe("cancel");
    await expect(second).resolves.toBe("cancel");
    expect(mockSetToast).toHaveBeenCalled();
    for (const [toast] of mockSetToast.mock.calls) {
      expect(toast).toEqual({
        type: "error",
        message: "Posting couldn't load. Reload the page to try again.",
        toastId: "signed-messages-load-failed",
      });
    }
    const chunkError = expect.objectContaining({ name: "ChunkLoadError" });
    expect(mockNoteChunkFailure).toHaveBeenCalledWith(chunkError);
    expect(mockLogError).toHaveBeenCalledWith(
      "device_signing_load",
      chunkError
    );
    error.mockRestore();
  });

  describe("fetching the prompts ahead of a write", () => {
    const idle = jest.fn((callback: IdleRequestCallback) => {
      callback({ didTimeout: false, timeRemaining: () => 50 });
      return 1;
    });
    const cancelIdle = jest.fn();

    beforeEach(() => {
      idle.mockClear();
      cancelIdle.mockClear();
      mockEnabled = true;
      // jsdom has no idle callbacks; this one runs at once.
      Object.defineProperty(globalThis, "requestIdleCallback", {
        configurable: true,
        value: idle,
      });
      Object.defineProperty(globalThis, "cancelIdleCallback", {
        configurable: true,
        value: cancelIdle,
      });
    });

    afterEach(() => {
      // Unmount while the stubs are still in place.
      cleanup();
      Reflect.deleteProperty(globalThis, "requestIdleCallback");
      Reflect.deleteProperty(globalThis, "cancelIdleCallback");
    });

    it("fetches them once the page is idle in a signed-in browser", async () => {
      mockWallet = "0xabc";
      const loads = mockPromptLoads;

      const { unmount } = render(<SignedWriteDecisionHost />);

      expect(idle).toHaveBeenCalledTimes(1);
      await waitFor(() => expect(mockPromptLoads).toBe(loads + 1));
      unmount();
      expect(cancelIdle).toHaveBeenCalledWith(1);
    });

    it("waits on a timer where only part of the idle callbacks exist", async () => {
      Reflect.deleteProperty(globalThis, "cancelIdleCallback");
      mockWallet = "0xabc";
      const loads = mockPromptLoads;
      jest.useFakeTimers();
      try {
        render(<SignedWriteDecisionHost />);

        expect(idle).not.toHaveBeenCalled();
        act(() => {
          jest.advanceTimersByTime(2_000);
        });
      } finally {
        jest.useRealTimers();
      }
      await waitFor(() => expect(mockPromptLoads).toBe(loads + 1));
    });

    it("fetches nothing for a visitor without a wallet", async () => {
      const loads = mockPromptLoads;

      render(<SignedWriteDecisionHost />);

      expect(idle).not.toHaveBeenCalled();
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(mockPromptLoads).toBe(loads);
    });

    it("fetches nothing while signed messages are off", () => {
      mockEnabled = false;
      mockWallet = "0xabc";

      render(<SignedWriteDecisionHost />);

      expect(idle).not.toHaveBeenCalled();
    });
  });
});
