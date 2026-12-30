import axios, { CanceledError, isCancel } from "axios";
import pLimit from "p-limit";
import pRetry, { AbortError } from "p-retry";
import { ApiMediaUploadMimeType } from "@/generated/models/ApiMediaUploadMimeType";
import { commonApiFetch, commonApiPost } from "@/services/api/common-api";
import {
  getContentType,
  toApiMediaUploadMimeType,
} from "@/services/uploads/mediaUploadMimeType";
import type { ApiCreateMediaUploadUrlRequest } from "@/generated/models/ApiCreateMediaUploadUrlRequest";
import type { ApiStartMultipartMediaUploadResponse } from "@/generated/models/ApiStartMultipartMediaUploadResponse";
import type { ApiUploadPartOfMultipartUploadRequest } from "@/generated/models/ApiUploadPartOfMultipartUploadRequest";
import type { ApiUploadPartOfMultipartUploadResponse } from "@/generated/models/ApiUploadPartOfMultipartUploadResponse";
import type { ApiCompleteMultipartUploadRequest } from "@/generated/models/ApiCompleteMultipartUploadRequest";
import type { ApiCompleteMultipartUploadResponse } from "@/generated/models/ApiCompleteMultipartUploadResponse";
import { ApiDropMediaStatus } from "@/generated/models/ApiDropMediaStatus";
import { ApiMediaUploadPurpose } from "@/generated/models/ApiMediaUploadPurpose";
import type { ApiAttachment } from "@/generated/models/ApiAttachment";
import type { ApiCreateAttachmentMultipartUploadRequest } from "@/generated/models/ApiCreateAttachmentMultipartUploadRequest";
import type { ApiCreateAttachmentMultipartUploadResponse } from "@/generated/models/ApiCreateAttachmentMultipartUploadResponse";
import type { ApiCompleteAttachmentMultipartUploadRequest } from "@/generated/models/ApiCompleteAttachmentMultipartUploadRequest";
import { getApiAttachmentUploadMimeType } from "@/services/uploads/attachmentUploadMimeType";
import { t } from "@/i18n/messages";
import { DEFAULT_LOCALE, type SupportedLocale } from "@/i18n/locales";
import { captureVideoPoster } from "./captureVideoPoster";
import { ImageProcessingError } from "@/services/uploads/ImageProcessingError";
import { toUploadRequestError } from "@/services/uploads/MediaUploadRefusedError";

const PART_SIZE = 5 * 1024 * 1024;
const CONCURRENCY = 5;
const RETRIES = 3;
const MIN_TIMEOUT = 1000;
const UPLOAD_ABORTED = "Upload aborted";
/**
 * The least time between the starts of two status reads. The API holds a
 * read of a processing image for up to 3 seconds and answers as soon as it is
 * ready, so the next read starts at once; an API that answers at once is
 * asked at most once a second.
 */
const MEDIA_READY_POLL_MIN_INTERVAL_MS = 1000;
/** How long to wait for an image to be processed, whether or not reads hold. */
const MEDIA_READY_TIMEOUT_MS = 120_000;
/** The longest wait for one start, part URL or status answer. */
const API_REQUEST_TIMEOUT_MS = 30_000;
/**
 * Storage assembles the parts before answering. A timeout stops the client
 * from waiting, but the server may still finish. Do not retry completion
 * automatically or treat a timeout as proof that nothing was stored.
 */
const COMPLETION_TIMEOUT_MS = 120_000;
/**
 * How long a part upload may go without sending more bytes. The caller
 * can still set a deadline for the whole upload.
 */
const PART_UPLOAD_INACTIVITY_TIMEOUT_MS = 60_000;

interface MultipartUploadEndpoints {
  start: string;
  part: string;
  complete: string;
}

interface MultipartUploadCoreParams {
  file: File;
  endpoints: MultipartUploadEndpoints;
  onProgress?: ((bytesUploaded: number) => void) | undefined;
  onCompleting?: (() => void) | undefined;
  waitForReady?: boolean | undefined;
  signal?: AbortSignal | undefined;
  locale?: SupportedLocale | undefined;
}

interface MediaMultipartUploadCoreParams extends MultipartUploadCoreParams {
  /**
   * Read by the drop-media and wave-media start endpoints. Chat media is
   * stripped of identifying metadata; decision-entry media keeps the original
   * file. Defaults to chat.
   */
  purpose?: ApiMediaUploadPurpose | undefined;
}

/**
 * Chat is the API default, so the start body names a purpose only for a
 * decision entry. Chat uploads then also work against an API that predates the
 * field.
 */
function getStartPurposeBody(
  purpose: ApiMediaUploadPurpose | undefined
): Pick<ApiCreateMediaUploadUrlRequest, "purpose"> {
  return purpose === ApiMediaUploadPurpose.DecisionEntry ? { purpose } : {};
}

export {
  getContentType,
  toApiMediaUploadMimeType,
} from "@/services/uploads/mediaUploadMimeType";

/**
 * Runs a request that must settle within `timeoutMs` of its start, or of its
 * last `restartTimer` call. A timeout rejects with `createError()` and aborts
 * the request. An abort by the caller is passed on to the request, which then
 * rejects as it would without this wrapper. The signals are linked by hand
 * because older Safari versions lack AbortSignal.any.
 */
async function withTimeout<T>(
  request: (signal: AbortSignal, restartTimer: () => boolean) => Promise<T>,
  {
    timeoutMs,
    createError,
    signal,
  }: {
    readonly timeoutMs: number;
    readonly createError: () => Error;
    readonly signal?: AbortSignal | undefined;
  }
): Promise<T> {
  const controller = new AbortController();
  const forwardAbort = () => controller.abort(signal?.reason);
  let timer: ReturnType<typeof setTimeout> | undefined;
  let settled = false;
  try {
    return await new Promise<T>((resolve, reject) => {
      const restartTimer = () => {
        // Late progress cannot restart the timer or change the byte count.
        if (settled) return false;
        clearTimeout(timer);
        timer = setTimeout(() => {
          settled = true;
          // Reject first, so the abort cannot replace this error.
          reject(createError());
          controller.abort();
        }, timeoutMs);
        return true;
      };
      signal?.addEventListener("abort", forwardAbort, { once: true });
      if (signal?.aborted) forwardAbort();
      restartTimer();
      request(controller.signal, restartTimer).then(resolve).catch(reject);
    });
  } finally {
    settled = true;
    clearTimeout(timer);
    signal?.removeEventListener("abort", forwardAbort);
  }
}

function createUploadTimeoutError(locale: SupportedLocale): Error {
  return new Error(t(locale, "drop.upload.uploadFailed"));
}

function createProcessingTimeoutError(locale: SupportedLocale): Error {
  return new ImageProcessingError(t(locale, "drop.media.processingTimedOut"));
}

/**
 * Awaits an upload start or completion request made in structured error
 * mode. The upload-limit and media-size refusals become a
 * MediaUploadRefusedError with a localized message; neither is retried,
 * because asking again right away would be refused the same way. An error
 * body that is not JSON is never shown: see toUploadRequestError.
 */
async function withUploadRefusalMessage<T>(
  request: Promise<T>,
  locale: SupportedLocale
): Promise<T> {
  try {
    return await request;
  } catch (error) {
    throw toUploadRequestError(error, locale);
  }
}

export function getApiMediaUploadMimeType(file: File): ApiMediaUploadMimeType {
  const contentType = getContentType(file);
  const apiContentType = toApiMediaUploadMimeType(contentType);

  if (!apiContentType) {
    throw new Error(`Unsupported file type for upload: ${file.name}`);
  }

  return apiContentType;
}

async function uploadMultipartParts({
  file,
  uploadId,
  key,
  contentType,
  partEndpoint,
  firstPartUploadUrl,
  onProgress,
  signal,
  locale,
}: {
  readonly file: File;
  readonly uploadId: string;
  readonly key: string;
  readonly contentType: string;
  readonly partEndpoint: string;
  /**
   * Part 1's URL from the start response, where the API gives one. Only the
   * first try of part 1 uses it; a retry asks the part endpoint, as every
   * other part does.
   */
  readonly firstPartUploadUrl?: string | undefined;
  readonly onProgress?: ((bytesUploaded: number) => void) | undefined;
  readonly signal?: AbortSignal | undefined;
  readonly locale: SupportedLocale;
}): Promise<Array<{ eTag: string; partNumber: number }>> {
  const totalParts = Math.ceil(file.size / PART_SIZE);
  const limit = pLimit(CONCURRENCY);
  let unusedFirstPartUploadUrl = firstPartUploadUrl;
  // Aborted by the caller, or once a part has failed for good: the upload
  // cannot complete then, so the other parts stop too.
  const partsController = new AbortController();
  const partsSignal = partsController.signal;
  const forwardAbort = () => partsController.abort(signal?.reason);

  const getPartUploadUrl = async (partNumber: number): Promise<string> => {
    if (partNumber === 1 && unusedFirstPartUploadUrl) {
      const url = unusedFirstPartUploadUrl;
      unusedFirstPartUploadUrl = undefined;
      return url;
    }
    const partResp = await withTimeout(
      (requestSignal) =>
        commonApiPost<
          ApiUploadPartOfMultipartUploadRequest,
          ApiUploadPartOfMultipartUploadResponse
        >({
          endpoint: partEndpoint,
          body: {
            upload_id: uploadId,
            key,
            part_no: partNumber,
          },
          signal: requestSignal,
        }),
      {
        timeoutMs: API_REQUEST_TIMEOUT_MS,
        createError: () => createUploadTimeoutError(locale),
        signal: partsSignal,
      }
    );

    const { upload_url } = partResp;
    if (!upload_url) {
      throw new Error("No upload_url returned for part " + partNumber);
    }
    return upload_url;
  };

  const partPromises: Array<Promise<{ eTag: string; partNumber: number }>> = [];

  signal?.addEventListener("abort", forwardAbort, { once: true });
  try {
    if (signal?.aborted) forwardAbort();

    for (let partNumber = 1; partNumber <= totalParts; partNumber++) {
      const startByte = (partNumber - 1) * PART_SIZE;
      const endByte = Math.min(startByte + PART_SIZE, file.size);
      let uploaded = 0;

      const uploadChunk = async (blobPart: Blob) => {
        if (partsSignal.aborted) {
          throw new AbortError(UPLOAD_ABORTED);
        }

        if (uploaded > 0) {
          // Undo the bytes counted for the previous attempt.
          onProgress?.(-uploaded);
          uploaded = 0;
        }

        try {
          const upload_url = await getPartUploadUrl(partNumber);

          const s3Resp = await withTimeout(
            (requestSignal, restartTimer) =>
              axios.put(upload_url, blobPart, {
                headers: {
                  "Content-Type": contentType,
                },
                signal: requestSignal,
                onUploadProgress: ({ loaded }) => {
                  if (requestSignal.aborted) return;
                  if (loaded > uploaded && restartTimer()) {
                    const delta = loaded - uploaded;
                    uploaded = loaded;
                    onProgress?.(delta);
                  }
                },
              }),
            {
              timeoutMs: PART_UPLOAD_INACTIVITY_TIMEOUT_MS,
              createError: () => createUploadTimeoutError(locale),
              signal: partsSignal,
            }
          );

          const eTagHeader: unknown = s3Resp.headers["etag"];
          const eTag =
            typeof eTagHeader === "string"
              ? eTagHeader.replaceAll('"', "")
              : "";
          if (eTag === "") {
            throw new Error(`No ETag returned for part ${partNumber}`);
          }

          return { eTag, partNumber };
        } catch (error: unknown) {
          if (isAbortError(error, partsSignal)) {
            throw new AbortError(
              error instanceof Error ? error : new Error(String(error))
            );
          }
          throw error;
        }
      };

      const chunkPromise = limit(async () => {
        try {
          if (partsSignal.aborted) throw new AbortError(UPLOAD_ABORTED);
          // A slice failure follows the same cancellation path as a failed PUT.
          const blobPart = file.slice(startByte, endByte);
          return await pRetry(() => uploadChunk(blobPart), {
            retries: RETRIES,
            factor: 2,
            minTimeout: MIN_TIMEOUT,
            signal: partsSignal,
          });
        } catch (error) {
          // Abort before the limiter can start the next queued part.
          partsController.abort();
          throw error;
        }
      });
      partPromises.push(chunkPromise);
    }

    return await Promise.all(partPromises);
  } finally {
    signal?.removeEventListener("abort", forwardAbort);
  }
}

const sleep = (delayMs: number, signal?: AbortSignal): Promise<void> =>
  new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new AbortError(UPLOAD_ABORTED));
      return;
    }

    const onAbort = () => {
      globalThis.clearTimeout(timeout);
      reject(new AbortError(UPLOAD_ABORTED));
    };
    const timeout = globalThis.setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, delayMs);
    signal?.addEventListener("abort", onAbort, { once: true });
  });

function isAbortError(error: unknown, signal?: AbortSignal): boolean {
  return (
    signal?.aborted === true ||
    (typeof isCancel === "function" && isCancel(error)) ||
    (typeof CanceledError === "function" && error instanceof CanceledError) ||
    (error instanceof DOMException && error.name === "AbortError")
  );
}

function getImageProcessingFailedMessage(
  response: ApiCompleteMultipartUploadResponse,
  locale: SupportedLocale
): string {
  return response.media_error ?? t(locale, "drop.media.processingFailed");
}

function assertImageProcessingDidNotFail(
  response: ApiCompleteMultipartUploadResponse,
  locale: SupportedLocale
): void {
  if (response.media_status === ApiDropMediaStatus.Failed) {
    throw new ImageProcessingError(
      getImageProcessingFailedMessage(response, locale)
    );
  }
}

type MediaStatusRead =
  | { readonly ok: true; readonly status: ApiCompleteMultipartUploadResponse }
  | { readonly ok: false; readonly error: unknown };

/**
 * One status read of at most `timeoutMs`. An abort by the caller is thrown;
 * any other failure is returned.
 */
async function readMediaStatus(
  mediaUploadId: string,
  timeoutMs: number,
  locale: SupportedLocale,
  signal?: AbortSignal
): Promise<MediaStatusRead> {
  try {
    const status = await withTimeout(
      (requestSignal) =>
        commonApiFetch<ApiCompleteMultipartUploadResponse>({
          endpoint: `drop-media/uploads/${encodeURIComponent(mediaUploadId)}`,
          signal: requestSignal,
        }),
      {
        timeoutMs,
        createError: () => createProcessingTimeoutError(locale),
        signal,
      }
    );
    return { ok: true, status };
  } catch (error) {
    if (isAbortError(error, signal)) {
      throw error;
    }
    return { ok: false, error };
  }
}

/** Space reads a second apart without sleeping past the deadline. */
async function pauseBeforeNextPoll(
  pollStartedAt: number,
  deadline: number,
  signal?: AbortSignal
): Promise<void> {
  const nextPoll = pollStartedAt + MEDIA_READY_POLL_MIN_INTERVAL_MS;
  const pauseMs = Math.min(nextPoll, deadline) - Date.now();
  if (pauseMs > 0) {
    await sleep(pauseMs, signal);
  }
}

async function waitForMediaReady(
  completionData: ApiCompleteMultipartUploadResponse,
  locale: SupportedLocale,
  signal?: AbortSignal
): Promise<ApiCompleteMultipartUploadResponse> {
  const mediaUploadId = completionData.media_upload_id;
  if (!mediaUploadId) {
    return completionData;
  }

  assertImageProcessingDidNotFail(completionData, locale);

  if (
    completionData.media_status === undefined ||
    completionData.media_status === ApiDropMediaStatus.Ready
  ) {
    return completionData;
  }

  const deadline = Date.now() + MEDIA_READY_TIMEOUT_MS;
  let lastPollError: unknown;
  while (Date.now() < deadline) {
    const pollStartedAt = Date.now();
    // Polls run one after another: each waits for the previous answer.
    // The deadline also cuts off a read that has not been answered yet.
    const read = await readMediaStatus(
      mediaUploadId,
      Math.min(API_REQUEST_TIMEOUT_MS, deadline - pollStartedAt),
      locale,
      signal
    );
    if (!read.ok) {
      lastPollError = read.error;
    } else if (read.status.media_status === ApiDropMediaStatus.Ready) {
      return read.status;
    } else {
      lastPollError = undefined;
      assertImageProcessingDidNotFail(read.status, locale);
    }
    await pauseBeforeNextPoll(pollStartedAt, deadline, signal);
  }

  if (lastPollError instanceof Error) {
    throw lastPollError;
  }
  throw createProcessingTimeoutError(locale);
}

export async function multipartUploadCore({
  file,
  endpoints,
  onProgress,
  onCompleting,
  waitForReady = false,
  signal,
  purpose,
  locale = DEFAULT_LOCALE,
}: MediaMultipartUploadCoreParams): Promise<ApiCompleteMultipartUploadResponse> {
  const contentType = getApiMediaUploadMimeType(file);

  const startData = await withUploadRefusalMessage(
    withTimeout(
      (requestSignal) =>
        commonApiPost<
          ApiCreateMediaUploadUrlRequest,
          ApiStartMultipartMediaUploadResponse
        >({
          endpoint: endpoints.start,
          body: {
            file_name: file.name,
            content_type: contentType,
            ...getStartPurposeBody(purpose),
          },
          signal: requestSignal,
          errorMode: "structured",
        }),
      {
        timeoutMs: API_REQUEST_TIMEOUT_MS,
        createError: () => createUploadTimeoutError(locale),
        signal,
      }
    ),
    locale
  );

  const { upload_id, key } = startData;
  if (!upload_id || !key) {
    throw new Error("Server did not return required upload_id or key");
  }

  const posterController = new AbortController();
  const abortPoster = () => posterController.abort();
  signal?.addEventListener("abort", abortPoster, { once: true });
  if (signal?.aborted) abortPoster();
  const poster =
    endpoints.start === "drop-media/multipart-upload" &&
    contentType.startsWith("video/")
      ? captureVideoPoster(file, posterController.signal).catch(() => undefined)
      : Promise.resolve(undefined);
  let uploadedParts: Array<{ eTag: string; partNumber: number }>;
  let videoPoster: string | undefined;
  try {
    uploadedParts = await uploadMultipartParts({
      file,
      uploadId: upload_id,
      key,
      contentType,
      partEndpoint: endpoints.part,
      firstPartUploadUrl: startData.first_part_upload_url,
      onProgress,
      signal,
      locale,
    });
    videoPoster = await poster;
  } finally {
    posterController.abort();
    signal?.removeEventListener("abort", abortPoster);
  }

  onCompleting?.();

  const completionData = await withUploadRefusalMessage(
    withTimeout(
      (requestSignal) =>
        commonApiPost<
          ApiCompleteMultipartUploadRequest,
          ApiCompleteMultipartUploadResponse
        >({
          endpoint: endpoints.complete,
          body: {
            upload_id,
            key,
            parts: uploadedParts.map((p) => ({
              part_no: p.partNumber,
              etag: p.eTag,
            })),
            ...(videoPoster ? { video_poster_base64: videoPoster } : {}),
          },
          signal: requestSignal,
          errorMode: "structured",
        }),
      {
        timeoutMs: COMPLETION_TIMEOUT_MS,
        createError: () => createUploadTimeoutError(locale),
        signal,
      }
    ),
    locale
  );

  const { media_url } = completionData;
  if (!media_url) {
    throw new Error("No final media_url returned from completion endpoint");
  }

  assertImageProcessingDidNotFail(completionData, locale);

  return waitForReady
    ? await waitForMediaReady(completionData, locale, signal)
    : completionData;
}

export async function multipartAttachmentUploadCore({
  file,
  endpoints,
  onProgress,
  signal,
  locale = DEFAULT_LOCALE,
}: MultipartUploadCoreParams): Promise<ApiAttachment> {
  const contentType = getApiAttachmentUploadMimeType(file);

  if (!contentType) {
    throw new Error(`Unsupported attachment type for upload: ${file.name}`);
  }

  const startData = await withUploadRefusalMessage(
    withTimeout(
      (requestSignal) =>
        commonApiPost<
          ApiCreateAttachmentMultipartUploadRequest,
          ApiCreateAttachmentMultipartUploadResponse
        >({
          endpoint: endpoints.start,
          body: {
            file_name: file.name,
            content_type: contentType,
          },
          signal: requestSignal,
          errorMode: "structured",
        }),
      {
        timeoutMs: API_REQUEST_TIMEOUT_MS,
        createError: () => createUploadTimeoutError(locale),
        signal,
      }
    ),
    locale
  );

  const { attachment_id, upload_id, key } = startData;
  if (!attachment_id || !upload_id || !key) {
    throw new Error(
      "Server did not return required attachment_id, upload_id, or key"
    );
  }

  const uploadedParts = await uploadMultipartParts({
    file,
    uploadId: upload_id,
    key,
    contentType,
    partEndpoint: endpoints.part,
    onProgress,
    signal,
    locale,
  });

  return await withUploadRefusalMessage(
    withTimeout(
      (requestSignal) =>
        commonApiPost<
          ApiCompleteAttachmentMultipartUploadRequest,
          ApiAttachment
        >({
          endpoint: endpoints.complete,
          body: {
            attachment_id,
            upload_id,
            key,
            parts: uploadedParts.map((p) => ({
              part_no: p.partNumber,
              etag: p.eTag,
            })),
          },
          signal: requestSignal,
          errorMode: "structured",
        }),
      {
        timeoutMs: COMPLETION_TIMEOUT_MS,
        createError: () => createUploadTimeoutError(locale),
        signal,
      }
    ),
    locale
  );
}
