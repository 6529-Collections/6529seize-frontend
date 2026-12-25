import { act, renderHook, waitFor } from "@testing-library/react";
import { Activity, useState } from "react";
import { useDropFilePreparation } from "@/components/waves/create-drop-content/useDropFilePreparation";
import { multiPartUpload } from "@/components/waves/create-wave/services/multiPartUpload";
import {
  rememberPreparedDropImage,
  validateDropImageSignature,
} from "@/services/uploads/prepareDropImage";
import type { ApiDropMedia } from "@/generated/models/ApiDropMedia";
import { ApiMediaUploadPurpose } from "@/generated/models/ApiMediaUploadPurpose";
import { ImageProcessingError } from "@/services/uploads/ImageProcessingError";

jest.mock("@/components/auth/Auth", () => ({ useAuth: () => ({}) }));
jest.mock("@/services/uploads/prepareDropImage", () => ({
  validateDropImageSignature: jest.fn(() => Promise.resolve()),
  rememberPreparedDropImage: jest.fn(),
  getDropUploadOwner: () => "test-account",
}));
jest.mock("@/components/waves/create-wave/services/multiPartUpload", () => ({
  multiPartUpload: jest.fn(),
}));
const toast = jest.fn();
const image = (name: string) =>
  new File(["image"], name, { type: "image/avif" });
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: Error) => void;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}
function useComposer(
  scope: string,
  initialFiles: File[] = [],
  purpose: ApiMediaUploadPurpose = ApiMediaUploadPurpose.Chat
) {
  const [files, setFiles] = useState(initialFiles);
  const preparation = useDropFilePreparation({
    scopeKey: scope,
    purpose,
    existingFiles: files,
    disabled: false,
    setToast: toast,
    onFiles: (next) => setFiles((current) => [...current, ...next]),
  });
  return { ...preparation, files };
}
const ready = {
  url: "https://media.example/test.webp",
  mime_type: "image/webp",
};
beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(validateDropImageSignature).mockResolvedValue(undefined);
  jest.mocked(multiPartUpload).mockResolvedValue(ready);
});
it.each(["image/jpeg", "image/png", "image/gif", "image/webp", "image/avif"])(
  "keeps Send pending through %s validation, upload and processing",
  async (mimeType) => {
    const pending = deferred<ApiDropMedia>();
    jest.mocked(multiPartUpload).mockReturnValue(pending.promise);
    const extension = mimeType.split("/")[1];
    const file = new File(["image"], `still.${extension}`, { type: mimeType });
    const { result } = renderHook(() => useComposer("wave"));
    act(() => result.current.handleFileChange([file]));
    expect(result.current.isPreparingFiles).toBe(true);
    await waitFor(() => expect(multiPartUpload).toHaveBeenCalled());
    act(() => jest.mocked(multiPartUpload).mock.calls[0]![0].onProcessing?.());
    expect(result.current.preparingFiles[0]?.phase).toBe("processing");
    expect(result.current.files).toEqual([]);
    await act(async () => pending.resolve(ready));
    expect(result.current.isPreparingFiles).toBe(false);
    expect(result.current.files).toEqual([file]);
    expect(multiPartUpload).toHaveBeenCalledWith(
      expect.objectContaining({
        purpose: ApiMediaUploadPurpose.Chat,
        locale: "en-US",
        waitForReady: true,
      })
    );
    expect(rememberPreparedDropImage).toHaveBeenCalledWith(
      file,
      ready,
      "test-account",
      ApiMediaUploadPurpose.Chat
    );
  }
);
it("prepares and remembers a decision entry's file as a decision entry", async () => {
  const file = new File(["image"], "entry.jpg", { type: "image/jpeg" });
  const { result } = renderHook(() =>
    useComposer("wave", [], ApiMediaUploadPurpose.DecisionEntry)
  );
  await act(async () => result.current.handleFileChange([file]));
  expect(result.current.files).toEqual([file]);
  expect(multiPartUpload).toHaveBeenCalledWith(
    expect.objectContaining({
      file,
      path: "drop",
      purpose: ApiMediaUploadPurpose.DecisionEntry,
      waitForReady: true,
    })
  );
  expect(rememberPreparedDropImage).toHaveBeenCalledWith(
    file,
    ready,
    "test-account",
    ApiMediaUploadPurpose.DecisionEntry
  );
});
it("preserves valid selections when another file fails", async () => {
  jest
    .mocked(multiPartUpload)
    .mockResolvedValueOnce(ready)
    .mockRejectedValueOnce(
      new ImageProcessingError(
        "This image is too large to process. Reduce its dimensions and upload again."
      )
    );
  const valid = new File(["image"], "valid.png", { type: "image/png" });
  const invalid = image("corrupt.avif");
  const { result } = renderHook(() => useComposer("wave"));
  await act(async () => result.current.handleFileChange([valid, invalid]));
  expect(result.current.files).toEqual([valid]);
  expect(result.current.isPreparingFiles).toBe(false);
  expect(result.current.preparingFiles).toEqual([]);
  expect(toast).toHaveBeenCalledWith(
    expect.objectContaining({
      title: "Could not add corrupt.avif",
      description:
        "This image is too large to process. Reduce its dimensions and upload again.",
      autoClose: false,
    })
  );
});
it("reserves file-count capacity across simultaneous batches", async () => {
  const pending = deferred<ApiDropMedia>();
  jest.mocked(multiPartUpload).mockReturnValue(pending.promise);
  const existing = Array.from({ length: 7 }, (_, i) =>
    image(`existing-${i}.avif`)
  );
  const file = image("eighth.avif");
  const { result } = renderHook(() => useComposer("wave", existing));
  act(() => {
    result.current.handleFileChange([file]);
    result.current.handleFileChange([image("ninth.avif")]);
  });
  await waitFor(() => expect(multiPartUpload).toHaveBeenCalledTimes(1));
  await act(async () => pending.resolve(ready));
  expect(result.current.files).toEqual([...existing, file]);
  expect(toast).toHaveBeenCalledWith(
    expect.objectContaining({ message: expect.stringContaining("8") })
  );
});
it("aborts and discards an upload when its composer scope changes", async () => {
  const pending = deferred<ApiDropMedia>();
  jest.mocked(multiPartUpload).mockReturnValue(pending.promise);
  const { result, rerender } = renderHook(({ scope }) => useComposer(scope), {
    initialProps: { scope: "wave-one" },
  });
  act(() => result.current.handleFileChange([image("still.avif")]));
  await waitFor(() => expect(multiPartUpload).toHaveBeenCalled());
  const signal = jest.mocked(multiPartUpload).mock.calls[0]![0].signal;
  rerender({ scope: "wave-two" });
  expect(signal?.aborted).toBe(true);
  await act(async () => pending.resolve(ready));
  expect(result.current.files).toEqual([]);
  expect(result.current.isPreparingFiles).toBe(false);
  expect(rememberPreparedDropImage).not.toHaveBeenCalled();
  rerender({ scope: "wave-one" });
  expect(result.current.isPreparingFiles).toBe(false);
  expect(result.current.preparingFiles).toEqual([]);
});

it("is ready for the same file again after hiding aborts its upload", async () => {
  jest.mocked(multiPartUpload).mockImplementationOnce(
    ({ signal }) =>
      new Promise((_resolve, reject) => {
        signal?.addEventListener("abort", () => reject(signal.reason), {
          once: true,
        });
      })
  );
  let mode: "visible" | "hidden" = "visible";
  const { result, rerender } = renderHook(() => useComposer("wave"), {
    wrapper: ({ children }) => <Activity mode={mode}>{children}</Activity>,
  });
  const file = image("still.avif");
  act(() => result.current.handleFileChange([file]));
  await waitFor(() => expect(multiPartUpload).toHaveBeenCalledTimes(1));
  expect(result.current.isPreparingFiles).toBe(true);

  mode = "hidden";
  await act(async () => rerender());
  expect(jest.mocked(multiPartUpload).mock.calls[0]![0].signal?.aborted).toBe(
    true
  );
  mode = "visible";
  await act(async () => rerender());

  expect(result.current.isPreparingFiles).toBe(false);
  expect(result.current.preparingFiles).toEqual([]);
  expect(result.current.files).toEqual([]);
  expect(toast).not.toHaveBeenCalled();

  await act(async () => result.current.handleFileChange([file]));
  expect(result.current.files).toEqual([file]);
  expect(result.current.isPreparingFiles).toBe(false);
});

it("keeps a new scope's reservation when an aborted upload finishes", async () => {
  const oldUpload = deferred<ApiDropMedia>();
  const newUpload = deferred<ApiDropMedia>();
  jest
    .mocked(multiPartUpload)
    .mockReturnValueOnce(oldUpload.promise)
    .mockReturnValueOnce(newUpload.promise);
  const file = image("last-slot.avif");
  const existing = Array.from({ length: 7 }, (_, i) =>
    image(`existing-${i}.avif`)
  );
  const { result, rerender } = renderHook(
    ({ scope }) => useComposer(scope, existing),
    { initialProps: { scope: "wave-one" } }
  );
  act(() => result.current.handleFileChange([file]));
  await waitFor(() => expect(multiPartUpload).toHaveBeenCalledTimes(1));
  rerender({ scope: "wave-two" });
  act(() => result.current.handleFileChange([file]));
  await waitFor(() => expect(multiPartUpload).toHaveBeenCalledTimes(2));
  await act(async () => oldUpload.resolve(ready));
  act(() => result.current.handleFileChange([image("overflow.avif")]));
  await act(async () => newUpload.resolve(ready));
  expect(multiPartUpload).toHaveBeenCalledTimes(2);
  expect(result.current.files).toEqual([...existing, file]);
});
