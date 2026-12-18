import { act, renderHook, waitFor } from "@testing-library/react";
import { del, get, set } from "@/lib/storage/idb-keyval";
import { getArtworkDraft } from "@/components/waves/memes/submission/hooks/artworkSubmissionDraft";
import { createInitialState } from "@/components/waves/memes/submission/hooks/artworkSubmissionFormState";
import {
  readMemesSubmissionDraft,
  useMemesSubmissionDraft,
} from "@/components/waves/memes/submission/hooks/useMemesSubmissionDraft";

jest.mock("@/lib/storage/idb-keyval", () => ({
  del: jest.fn(),
  get: jest.fn(),
  set: jest.fn(),
}));

describe("useMemesSubmissionDraft", () => {
  afterEach(() => jest.clearAllMocks());

  it("keeps a failed autosave in memory and lifts the exit warning once the next edit saves", async () => {
    const scope = { key: "test:recover-unsaved-draft", persistent: true };
    const initial = createInitialState({});
    const draft = getArtworkDraft({
      ...initial,
      acceptedAgreement: { waveId: "wave", terms: "test terms" },
      traits: { ...initial.traits, title: "First title" },
    });
    if (!draft) throw new Error("Expected a populated test draft");
    const latest = {
      ...draft,
      traits: { ...draft.traits, title: "Latest title" },
    };
    const onRemoveFailed = jest.fn();
    const canLeave = () =>
      globalThis.dispatchEvent(new Event("beforeunload", { cancelable: true }));
    jest
      .mocked(set)
      .mockRejectedValueOnce(new Error("Write failed"))
      .mockResolvedValueOnce(undefined);
    jest.useFakeTimers();
    try {
      const { result, rerender } = renderHook(
        (current) =>
          useMemesSubmissionDraft(
            scope,
            current,
            undefined,
            false,
            onRemoveFailed
          ),
        { initialProps: draft }
      );
      await act(() => jest.advanceTimersByTimeAsync(200));
      expect(set).toHaveBeenLastCalledWith(scope.key, draft);
      expect(result.current.storageFailed).toBe(true);
      await expect(readMemesSubmissionDraft(scope)).resolves.toEqual({
        draft,
        savedOnDevice: false,
      });
      expect(canLeave()).toBe(false);

      rerender(latest);
      await act(() => jest.advanceTimersByTimeAsync(200));
      expect(set).toHaveBeenLastCalledWith(scope.key, latest);
      expect(result.current.storageFailed).toBe(false);
      expect(canLeave()).toBe(true);
      jest.mocked(get).mockResolvedValueOnce(latest);
      await expect(readMemesSubmissionDraft(scope)).resolves.toEqual({
        draft: latest,
        savedOnDevice: true,
      });
    } finally {
      jest.useRealTimers();
    }
  });

  it("reports a failed delete and keeps the discarded draft hidden while cleanup retries", async () => {
    const scope = { key: "test:discard-cleanup", persistent: true };
    const markerKey = `discarded-memes-draft:${scope.key}`;
    const draft = getArtworkDraft({
      ...createInitialState({}),
      acceptedAgreement: { waveId: "wave", terms: "test terms" },
    });
    if (!draft) throw new Error("Expected a populated test draft");
    const onRemoveFailed = jest.fn();
    jest.mocked(del).mockRejectedValueOnce(new Error("Delete unavailable"));
    jest
      .mocked(set)
      .mockRejectedValueOnce(new Error("Replacement unavailable"));
    jest.mocked(del).mockResolvedValueOnce(undefined);
    jest.mocked(get).mockResolvedValue(draft);
    const { result } = renderHook(() =>
      useMemesSubmissionDraft(
        scope,
        draft,
        { draft, savedOnDevice: true, filePreview: null },
        false,
        onRemoveFailed
      )
    );
    act(() => result.current.clearDraft());
    await waitFor(() => expect(onRemoveFailed).toHaveBeenCalledTimes(1));
    expect(localStorage.getItem(markerKey)).not.toBeNull();

    await expect(readMemesSubmissionDraft(scope)).resolves.toBeNull();
    expect(del).toHaveBeenCalledTimes(2);
    expect(get).not.toHaveBeenCalled();
    await waitFor(() => expect(localStorage.getItem(markerKey)).toBeNull());
  });

  it("replaces a discarded record in IndexedDB when only deletion fails", async () => {
    const scope = { key: "test:discard-replacement", persistent: true };
    const markerKey = `discarded-memes-draft:${scope.key}`;
    const draft = getArtworkDraft({
      ...createInitialState({}),
      acceptedAgreement: { waveId: "wave", terms: "test terms" },
    });
    if (!draft) throw new Error("Expected a populated test draft");
    const onRemoveFailed = jest.fn();
    jest.mocked(del).mockRejectedValueOnce(new Error("Delete unavailable"));
    jest.mocked(set).mockResolvedValueOnce(undefined);
    const { result } = renderHook(() =>
      useMemesSubmissionDraft(
        scope,
        draft,
        { draft, savedOnDevice: true, filePreview: null },
        false,
        onRemoveFailed
      )
    );
    act(() => result.current.clearDraft());
    await waitFor(() => expect(set).toHaveBeenLastCalledWith(scope.key, null));
    await waitFor(() => expect(localStorage.getItem(markerKey)).toBeNull());
    expect(onRemoveFailed).not.toHaveBeenCalled();
  });
});
