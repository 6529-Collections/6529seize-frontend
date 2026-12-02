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
