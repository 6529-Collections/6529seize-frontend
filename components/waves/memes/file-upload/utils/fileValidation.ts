/**
 * File Validation Utilities
 *
 * Functions for validating files, checking formats, and testing compatibility.
 */

import { DEFAULT_LOCALE, type MessageLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/wave-art-submission";
import { formatUploadSize } from "./uploadSize";
import { COMPATIBILITY_CHECK_TIMEOUT_MS, FILE_SIZE_LIMIT } from "./constants";
import { getFileExtension, getBrowserSpecificMessage } from "./formatHelpers";
import type {
  FileValidationResult,
  VideoCompatibilityResult,
} from "../reducers/types";
import { SUBMISSION_IMAGE_MIME_TYPES } from "@/constants/submission-media.constants";

const GLB_HEADER_LENGTH = 12;
const GLB_MAGIC = 0x46546c67;
const GLB_VERSION = 2;

const hasValidGlbHeader = async (file: File): Promise<boolean> => {
  if (file.size < GLB_HEADER_LENGTH) return false;
  try {
    const header = new DataView(
      await file.slice(0, GLB_HEADER_LENGTH).arrayBuffer()
    );
    return (
      header.getUint32(0, true) === GLB_MAGIC &&
      header.getUint32(4, true) === GLB_VERSION &&
      header.getUint32(8, true) === file.size
    );
  } catch {
    return false;
  }
};

/**
 * Comprehensive file validation with proper typing
 * @param file File to validate
 * @returns Validation result with validity and optional error
 */
export const validateFile = async (
  file: File,
  locale: MessageLocale = DEFAULT_LOCALE
): Promise<FileValidationResult> => {
  if (!file) {
    return {
      valid: false,
      error: t(locale, "waves.artSubmission.upload.noFile"),
    };
  }

  const isImageType = SUBMISSION_IMAGE_MIME_TYPES.includes(file.type);
  const isVideoType = file.type.startsWith("video/");
  const isModelType = file.name.toLowerCase().endsWith(".glb");

  if (!isImageType && !isVideoType && !isModelType) {
    return {
      valid: false,
      error: t(locale, "waves.artSubmission.upload.unsupportedType"),
    };
  }

  if (file.size > FILE_SIZE_LIMIT) {
    return {
      valid: false,
      error: t(locale, "waves.artSubmission.upload.overLimit", {
        limit: formatUploadSize(locale, FILE_SIZE_LIMIT),
      }),
    };
  }

  if (isModelType && !(await hasValidGlbHeader(file))) {
    return {
      valid: false,
      error: t(locale, "waves.artSubmission.upload.invalidGlb"),
    };
  }

  return { valid: true };
};

/**
 * Comprehensive video compatibility test
 *
 * Checks if a video file can be previewed in the current browser environment
 * with detailed error reporting and clean resource management.
 *
 * @param file The video file to test
 * @returns Promise resolving to a compatibility result
 */
export const testVideoCompatibility = (
  file: File,
  locale: MessageLocale = DEFAULT_LOCALE
): Promise<VideoCompatibilityResult> => {
  return new Promise((resolve) => {
    // Early exit if not video (including GLB files which don't need compatibility testing)
    if (!file || !file.type.startsWith("video/")) {
      return resolve({ canPlay: true, tested: false });
    }

    // Set up a timeout for long-running tests
    let timeoutId: number | undefined = window.setTimeout(() => {
      timeoutId = undefined;
      resolve({
        canPlay: false,
        tested: true,
        errorMessage: t(
          locale,
          "waves.artSubmission.compatibility.previewTimeout"
        ),
        technicalReason: "Metadata loading timeout exceeded",
      });
    }, COMPATIBILITY_CHECK_TIMEOUT_MS);

    try {
      // Create test video element
      const video = document.createElement("video");
      const objectUrl = URL.createObjectURL(file);

      // Setup cleanup function to prevent memory leaks
      const cleanup = () => {
        if (timeoutId) {
          window.clearTimeout(timeoutId);
          timeoutId = undefined;
        }
        URL.revokeObjectURL(objectUrl);
        video.removeAttribute("src");
        video.load();
      };

      // First try with canPlayType API
      const mimeGuess =
        file.type || `video/${getFileExtension(file).toLowerCase()}`;
      const canPlayTypeResult = video.canPlayType(mimeGuess);

      // If definitely not supported, don't even try loading it
      if (canPlayTypeResult === "") {
        cleanup();
        return resolve({
          canPlay: false,
          tested: true,
          errorMessage: getBrowserSpecificMessage(file, locale),
          technicalReason: `MIME type ${mimeGuess} reported as not supported by canPlayType`,
        });
      }

      // Setup event handlers for testing actual compatibility
      video.onloadedmetadata = () => {
        cleanup();
        resolve({
          canPlay: true,
          tested: true,
          codecInfo: `${video.videoWidth}x${video.videoHeight}`,
        });
      };

      video.onerror = () => {
        const error = video.error;
        let technicalReason = "Unknown error";

        if (error) {
          // Map MediaError codes to meaningful messages
          switch (error.code) {
            case MediaError.MEDIA_ERR_ABORTED:
              technicalReason = "The user aborted the download";
              break;
            case MediaError.MEDIA_ERR_NETWORK:
              technicalReason = "A network error occurred";
              break;
            case MediaError.MEDIA_ERR_DECODE:
              technicalReason = "The media could not be decoded";
              break;
            case MediaError.MEDIA_ERR_SRC_NOT_SUPPORTED:
              technicalReason = "The media format is not supported";
              break;
            default:
              technicalReason = `Unknown error, code: ${error.code}`;
          }

          if (error.message) {
            technicalReason += `, message: ${error.message}`;
          }
        }

        cleanup();
        resolve({
          canPlay: false,
          tested: true,
          errorMessage: getBrowserSpecificMessage(file, locale),
          technicalReason,
        });
      };

      // Set source and start loading
      video.muted = true;
      video.preload = "metadata";
      video.src = objectUrl;
      video.load();
    } catch (error) {
      if (timeoutId) {
        window.clearTimeout(timeoutId);
      }
      resolve({
        canPlay: false,
        tested: true,
        errorMessage: getBrowserSpecificMessage(file, locale),
        technicalReason: error instanceof Error ? error.message : String(error),
      });
    }
  });
};
