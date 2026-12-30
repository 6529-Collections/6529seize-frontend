import axios, { CanceledError } from "axios";
import { ApiDropMediaStatus } from "@/generated/models/ApiDropMediaStatus";
import { commonApiFetch, commonApiPost } from "@/services/api/common-api";
import {
  multipartAttachmentUploadCore,
  multipartUploadCore,
} from "@/services/uploads/multipartUploadCore";

jest.mock("@/services/api/common-api", () => ({
  commonApiFetch: jest.fn(),
  commonApiPost: jest.fn(),
  getStructuredApiErrorStatus: jest.fn(),
}));
jest.mock("axios", () => {
  const actual = jest.requireActual("axios");
  return {
    ...actual,
    __esModule: true,
    default: { ...actual.default, put: jest.fn() },
  };
});

const postMock = commonApiPost as jest.Mock;
const fetchMock = commonApiFetch as jest.Mock;
const putMock = axios.put as jest.Mock;

const UPLOAD_FAILED = "Error uploading file. Please try again.";
const PROCESSING_TIMED_OUT = "Image processing timed out.";
/** The first try, three retries, and their 1, 2 and 4 second pauses. */
const withRetries = (timeoutMs: number) => 4 * timeoutMs + 7_000;

const endpoints = { start: "start", part: "part", complete: "complete" };
const media = (status: ApiDropMediaStatus) => ({
  media_url: "https://cdn.example/img.jpg",
  media_upload_id: "media-1",
  media_status: status,
});

/** Never answers; rejects only when its signal is aborted, as fetch does. */
const hang = ({ signal }: { signal?: AbortSignal }) =>
  new Promise<never>((_resolve, reject) => {
    signal?.addEventListener("abort", () => reject(signal.reason), {
      once: true,
    });
  });
const hangingPut = (
  _url: string,
  _body: Blob,
  { signal }: { signal?: AbortSignal }
) =>
  new Promise<never>((_resolve, reject) => {
    signal?.addEventListener("abort", () => reject(new CanceledError()), {
      once: true,
    });
  });

function hangPostTo(hungEndpoint?: string) {
  postMock.mockImplementation(async (request) => {
    if (request.endpoint === hungEndpoint) return await hang(request);
    if (request.endpoint === endpoints.start) {
      return { upload_id: "upload-1", key: "img.jpg", attachment_id: "a-1" };
    }
    if (request.endpoint === endpoints.part) {
      return { upload_url: `https://s3.example/${request.body.part_no}` };
    }
    return media(ApiDropMediaStatus.Processing);
  });
}

const uploadMedia = (signal?: AbortSignal) =>
  multipartUploadCore({
    file: new File(["image"], "img.jpg", { type: "image/jpeg" }),
    endpoints,
    waitForReady: true,
    signal,
  });
const uploadAttachment = () =>
  multipartAttachmentUploadCore({
    file: new File(["%PDF"], "paper.pdf", { type: "application/pdf" }),
    endpoints,
  });

/** Records when and how an upload settles, without leaving it unhandled. */
function track(upload: Promise<unknown>) {
  const outcome: { settled: boolean; value?: unknown; error?: unknown } = {
    settled: false,
  };
  upload.then(
    (value) => Object.assign(outcome, { settled: true, value }),
    (error: unknown) => Object.assign(outcome, { settled: true, error })
  );
  return outcome;
}

beforeEach(() => {
  jest.useFakeTimers();
  postMock.mockReset();
  fetchMock.mockReset();
  putMock.mockReset().mockResolvedValue({ headers: { etag: '"etag"' } });
  hangPostTo();
});

afterEach(() => {
  // No request may leave its timer running once the upload has settled.
  const pendingTimers = jest.getTimerCount();
  jest.useRealTimers();
  expect(pendingTimers).toBe(0);
});

describe.each([
  ["media", uploadMedia],
  ["attachment", uploadAttachment],
])("%s requests that are never answered", (_name, upload) => {
  it.each([
    [endpoints.start, 30_000, 1],
    [endpoints.part, withRetries(30_000), 4],
    [endpoints.complete, 120_000, 1],
  ])("fails a hung %s request", async (endpoint, failsAfterMs, tries) => {
    hangPostTo(endpoint);
    const outcome = track(upload());

    await jest.advanceTimersByTimeAsync(failsAfterMs - 1);
    expect(outcome.settled).toBe(false);
    await jest.advanceTimersByTimeAsync(1);

    expect(outcome.error).toEqual(new Error(UPLOAD_FAILED));
    const requests = postMock.mock.calls
      .map(([request]) => request)
      .filter((request) => request.endpoint === endpoint);
    expect(requests).toHaveLength(tries);
    expect(requests.every(({ signal }) => signal.aborted)).toBe(true);
  });
});

describe("part transfers", () => {
  it("does not complete a part with a non-string ETag", async () => {
    putMock.mockResolvedValue({ headers: { etag: 123 } });
    const outcome = track(uploadMedia());
    await jest.advanceTimersByTimeAsync(7_000);
    expect(outcome.error).toEqual(new Error("No ETag returned for part 1"));
    expect(putMock).toHaveBeenCalledTimes(4);
    expect(postMock).not.toHaveBeenCalledWith(
      expect.objectContaining({ endpoint: endpoints.complete })
    );
  });

  it("fails after its retries when every transfer stalls", async () => {
    putMock.mockImplementation(hangingPut);
    const outcome = track(uploadMedia());

    await jest.advanceTimersByTimeAsync(withRetries(60_000) - 1);
    expect(outcome.settled).toBe(false);
    await jest.advanceTimersByTimeAsync(1);

    expect(outcome.error).toEqual(new Error(UPLOAD_FAILED));
    expect(putMock).toHaveBeenCalledTimes(4);
  });

  it("keeps a slow transfer while it progresses, and stops it once it stalls", async () => {
    putMock.mockImplementationOnce(hangingPut);
    fetchMock.mockResolvedValue(media(ApiDropMediaStatus.Ready));
    const outcome = track(uploadMedia());
    await jest.advanceTimersByTimeAsync(0);
    const { signal, onUploadProgress } = putMock.mock.calls[0]![2];

    for (let loaded = 1; loaded <= 5; loaded += 1) {
      await jest.advanceTimersByTimeAsync(59_000);
      onUploadProgress({ loaded });
    }
    await jest.advanceTimersByTimeAsync(59_999);
    expect(signal.aborted).toBe(false);
    expect(putMock).toHaveBeenCalledTimes(1);

    await jest.advanceTimersByTimeAsync(1);
    expect(signal.aborted).toBe(true);

    // The retry succeeds. A late event from the stalled try starts no timer.
    onUploadProgress({ loaded: 5 });
    await jest.advanceTimersByTimeAsync(1_000);
    expect(putMock).toHaveBeenCalledTimes(2);
    expect(outcome.value).toEqual(media(ApiDropMediaStatus.Ready));
  });

  it("ignores repeated byte counts and late progress from a failed try", async () => {
    putMock.mockImplementationOnce(hangingPut);
    const onProgress = jest.fn();
    const outcome = track(
      multipartUploadCore({
        file: new File(["image"], "img.jpg", { type: "image/jpeg" }),
        endpoints,
        onProgress,
      })
    );
    await jest.advanceTimersByTimeAsync(0);
    const { signal, onUploadProgress } = putMock.mock.calls[0]![2];
    onUploadProgress({ loaded: 2 });
    await jest.advanceTimersByTimeAsync(59_000);
    onUploadProgress({ loaded: 2 });
    onUploadProgress({ loaded: 1 });
    await jest.advanceTimersByTimeAsync(1_000);
    expect(signal.aborted).toBe(true);
    await jest.advanceTimersByTimeAsync(1_000);
    expect(outcome.value).toEqual(media(ApiDropMediaStatus.Processing));
    onUploadProgress({ loaded: 4 });
    expect(onProgress.mock.calls).toEqual([[2], [-2]]);
  });

  it("stops the other parts once one part has failed for good", async () => {
    const partError = new Error("part 1 failed");
    putMock.mockImplementation((url: string, body: Blob, config) => {
      if (url.endsWith("/1")) return Promise.reject(partError);
      // Still waiting for its first retry when part 1 fails after 7 seconds.
      if (url.endsWith("/2")) {
        return new Promise((_resolve, reject) =>
          setTimeout(() => reject(new Error("part 2 failed")), 6_500)
        );
      }
      return hangingPut(url, body, config);
    });
    // Seven parts: five start at once and two are queued.
    const file = new File(
      [new Uint8Array(6 * 5 * 1024 * 1024 + 1)],
      "img.jpg",
      {
        type: "image/jpeg",
      }
    );
    const slice = jest.spyOn(file, "slice");
    const outcome = track(multipartUploadCore({ file, endpoints }));
    const transfersOf = (partNumber: number) =>
      putMock.mock.calls.filter(([url]) => url.endsWith(`/${partNumber}`));

    await jest.advanceTimersByTimeAsync(6_999);
    expect(outcome.settled).toBe(false);
    for (const partNumber of [3, 4, 5]) {
      expect(transfersOf(partNumber)[0]![2].signal.aborted).toBe(false);
    }

    await jest.advanceTimersByTimeAsync(1);
    expect(outcome.error).toBe(partError);
    for (const partNumber of [3, 4, 5]) {
      expect(transfersOf(partNumber)[0]![2].signal.aborted).toBe(true);
    }

    await jest.advanceTimersByTimeAsync(withRetries(60_000));
    expect([1, 2, 3, 4, 5, 6, 7].map((n) => transfersOf(n).length)).toEqual([
      4, 1, 1, 1, 1, 0, 0,
    ]);
    const requestedParts = postMock.mock.calls
      .map(([request]) => request)
      .filter(({ endpoint }) => endpoint === endpoints.part)
      .map(({ body }) => body.part_no);
    expect(new Set(requestedParts)).toEqual(new Set([1, 2, 3, 4, 5]));
    expect(slice).toHaveBeenCalledTimes(5);
  });
});

describe("image status reads", () => {
  const processingAfter = (delayMs: number) => () =>
    new Promise((resolve) =>
      setTimeout(() => resolve(media(ApiDropMediaStatus.Processing)), delayMs)
    );

  it("reads again after a hung read", async () => {
    fetchMock
      .mockImplementationOnce(hang)
      .mockResolvedValueOnce(media(ApiDropMediaStatus.Ready));
    const outcome = track(uploadMedia());

    await jest.advanceTimersByTimeAsync(30_000);

    expect(outcome.value).toEqual(media(ApiDropMediaStatus.Ready));
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("ends a read that is still waiting at the two-minute deadline", async () => {
    // Answered after 20 seconds, so the hung reads start at 20, 50, 80 and
    // 110 seconds and the last one has only 10 seconds left.
    fetchMock.mockImplementationOnce(processingAfter(20_000));
    fetchMock.mockImplementation(hang);
    const outcome = track(uploadMedia());

    await jest.advanceTimersByTimeAsync(119_999);
    expect(outcome.settled).toBe(false);
    await jest.advanceTimersByTimeAsync(1);

    expect(outcome.error).toEqual(
      expect.objectContaining({
        name: "ImageProcessingError",
        message: PROCESSING_TIMED_OUT,
      })
    );
    expect(fetchMock).toHaveBeenCalledTimes(5);
  });

  it("ends the last pause at the two-minute deadline", async () => {
    fetchMock
      .mockImplementationOnce(processingAfter(1_500))
      .mockResolvedValue(media(ApiDropMediaStatus.Processing));
    const outcome = track(uploadMedia());

    await jest.advanceTimersByTimeAsync(119_999);
    expect(outcome.settled).toBe(false);
    await jest.advanceTimersByTimeAsync(1);
    expect(outcome.error).toEqual(
      expect.objectContaining({ message: PROCESSING_TIMED_OUT })
    );
  });

  it("reports the timeout, not an earlier read error, at the deadline", async () => {
    fetchMock
      .mockRejectedValueOnce(new Error("network down"))
      .mockResolvedValue(media(ApiDropMediaStatus.Processing));
    const outcome = track(uploadMedia());

    await jest.advanceTimersByTimeAsync(120_000);

    expect(outcome.error).toEqual(
      expect.objectContaining({
        name: "ImageProcessingError",
        message: PROCESSING_TIMED_OUT,
      })
    );
    expect(fetchMock).toHaveBeenCalledTimes(120);
  });
});

describe("an abort by the caller", () => {
  it.each(["start", "part", "transfer", "complete", "status"])(
    "stops the %s request at once and removes its listeners",
    async (phase) => {
      hangPostTo(phase);
      if (phase === "transfer") putMock.mockImplementation(hangingPut);
      fetchMock.mockImplementation(hang);
      const controller = new AbortController();
      const added = jest.spyOn(controller.signal, "addEventListener");
      const removed = jest.spyOn(controller.signal, "removeEventListener");
      const outcome = track(uploadMedia(controller.signal));
      await jest.advanceTimersByTimeAsync(0);
      expect(outcome.settled).toBe(false);

      controller.abort();
      await jest.advanceTimersByTimeAsync(0);

      expect(outcome.settled).toBe(true);
      expect(outcome.error).not.toEqual(new Error(UPLOAD_FAILED));
      const listeners = (spy: jest.SpyInstance) =>
        new Set(spy.mock.calls.map(([, listener]) => listener));
      expect(listeners(added).size).toBeGreaterThan(0);
      expect(listeners(removed)).toEqual(listeners(added));
    }
  );

  it("removes its listeners when a part cannot be sliced", async () => {
    const file = new File(["image"], "img.jpg", { type: "image/jpeg" });
    const sliceError = new Error("slice failed");
    jest.spyOn(file, "slice").mockImplementation(() => {
      throw sliceError;
    });
    const { signal } = new AbortController();
    const added = jest.spyOn(signal, "addEventListener");
    const removed = jest.spyOn(signal, "removeEventListener");

    await expect(multipartUploadCore({ file, endpoints, signal })).rejects.toBe(
      sliceError
    );

    const listeners = (spy: jest.SpyInstance) =>
      new Set(spy.mock.calls.map(([, listener]) => listener));
    expect(listeners(added).size).toBeGreaterThan(0);
    expect(listeners(removed)).toEqual(listeners(added));
  });
});
