import { act, renderHook, waitFor } from "@testing-library/react";
import { useDropForgeManualWrite } from "@/hooks/useDropForgeManualWrite";
import type { SupportedLocale } from "@/i18n/locales";
import {
  beginForgeManual,
  finishForgeManual,
} from "@/services/api/drop-forge-api";
const mockAuth = jest.fn().mockResolvedValue({ success: true });
const mockToast = jest.fn();
const mockClient = {
  invalidateQueries: jest.fn().mockResolvedValue(undefined),
  getQueryState: jest.fn(),
};
const idleLaunchQuery = {
  data: { manual_pending: false, actions: [] },
  dataUpdateCount: 1,
  dataUpdatedAt: 0,
  error: null,
  errorUpdatedAt: 0,
  fetchFailureCount: 0,
  fetchStatus: "idle",
  isInvalidated: false,
};
jest.mock("@/components/auth/Auth", () => ({
  useAuth: () => ({ requestAuth: mockAuth, setToast: mockToast }),
}));
jest.mock("@tanstack/react-query", () => ({
  useQueryClient: () => mockClient,
}));
jest.mock("@/services/api/drop-forge-api", () => ({
  ...jest.requireActual("@/services/api/drop-forge-api"),
  beginForgeManual: jest.fn(),
  finishForgeManual: jest.fn(),
}));
let mockLocale: SupportedLocale = "en-US";
jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: () => mockLocale,
}));
const key = "drop-forge-manual:creator:123";
type Props = { hash: string | undefined; error: unknown; fingerprint: string };
function setup(initialHash?: string) {
  return renderHook(
    ({ hash, error, fingerprint }: Props) =>
      useDropForgeManualWrite("creator", 123, hash, error, fingerprint),
    {
      initialProps: {
        hash: initialHash,
        error: null,
        fingerprint: "original",
      } as Props,
    }
  );
}
beforeEach(() => {
  mockLocale = "en-US";
  localStorage.clear();
  jest.clearAllMocks();
  jest.mocked(beginForgeManual).mockResolvedValue({ lease_id: "lease" });
  jest.mocked(finishForgeManual).mockResolvedValue({ lease_id: null });
  mockClient.getQueryState.mockReturnValue(idleLaunchQuery);
  mockClient.invalidateQueries.mockImplementation(async () => {
    const state = mockClient.getQueryState();
    mockClient.getQueryState.mockReturnValue({
      ...state,
      dataUpdateCount: state.dataUpdateCount + 1,
      dataUpdatedAt: Date.now(),
      error: null,
      fetchFailureCount: 0,
      isInvalidated: false,
    });
  });
});
afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});
it("opens the wallet directly for a claim without a Drop Forge launch", async () => {
  const { result } = renderHook(() =>
    useDropForgeManualWrite("creator", 123, undefined, null, {
      fingerprint: "manual",
      coordinate: false,
    })
  );
  const write = jest.fn();
  await act(async () => {
    await result.current.execute(write, "phase1");
  });
  expect(write).toHaveBeenCalledTimes(1);
  expect(mockAuth).not.toHaveBeenCalled();
  expect(beginForgeManual).not.toHaveBeenCalled();
  expect(finishForgeManual).not.toHaveBeenCalled();
  expect(localStorage.getItem(key)).toBeNull();
});

it("opens the Museum wallet write directly on a manual-only claim", async () => {
  const { result } = renderHook(() =>
    useDropForgeManualWrite("creator", 123, undefined, null, {
      fingerprint: "initial",
      coordinate: false,
    })
  );
  const write = jest.fn();
  await act(async () => {
    await result.current.execute(write, "NETWORK_MUSEUM_AIRDROP");
  });
  expect(write).toHaveBeenCalledTimes(1);
  expect(beginForgeManual).not.toHaveBeenCalled();
  expect(finishForgeManual).not.toHaveBeenCalled();
});

it("registers the new hash with the category and lease of its write, ignoring pre-existing data", async () => {
  const hook = setup("old-hash");
  const write = jest.fn();
  await act(async () => {
    await hook.result.current.execute(write, "phase1");
  });
  expect(write).toHaveBeenCalledTimes(1);
  expect(finishForgeManual).not.toHaveBeenCalled();
  expect(JSON.parse(localStorage.getItem(key)!).hash).toBeUndefined();
  hook.rerender({ hash: "new-hash", error: null, fingerprint: "original" });
  expect(hook.result.current.submitted).toMatchObject({
    hash: "new-hash",
    action: "PHASE1_AIRDROP",
  });
  await waitFor(() =>
    expect(finishForgeManual).toHaveBeenCalledWith(
      "creator",
      123,
      "lease",
      "new-hash",
      "phase1"
    )
  );
  await waitFor(() => expect(localStorage.getItem(key)).toBeNull());
  await waitFor(() => expect(hook.result.current.submitted).toBeNull());
});

it("keeps a registered hash visible until the launch refresh catches up", async () => {
  jest.useFakeTimers();
  mockClient.invalidateQueries.mockRejectedValueOnce(new Error("Unavailable"));
  const hook = setup();
  await act(async () => {
    await hook.result.current.execute(jest.fn(), "team");
  });
  await act(async () => {
    hook.rerender({ hash: "new-hash", error: null, fingerprint: "original" });
  });
  expect(mockClient.invalidateQueries).toHaveBeenCalledWith(
    expect.objectContaining({
      queryKey: ["drop-forge-launch", "creator", 123],
    }),
    { throwOnError: true }
  );
  expect(localStorage.getItem(key)).toBeNull();
  expect(hook.result.current.submitted?.hash).toBe("new-hash");

  mockClient.getQueryState.mockReturnValue({
    ...idleLaunchQuery,
    data: { manual_pending: true, actions: [] },
    error: new Error("Unavailable"),
    errorUpdatedAt: Date.now(),
    fetchFailureCount: 2,
    isInvalidated: true,
  });
  await act(async () => {
    jest.advanceTimersByTime(5000);
  });
  expect(hook.result.current.submitted?.hash).toBe("new-hash");
  expect(mockClient.invalidateQueries).toHaveBeenCalledTimes(1);
  await act(async () => {
    jest.advanceTimersByTime(15000);
  });
  expect(mockClient.invalidateQueries).toHaveBeenCalledTimes(2);
  expect(hook.result.current.submitted?.hash).toBe("new-hash");

  mockClient.getQueryState.mockReturnValue({
    ...idleLaunchQuery,
    fetchStatus: "fetching",
    data: {
      manual_pending: true,
      actions: [{ manual_transaction: { hash: "new-hash" } }],
    },
  });
  await act(async () => {
    jest.advanceTimersByTime(5000);
  });
  expect(hook.result.current.submitted).toBeNull();
  expect(mockClient.invalidateQueries).toHaveBeenCalledTimes(2);
  expect(finishForgeManual).toHaveBeenCalledTimes(1);
});

it("keeps Submitted when a pre-registration launch request finishes late without the hash", async () => {
  jest.useFakeTimers();
  mockClient.getQueryState.mockReturnValue({
    ...idleLaunchQuery,
    fetchStatus: "fetching",
  });
  let finishRefresh!: () => void;
  mockClient.invalidateQueries.mockImplementationOnce(
    () =>
      new Promise<void>((resolve) => {
        finishRefresh = resolve;
      })
  );
  const hook = setup();
  await act(async () => {
    await hook.result.current.execute(jest.fn(), "phase1");
    hook.rerender({ hash: "new-hash", error: null, fingerprint: "original" });
  });
  expect(finishForgeManual).toHaveBeenCalledTimes(1);
  expect(mockClient.invalidateQueries).not.toHaveBeenCalled();

  mockClient.getQueryState.mockReturnValue({
    ...idleLaunchQuery,
    dataUpdateCount: 2,
  });
  await act(async () => {
    jest.advanceTimersByTime(5000);
  });
  expect(hook.result.current.submitted?.hash).toBe("new-hash");
  expect(mockClient.invalidateQueries).toHaveBeenCalledTimes(1);

  mockClient.getQueryState.mockReturnValue({
    ...idleLaunchQuery,
    dataUpdateCount: 3,
  });
  await act(async () => finishRefresh());
  expect(hook.result.current.submitted).toBeNull();
});

it.each([401, 403])(
  "stops forced launch refreshes after HTTP %s",
  async (status) => {
    jest.useFakeTimers();
    const error = Object.assign(new Error("Access denied"), { status });
    mockClient.invalidateQueries.mockRejectedValueOnce(error);
    const hook = setup();
    await act(async () => {
      await hook.result.current.execute(jest.fn(), "team");
    });
    await act(async () => {
      hook.rerender({ hash: "new-hash", error: null, fingerprint: "original" });
    });
    mockClient.getQueryState.mockReturnValue({
      ...idleLaunchQuery,
      error,
      fetchFailureCount: 1,
      isInvalidated: true,
    });
    await act(async () => {
      jest.advanceTimersByTime(60_000);
    });
    expect(hook.result.current.submitted?.hash).toBe("new-hash");
    expect(mockClient.invalidateQueries).toHaveBeenCalledTimes(1);
  }
);

it("releases a changed fingerprint and never persists a late hash for its cancelled attempt", async () => {
  let resolve!: (value: { lease_id: string }) => void;
  jest.mocked(beginForgeManual).mockReturnValue(
    new Promise((done) => {
      resolve = done;
    })
  );
  const hook = setup();
  const write = jest.fn();
  let pending!: Promise<void>;
  act(() => {
    pending = hook.result.current.execute(write, "artist");
  });
  await waitFor(() => expect(beginForgeManual).toHaveBeenCalled());
  hook.rerender({ hash: undefined, error: null, fingerprint: "changed" });
  await act(async () => {
    resolve({ lease_id: "lease" });
    await pending;
  });
  expect(write).not.toHaveBeenCalled();
  expect(localStorage.getItem(key)).toBeNull();
  hook.rerender({ hash: "late-hash", error: null, fingerprint: "changed" });
  expect(localStorage.getItem(key)).toBeNull();
  expect(finishForgeManual).toHaveBeenCalledTimes(1);
});
it("keeps another tab attempt intact when an old hash arrives", async () => {
  const hook = setup();
  await act(async () => {
    await hook.result.current.execute(jest.fn(), "phase2");
  });
  const other = JSON.stringify({ attempt_id: "another", lease: "other" });
  localStorage.setItem(key, other);
  hook.rerender({ hash: "late-hash", error: null, fingerprint: "original" });
  expect(localStorage.getItem(key)).toBe(other);
  expect(finishForgeManual).not.toHaveBeenCalled();
});
it("retains legacy writes when BEGIN explicitly returns no managed lease", async () => {
  jest.mocked(beginForgeManual).mockResolvedValue({ lease_id: null });
  const hook = setup();
  const write = jest.fn();
  await act(async () => {
    await hook.result.current.execute(write, "team");
  });
  expect(write).toHaveBeenCalledTimes(1);
  hook.rerender({ hash: "hash", error: null, fingerprint: "original" });
  await waitFor(() =>
    expect(finishForgeManual).toHaveBeenCalledWith(
      "creator",
      123,
      null,
      "hash",
      "team"
    )
  );
});
it("clears a rejected wallet attempt and ignores its late data", async () => {
  const hook = setup();
  await act(async () => {
    await hook.result.current.execute(jest.fn(), "phase0");
  });
  hook.rerender({
    hash: undefined,
    error: { code: 4001 },
    fingerprint: "original",
  });
  await waitFor(() => expect(localStorage.getItem(key)).toBeNull());
  hook.rerender({ hash: "late-hash", error: null, fingerprint: "original" });
  expect(hook.result.current.submitted).toBeNull();
  expect(localStorage.getItem(key)).toBeNull();
  expect(finishForgeManual).toHaveBeenCalledTimes(1);
});
it("retains failed cancellation evidence without showing a toast after unmount", async () => {
  let reject!: (reason: Error) => void;
  jest.mocked(finishForgeManual).mockReturnValue(
    new Promise((_, fail) => {
      reject = fail;
    })
  );
  const hook = setup();
  await act(async () => {
    await hook.result.current.execute(jest.fn(), "phase0");
  });
  hook.rerender({
    hash: undefined,
    error: { code: 4001 },
    fingerprint: "original",
  });
  await waitFor(() => expect(finishForgeManual).toHaveBeenCalledTimes(1));
  const pending = localStorage.getItem(key);
  hook.unmount();
  await act(async () => {
    reject(new Error("Cancellation requires recovery"));
  });
  expect(localStorage.getItem(key)).toBe(pending);
  expect(mockToast).not.toHaveBeenCalled();
});

it("blocks before acquiring a lease or prompting the wallet when storage cannot be read", async () => {
  jest.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
    throw new Error("Storage denied");
  });
  const hook = setup();
  const write = jest.fn();
  await act(async () => {
    await expect(hook.result.current.execute(write, "phase0")).rejects.toThrow(
      "Browser storage is unavailable"
    );
  });
  expect(beginForgeManual).not.toHaveBeenCalled();
  expect(write).not.toHaveBeenCalled();
});

it("keeps a submitted hash in memory and retries the same proof if browser persistence fails", async () => {
  jest.useFakeTimers();
  const hook = setup();
  const write = jest.fn();
  await act(async () => {
    await hook.result.current.execute(write, "phase1");
  });
  const originalWrite = Storage.prototype.setItem;
  const storageWrite = jest
    .spyOn(Storage.prototype, "setItem")
    .mockImplementation(function (
      this: Storage,
      storageKey: string,
      value: string
    ) {
      if (storageKey === key && value.includes("submitted-hash"))
        throw new Error("Storage denied");
      return originalWrite.call(this, storageKey, value);
    });
  jest
    .mocked(finishForgeManual)
    .mockRejectedValueOnce(new Error("Backend unavailable"));
  await act(async () => {
    hook.rerender({
      hash: "submitted-hash",
      error: null,
      fingerprint: "original",
    });
  });
  expect(storageWrite).toHaveBeenCalledWith(
    key,
    expect.stringContaining("submitted-hash")
  );
  expect(finishForgeManual).toHaveBeenCalledWith(
    "creator",
    123,
    "lease",
    "submitted-hash",
    "phase1"
  );
  expect(finishForgeManual).toHaveBeenCalledTimes(1);
  await waitFor(() =>
    expect(mockToast).toHaveBeenCalledWith(
      expect.objectContaining({
        message: expect.stringContaining("submitted-hash"),
      })
    )
  );
  await act(async () => {
    jest.advanceTimersByTime(5000);
  });
  expect(finishForgeManual).toHaveBeenCalledTimes(2);
  expect(finishForgeManual).toHaveBeenLastCalledWith(
    "creator",
    123,
    "lease",
    "submitted-hash",
    "phase1"
  );
  expect(beginForgeManual).toHaveBeenCalledTimes(1);
  expect(write).toHaveBeenCalledTimes(1);
  expect(localStorage.getItem(key)).toBeNull();
  hook.unmount();
});

it("replaces a failed recording on the same wallet hold and stops retrying the old hash", async () => {
  jest.useFakeTimers();
  const hook = setup();
  await act(async () => {
    await hook.result.current.execute(jest.fn(), "phase0");
  });
  jest
    .mocked(finishForgeManual)
    .mockRejectedValueOnce(new Error("Hash rejected"));
  await act(async () => {
    hook.rerender({ hash: "old-hash", error: null, fingerprint: "original" });
  });
  expect(hook.result.current.recording?.failed).toBe(true);

  await act(async () => {
    await hook.result.current.recording?.replace(
      "corrected-hash",
      "PHASE0_AIRDROP"
    );
    jest.advanceTimersByTime(5000);
  });

  expect(finishForgeManual).toHaveBeenCalledTimes(2);
  expect(finishForgeManual).toHaveBeenLastCalledWith(
    "creator",
    123,
    "lease",
    "corrected-hash",
    "PHASE0_AIRDROP"
  );
  expect(beginForgeManual).toHaveBeenCalledTimes(1);
  expect(localStorage.getItem(key)).toBeNull();
  hook.unmount();
});

it.each([false, true])(
  "serializes a correction behind a retry that succeeds: %s",
  async (succeeds) => {
    jest.useFakeTimers();
    const hook = setup();
    await act(async () => {
      await hook.result.current.execute(jest.fn(), "phase0");
    });
    let finishRetry!: () => void;
    const pendingRetry = new Promise<{ lease_id: null }>((resolve, reject) => {
      finishRetry = () => {
        if (succeeds) resolve({ lease_id: null });
        else reject(new Error("Hash still rejected"));
      };
    });
    jest
      .mocked(finishForgeManual)
      .mockRejectedValueOnce(new Error("Hash rejected"))
      .mockReturnValueOnce(pendingRetry);
    await act(async () => {
      hook.rerender({ hash: "old-hash", error: null, fingerprint: "original" });
    });
    await act(async () => {
      jest.advanceTimersByTime(5000);
    });
    expect(finishForgeManual).toHaveBeenCalledTimes(2);
    expect(hook.result.current.recording).toMatchObject({
      failed: true,
      busy: true,
    });
    await act(async () => {
      const recording = hook.result.current.recording!;
      const replacement = recording.replace("corrected-hash", "PHASE0_AIRDROP");
      expect(finishForgeManual).toHaveBeenCalledTimes(2);
      finishRetry();
      await replacement;
    });
    if (succeeds) {
      expect(finishForgeManual).toHaveBeenCalledTimes(2);
      expect(mockToast).toHaveBeenCalledWith(
        expect.objectContaining({
          message: expect.stringContaining(
            "already recorded the original transaction"
          ),
        })
      );
    } else {
      expect(finishForgeManual).toHaveBeenCalledTimes(3);
      expect(finishForgeManual).toHaveBeenLastCalledWith(
        "creator",
        123,
        "lease",
        "corrected-hash",
        "PHASE0_AIRDROP"
      );
    }
    expect(beginForgeManual).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem(key)).toBeNull();
    hook.unmount();
  }
);

it("rejects a stale hash correction after the launch context changes", async () => {
  localStorage.setItem(
    key,
    JSON.stringify({ hash: "first-hash", lease: "first-lease" })
  );
  localStorage.setItem(
    "drop-forge-manual:other:123",
    JSON.stringify({ hash: "other-hash", lease: "other-lease" })
  );
  jest
    .mocked(finishForgeManual)
    .mockRejectedValueOnce(new Error("First hash rejected"))
    .mockRejectedValueOnce(new Error("Other hash rejected"));
  const hook = renderHook(
    ({ contract }) =>
      useDropForgeManualWrite(contract, 123, undefined, null, "original"),
    { initialProps: { contract: "creator" } }
  );
  await waitFor(() => expect(hook.result.current.recording?.failed).toBe(true));
  const staleRecording = hook.result.current.recording!;
  hook.rerender({ contract: "other" });
  await waitFor(() => expect(hook.result.current.recording?.failed).toBe(true));
  await expect(staleRecording.replace("first-correction")).rejects.toThrow(
    "Manual operation requires recovery"
  );
  expect(finishForgeManual).toHaveBeenCalledTimes(2);
  expect(finishForgeManual).toHaveBeenLastCalledWith(
    "other",
    123,
    "other-lease",
    "other-hash",
    undefined
  );
});

it("clears the original proof when a correction succeeds after the locale changes", async () => {
  localStorage.setItem(
    key,
    JSON.stringify({ hash: "old-hash", lease: "lease" })
  );
  let accept!: () => void;
  const pending = new Promise<{ lease_id: null }>((resolve) => {
    accept = () => resolve({ lease_id: null });
  });
  jest
    .mocked(finishForgeManual)
    .mockRejectedValueOnce(new Error("Hash rejected"))
    .mockReturnValueOnce(pending);
  const hook = setup();
  await waitFor(() => expect(hook.result.current.recording?.failed).toBe(true));
  let correction!: Promise<void>;
  act(() => {
    correction = hook.result.current.recording!.replace("corrected-hash");
  });
  mockLocale = "de-DE";
  hook.rerender({ hash: undefined, error: null, fingerprint: "original" });
  await act(async () => {
    accept();
    await correction;
  });
  expect(localStorage.getItem(key)).toBeNull();
  expect(finishForgeManual).toHaveBeenCalledTimes(2);
});

it.each(["switch away", "switch back", "remount"])(
  "clears the original recording when operators %s during a correction",
  async (navigation) => {
    localStorage.setItem(
      key,
      JSON.stringify({ hash: "old-hash", lease: "lease" })
    );
    let accept!: () => void;
    const pending = new Promise<{ lease_id: null }>((resolve) => {
      accept = () => resolve({ lease_id: null });
    });
    jest
      .mocked(finishForgeManual)
      .mockRejectedValueOnce(new Error("Hash rejected"))
      .mockReturnValueOnce(pending);
    const renderLaunch = () =>
      renderHook(
        ({ contract }) =>
          useDropForgeManualWrite(contract, 123, undefined, null, "original"),
        { initialProps: { contract: "creator" } }
      );
    const hook = renderLaunch();
    await waitFor(() =>
      expect(hook.result.current.recording?.failed).toBe(true)
    );
    let correction!: Promise<void>;
    act(() => {
      correction = hook.result.current.recording!.replace("corrected-hash");
    });
    expect(hook.result.current.recording?.busy).toBe(true);
    hook.rerender({ contract: "other" });
    if (navigation === "switch back") hook.rerender({ contract: "creator" });
    if (navigation === "remount") hook.unmount();
    const returned = navigation === "remount" ? renderLaunch() : hook;
    expect(finishForgeManual).toHaveBeenCalledTimes(2);
    await act(async () => {
      accept();
      await correction;
    });
    if (navigation === "switch away") hook.rerender({ contract: "creator" });
    expect(localStorage.getItem(key)).toBeNull();
    expect(returned.result.current.recording).toBeNull();
    expect(finishForgeManual).toHaveBeenCalledTimes(2);
  }
);

it("keeps payment evidence separate from an existing contract-write proof", async () => {
  const otherProof = JSON.stringify({
    hash: "airdrop-hash",
    lease: "airdrop-lease",
  });
  localStorage.setItem(key, otherProof);
  const hook = renderHook(() =>
    useDropForgeManualWrite("creator", 123, undefined, null, {
      fingerprint: "payment",
      storageSuffix: "pay-artist",
    })
  );
  await act(() => hook.result.current.execute(jest.fn(), "PAY_ARTIST"));
  expect(localStorage.getItem(key)).toBe(otherProof);
  expect(JSON.parse(localStorage.getItem(key + ":pay-artist")!)).toMatchObject({
    lease: "lease",
    action: "PAY_ARTIST",
  });
});
