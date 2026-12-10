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
/**
 * The least time between the starts of two status reads. The API holds a
 * read of a processing image for up to 3 seconds and answers as soon as it is
 * ready, so the next read starts at once; an API that answers at once is
 * asked at most once a second.
 */
const MEDIA_READY_POLL_MIN_INTERVAL_MS = 1000;
/** How long to wait for an image to be processed, whether or not reads hold. */
const MEDIA_READY_TIMEOUT_MS = 120_000;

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
}): Promise<Array<{ eTag: string; partNumber: number }>> {
  const totalParts = Math.ceil(file.size / PART_SIZE);
  const limit = pLimit(CONCURRENCY);
  let unusedFirstPartUploadUrl = firstPartUploadUrl;

  const getPartUploadUrl = async (partNumber: number): Promise<string> => {
    if (partNumber === 1 && unusedFirstPartUploadUrl) {
      const url = unusedFirstPartUploadUrl;
      unusedFirstPartUploadUrl = undefined;
      return url;
    }
    const partResp = await commonApiPost<
      ApiUploadPartOfMultipartUploadRequest,
      ApiUploadPartOfMultipartUploadResponse
    >({
      endpoint: partEndpoint,
      body: {
        upload_id: uploadId,
        key,
        part_no: partNumber,
      },
      ...(signal ? { signal } : {}),
    });

    const { upload_url } = partResp;
    if (!upload_url) {
      throw new Error("No upload_url returned for part " + partNumber);
    }
    return upload_url;
  };

  const partPromises: Array<Promise<{ eTag: string; partNumber: number }>> = [];
  const partProgress = new Map<number, number>();

  for (let partNumber = 1; partNumber <= totalParts; partNumber++) {
    const startByte = (partNumber - 1) * PART_SIZE;
    const endByte = Math.min(startByte + PART_SIZE, file.size);
    const blobPart = file.slice(startByte, endByte);

    const uploadChunk = async () => {
      if (signal?.aborted) {
        throw new AbortError("Upload aborted");
      }

      const previousProgress = partProgress.get(partNumber) ?? 0;
      if (previousProgress > 0 && onProgress) {
        // Remove any bytes counted from a failed prior attempt for this part
        onProgress(-previousProgress);
      }

      let lastChunkLoaded = 0;
      partProgress.set(partNumber, 0);

      try {
        const upload_url = await getPartUploadUrl(partNumber);

        const s3Resp = await axios.put(upload_url, blobPart, {
          headers: {
            "Content-Type": contentType,
          },
          ...(signal ? { signal } : {}),
          onUploadProgress: (event) => {
            if (event.loaded !== undefined && onProgress) {
              const chunkDelta = Math.max(event.loaded - lastChunkLoaded, 0);
              lastChunkLoaded = event.loaded;
              partProgress.set(partNumber, event.loaded);
              onProgress(chunkDelta);
            }
          },
        });

        const eTagHeader = s3Resp.headers["etag"];
        const eTag = eTagHeader ? eTagHeader.replaceAll('"', "") : "";
        if (!eTag) {
          throw new Error(`No ETag returned for part ${partNumber}`);
        }

        return { eTag, partNumber };
      } catch (error: unknown) {
        if (
          signal?.aborted ||
          isCancel(error) ||
          error instanceof CanceledError ||
          (error instanceof DOMException && error.name === "AbortError")
        ) {
          throw new AbortError(
            error instanceof Error ? error : new Error(String(error))
          );
        }
        throw error;
      }
    };

    const chunkPromise = limit(() =>
      pRetry(uploadChunk, {
        retries: RETRIES,
        factor: 2,
        minTimeout: MIN_TIMEOUT,
      })
    );
    partPromises.push(chunkPromise);
  }

  return await Promise.all(partPromises);
}

const sleep = (delayMs: number, signal?: AbortSignal): Promise<void> =>
  new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new AbortError("Upload aborted"));
      return;
    }

    const timeout = globalThis.setTimeout(resolve, delayMs);
    signal?.addEventListener(
      "abort",
      () => {
        globalThis.clearTimeout(timeout);
        reject(new AbortError("Upload aborted"));
      },
      { once: true }
    );
  });

function isAbortError(error: unknown): boolean {
  return (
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

/** One status read. An abort is thrown; any other failure is returned. */
async function readMediaStatus(
  mediaUploadId: string,
  signal?: AbortSignal
): Promise<MediaStatusRead> {
  try {
    const status = await commonApiFetch<ApiCompleteMultipartUploadResponse>({
      endpoint: `drop-media/uploads/${encodeURIComponent(mediaUploadId)}`,
      ...(signal ? { signal } : {}),
    });
    return { ok: true, status };
  } catch (error) {
    if (signal?.aborted || isAbortError(error)) {
      throw error;
    }
    return { ok: false, error };
  }
}

/** Waits out the rest of the least time between two poll starts. */
async function pauseBeforeNextPoll(
  pollStartedAt: number,
  signal?: AbortSignal
): Promise<void> {
  const pauseMs =
    MEDIA_READY_POLL_MIN_INTERVAL_MS - (Date.now() - pollStartedAt);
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
    const read = await readMediaStatus(mediaUploadId, signal);
    if (!read.ok) {
      lastPollError = read.error;
    } else if (read.status.media_status === ApiDropMediaStatus.Ready) {
      return read.status;
    } else {
      assertImageProcessingDidNotFail(read.status, locale);
    }
    await pauseBeforeNextPoll(pollStartedAt, signal);
  }

  if (lastPollError instanceof Error) {
    throw lastPollError;
  }
  throw new ImageProcessingError(t(locale, "drop.media.processingTimedOut"));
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
      ...(signal ? { signal } : {}),
      errorMode: "structured",
    }),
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
    });
    videoPoster = await poster;
  } finally {
    posterController.abort();
    signal?.removeEventListener("abort", abortPoster);
  }

  onCompleting?.();

  const completionData = await withUploadRefusalMessage(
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
      ...(signal ? { signal } : {}),
      errorMode: "structured",
    }),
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
    commonApiPost<
      ApiCreateAttachmentMultipartUploadRequest,
      ApiCreateAttachmentMultipartUploadResponse
    >({
      endpoint: endpoints.start,
      body: {
        file_name: file.name,
        content_type: contentType,
      },
      ...(signal ? { signal } : {}),
      errorMode: "structured",
    }),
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
  });

  return await withUploadRefusalMessage(
    commonApiPost<ApiCompleteAttachmentMultipartUploadRequest, ApiAttachment>({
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
      ...(signal ? { signal } : {}),
      errorMode: "structured",
    }),
    locale
  );
}
