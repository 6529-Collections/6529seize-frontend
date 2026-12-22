import * as browserLocale from "@/hooks/useBrowserLocale";
import * as dictionaries from "@/i18n/localeDictionaries";
import { t } from "@/i18n/messages";
import { ChainEntryPendingError } from "@/lib/chain-waves/entryWriters";
import {
  act,
  render,
  renderHook,
  screen,
  waitFor,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { AuthContext } from "@/components/auth/Auth";
import { ReactQueryWrapperContext } from "@/components/react-query-wrapper/ReactQueryWrapper";
import { useResubmissionDelete } from "@/components/waves/memes/submission/hooks/useResubmissionDelete";
import { deleteDrop } from "@/services/api/signed-drop-writes";
import { ChainOperationError } from "@/lib/chain-identity/operation";
import { isChainIdentityActive } from "@/lib/chain-identity/active";
import { chainGateway } from "@/lib/chain-identity/gateway";
import { identityOfWallet } from "@/lib/chain-waves/signing";

const mockWithdrawEntry = jest.fn();
const mockInvalidateChainEntryQueries = jest.fn(() => Promise.resolve());
let mockChainEntriesActive = false;
jest.mock("@/components/chain-waves/useChainEntryWriters", () => ({
  useChainEntryWriters: () =>
    mockChainEntriesActive ? { withdrawEntry: mockWithdrawEntry } : null,
  invalidateChainEntryQueries: (...args: unknown[]) =>
    mockInvalidateChainEntryQueries(...(args as [])),
}));
const mockInBlockOutcome = jest.fn();
const mockMoveListeners = new Set<(record: unknown) => void>();
jest.mock("@/lib/chain-waves/inBlockWatch", () => ({
  ...jest.requireActual("@/lib/chain-waves/inBlockWatch"),
  inBlockOutcome: (txId: unknown) => mockInBlockOutcome(txId),
  subscribeInBlock: (listener: (record: unknown) => void) => {
    mockMoveListeners.add(listener);
    return () => mockMoveListeners.delete(listener);
  },
}));
jest.mock("@/lib/chain-identity/active", () => ({
  ...jest.requireActual("@/lib/chain-identity/active"),
  isChainIdentityActive: jest.fn(() => false),
}));
jest.mock("@/services/api/signed-drop-writes", () => ({
  deleteDrop: jest.fn().mockResolvedValue(undefined),
}));
const mockProcessDropRemoved = jest.fn();
jest.mock("@/contexts/wave/MyStreamContext", () => ({
  useMyStreamActionsOptional: () => ({
    processDropRemoved: mockProcessDropRemoved,
  }),
}));

const sourceDrop = {
  id: "original-drop",
  drop_type: "PARTICIPATORY",
  wave: { id: "wave-1" },
} as never;

const setup = () => {
  const requestAuth = jest.fn(async () => ({ success: true }));
  const setToast = jest.fn();
  const addOptimisticDrop = jest.fn();
  const invalidateDrops = jest.fn();
  const onClose = jest.fn();
  const onSourceDropDeleted = jest.fn();
  const client = new QueryClient();
  const wrapper = ({ children }: { readonly children: ReactNode }) => (
    <QueryClientProvider client={client}>
      <AuthContext.Provider value={{ requestAuth, setToast } as never}>
        <ReactQueryWrapperContext.Provider
          value={{ addOptimisticDrop, invalidateDrops } as never}
        >
          {children}
        </ReactQueryWrapperContext.Provider>
      </AuthContext.Provider>
    </QueryClientProvider>
  );
  const hook = renderHook(
    () => useResubmissionDelete({ sourceDrop, onClose, onSourceDropDeleted }),
    { wrapper }
  );
  return {
    ...hook,
    requestAuth,
    setToast,
    addOptimisticDrop,
    onClose,
    onSourceDropDeleted,
  };
};

describe("useResubmissionDelete on the 6529 Network", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockChainEntriesActive = true;
    mockWithdrawEntry.mockResolvedValue(undefined);
    mockInBlockOutcome.mockResolvedValue(null);
  });

  afterEach(() => {
    mockChainEntriesActive = false;
  });

  it("translates a pending withdrawal once without a second request or an in-block confirmation", async () => {
    const locale = jest
      .spyOn(browserLocale, "useBrowserLocale")
      .mockReturnValue("de-DE");
    const dictionary = jest
      .spyOn(dictionaries, "getLocaleDictionary")
      .mockReturnValue({
        "chainIdentity.waves.withdraw.pending": "Noch in keinem Block.",
      });
    try {
      const pending = t("en-US", "chainIdentity.waves.withdraw.pending");
      const error = new ChainEntryPendingError(pending, null);
      mockWithdrawEntry.mockRejectedValueOnce(error);
      const { result, setToast, onSourceDropDeleted, requestAuth } = setup();
      act(() => result.current.handleDeleteOriginalClick());
      await waitFor(() => expect(onSourceDropDeleted).toHaveBeenCalledTimes(1));
      expect(setToast).toHaveBeenCalledWith({
        type: "warning",
        message: "Noch in keinem Block.",
      });
      expect(mockWithdrawEntry).toHaveBeenCalledTimes(1);
      expect(requestAuth).not.toHaveBeenCalled();
      expect(error.message).toBe(pending);
    } finally {
      dictionary.mockRestore();
      locale.mockRestore();
    }
  });

  it("shows the new entry without caching a 6529.io drop for it", async () => {
    const { result, addOptimisticDrop } = setup();
    await act(async () => {
      await result.current.handleResubmissionSuccess({
        chainEntry: { entryId: "0xentry" } as never,
        title: "New version",
        metadata: [],
        pending: false,
      });
    });
    expect(result.current.replacementDrop).toEqual({
      title: "New version",
      metadata: [],
    });
    expect(addOptimisticDrop).not.toHaveBeenCalled();
  });

  it("holds the withdrawal until the new version's block is final", async () => {
    const TX = `0x${"7e".repeat(32)}`;
    let settle!: (phase: string | null) => void;
    mockInBlockOutcome.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          settle = resolve;
        })
    );
    const { result } = setup();
    await act(async () => {
      await result.current.handleResubmissionSuccess({
        chainEntry: { entryId: "0xentry", txId: TX } as never,
        title: "New version",
        metadata: [],
        pending: false,
      });
    });
    expect(mockInBlockOutcome).toHaveBeenCalledWith(TX);
    expect(result.current.replacementPending).toBe(true);
    expect(result.current.replacementInBlock).toBe(true);
    act(() => result.current.handleDeleteOriginalClick());
    expect(mockWithdrawEntry).not.toHaveBeenCalled();

    await act(async () => settle("final"));
    expect(result.current.replacementPending).toBe(false);
    expect(result.current.replacementInBlock).toBe(false);
  });

  it("keeps the original when its new version stops being followed before final", async () => {
    // Its time to follow ran out: nothing says it is final.
    mockInBlockOutcome.mockResolvedValueOnce(null);
    const { result } = setup();
    await act(async () => {
      await result.current.handleResubmissionSuccess({
        chainEntry: {
          entryId: "0xentry",
          txId: `0x${"7e".repeat(32)}`,
        } as never,
        title: "New version",
        metadata: [],
        pending: false,
      });
    });
    await act(async () => undefined);
    expect(result.current.replacementPending).toBe(true);
    expect(result.current.replacementInBlock).toBe(false);
    act(() => result.current.handleDeleteOriginalClick());
    expect(mockWithdrawEntry).not.toHaveBeenCalled();
  });

  it("keeps the original when the new version's block wasn't kept and its time passed", async () => {
    mockInBlockOutcome.mockResolvedValueOnce("lapsed");
    const { result } = setup();
    await act(async () => {
      await result.current.handleResubmissionSuccess({
        chainEntry: {
          entryId: "0xentry",
          txId: `0x${"7e".repeat(32)}`,
        } as never,
        title: "New version",
        metadata: [],
        pending: false,
      });
    });
    await act(async () => undefined);
    expect(result.current.replacementPending).toBe(true);
    expect(result.current.replacementInBlock).toBe(false);
  });

  it("says done for the new version only while a block holds it OK", async () => {
    let settled!: (phase: string | null) => void;
    mockInBlockOutcome.mockReturnValueOnce(
      new Promise((resolve) => {
        settled = resolve;
      })
    );
    const TX = `0x${"7e".repeat(32)}`;
    const { result } = setup();
    await act(async () => {
      await result.current.handleResubmissionSuccess({
        chainEntry: { entryId: "0xentry", txId: TX } as never,
        title: "New version",
        metadata: [],
        pending: false,
      });
    });
    expect(result.current.replacementInBlock).toBe(true);
    const move = (phase: string, resultName: string | null, txId = TX) => {
      act(() => {
        for (const listener of mockMoveListeners) {
          listener({ txId, phase, resultName });
        }
      });
    };
    // A block not final refused it: not done.
    move("in_block", "STALE_VERSION");
    expect(result.current.replacementInBlock).toBe(false);
    // Another write's move changes nothing.
    move("in_block", null, `0x${"5a".repeat(32)}`);
    expect(result.current.replacementInBlock).toBe(false);
    // The refusal didn't stand: done again.
    move("in_block", null);
    expect(result.current.replacementInBlock).toBe(true);
    // Its block wasn't kept: not done.
    move("waiting", null);
    expect(result.current.replacementInBlock).toBe(false);
    expect(result.current.replacementPending).toBe(true);
    await act(async () => settled("final"));
    expect(result.current.replacementPending).toBe(false);
    expect(mockMoveListeners.size).toBe(0);
  });

  it("says the new version didn't go in when a final block refused it", async () => {
    mockInBlockOutcome.mockResolvedValueOnce("failed");
    const { result } = setup();
    await act(async () => {
      await result.current.handleResubmissionSuccess({
        chainEntry: {
          entryId: "0xentry",
          txId: `0x${"7e".repeat(32)}`,
        } as never,
        title: "New version",
        metadata: [],
        pending: false,
      });
    });
    await act(async () => undefined);
    expect(result.current.replacementFailed).toBe(true);
    expect(result.current.replacementPending).toBe(true);
    act(() => result.current.handleDeleteOriginalClick());
    expect(mockWithdrawEntry).not.toHaveBeenCalled();
  });

  it("offers no withdrawal while the new version isn't final", async () => {
    const { result, setToast, onClose } = setup();
    await act(async () => {
      await result.current.handleResubmissionSuccess({
        chainEntry: { entryId: "0xentry" } as never,
        title: "New version",
        metadata: [],
        pending: true,
      });
    });
    expect(result.current.replacementPending).toBe(true);
    // No block took it: the screen says it may still land.
    expect(result.current.replacementInBlock).toBe(false);
    expect(result.current.withdrawsOriginal).toBe(true);

    act(() => result.current.handleDeleteOriginalClick());

    expect(result.current.isDeletingOriginal).toBe(false);
    expect(mockWithdrawEntry).not.toHaveBeenCalled();
    expect(deleteDrop).not.toHaveBeenCalled();
    expect(setToast).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("withdraws the original there, with no 6529.io sign-in or delete", async () => {
    const { result, requestAuth, setToast, onClose, onSourceDropDeleted } =
      setup();
    act(() => result.current.handleDeleteOriginalClick());

    await waitFor(() => expect(onSourceDropDeleted).toHaveBeenCalled());
    expect(mockWithdrawEntry).toHaveBeenCalledWith({ dropId: "original-drop" });
    expect(deleteDrop).not.toHaveBeenCalled();
    expect(requestAuth).not.toHaveBeenCalled();
    expect(setToast).toHaveBeenCalledWith({
      title: "Original submission withdrawn.",
      description: "Final in a few minutes.",
      type: "warning",
    });
    expect(mockProcessDropRemoved).toHaveBeenCalledWith(
      "wave-1",
      "original-drop"
    );
    expect(mockInvalidateChainEntryQueries).toHaveBeenCalledWith(
      expect.anything(),
      "wave-1"
    );
    expect(onClose).toHaveBeenCalled();
  });

  it("says it couldn't withdraw the original when the failure has no message", async () => {
    mockWithdrawEntry.mockRejectedValue({});
    const { result } = setup();
    act(() => result.current.handleDeleteOriginalClick());

    await waitFor(() =>
      expect(result.current.deleteOriginalError).toBe(
        "Unable to withdraw the original submission."
      )
    );
  });

  it("keeps the original and says why when the withdrawal fails", async () => {
    mockWithdrawEntry.mockRejectedValue(
      new ChainOperationError(
        "rejected",
        "This decision's result hasn't been counted yet, so this can't change until it is."
      )
    );
    const { result, onClose } = setup();
    act(() => result.current.handleDeleteOriginalClick());

    await waitFor(() =>
      expect(result.current.deleteOriginalError).toBe(
        "This decision's result hasn't been counted yet, so this can't change until it is."
      )
    );
    expect(onClose).not.toHaveBeenCalled();
    expect(result.current.isDeletingOriginal).toBe(false);
  });

  it("gives the network's reason under a title, not as a connection error", async () => {
    mockWithdrawEntry.mockRejectedValue(
      new ChainOperationError(
        "rejected",
        "This entry isn't on the 6529 Network."
      )
    );
    const { result, setToast } = setup();
    act(() => result.current.handleDeleteOriginalClick());

    await waitFor(() =>
      expect(setToast).toHaveBeenCalledWith({
        type: "error",
        title: "Couldn't withdraw the original submission.",
        description: "This entry isn't on the 6529 Network.",
        details: undefined,
      })
    );
  });

  describe("from a wallet with no identity on the 6529 Network", () => {
    /** The withdrawal stops where the chain writer looks up the wallet. */
    const withdrawWithoutIdentity = () => {
      jest.spyOn(chainGateway, "getIdentityByWallet").mockResolvedValue(null);
      return identityOfWallet(`0x${"12".repeat(20)}`);
    };

    afterEach(() => {
      jest.mocked(isChainIdentityActive).mockReturnValue(false);
      jest.restoreAllMocks();
    });

    it("points to the identity page once it takes changes", async () => {
      jest.mocked(isChainIdentityActive).mockReturnValue(true);
      mockWithdrawEntry.mockImplementation(withdrawWithoutIdentity);
      const { result, setToast } = setup();
      act(() => result.current.handleDeleteOriginalClick());

      await waitFor(() => expect(setToast).toHaveBeenCalled());
      const toast = setToast.mock.calls[0][0] as {
        readonly description: ReactNode;
      };
      render(<p data-testid="description">{toast.description}</p>);
      expect(screen.getByTestId("description")).toHaveTextContent(
        "This wallet has no identity on the 6529 Network yet. Create one on your identity page."
      );
      expect(
        screen.getByRole("link", { name: "your identity page" })
      ).toHaveAttribute("href", "/network/identity");
    });

    it("keeps the plain line while the identity page can't help", async () => {
      mockWithdrawEntry.mockImplementation(withdrawWithoutIdentity);
      const { result, setToast } = setup();
      act(() => result.current.handleDeleteOriginalClick());

      await waitFor(() =>
        expect(setToast).toHaveBeenCalledWith(
          expect.objectContaining({
            description: "This wallet has no identity on the 6529 Network yet.",
          })
        )
      );
    });
  });

  it("says a withdrawal refused in a block still paid its fee, in plain words", async () => {
    mockWithdrawEntry.mockRejectedValue(
      new ChainOperationError(
        "failed",
        "The 6529 Network refused this change: ENTRY_NOT_ACTIVE.",
        "ENTRY_NOT_ACTIVE"
      )
    );
    const { result } = setup();
    act(() => result.current.handleDeleteOriginalClick());

    await waitFor(() =>
      expect(result.current.deleteOriginalError).toBe(
        "The change didn't go through, and its fee was still charged. This entry is no longer in the running, so it can't be withdrawn."
      )
    );
  });
});

describe("useResubmissionDelete on 6529.io", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockChainEntriesActive = false;
  });

  it("deletes the original there after the sign-in", async () => {
    const { result, requestAuth, onSourceDropDeleted } = setup();
    expect(result.current.withdrawsOriginal).toBe(false);
    expect(result.current.replacementPending).toBe(false);

    act(() => result.current.handleDeleteOriginalClick());

    await waitFor(() => expect(onSourceDropDeleted).toHaveBeenCalled());
    expect(requestAuth).toHaveBeenCalled();
    expect(deleteDrop).toHaveBeenCalledWith({
      dropId: "original-drop",
      waveId: "wave-1",
    });
    expect(mockWithdrawEntry).not.toHaveBeenCalled();
  });
});
