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
      return { upload_url: "https://s3.example/part" };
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
});

describe("image status reads", () => {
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
    fetchMock.mockImplementationOnce(
      () =>
        new Promise((resolve) =>
          setTimeout(
            () => resolve(media(ApiDropMediaStatus.Processing)),
            20_000
          )
        )
    );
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
});
