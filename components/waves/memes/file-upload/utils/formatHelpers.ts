/**
 * Format Helper Utilities
 *
 * Utility functions for handling file formats, extensions, and sizes.
 */

import { DEFAULT_LOCALE, type MessageLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/wave-art-submission";
import { formatUploadSize } from "./uploadSize";
import { detectBrowser } from "./browserDetection";

/**
 * Get file extension from File object
 * @param file The file to get extension from
 * @returns Uppercase file extension
 */
export const getFileExtension = (
  file: File,
  fallback: string = "Unknown"
): string => {
  const idx = file.name.lastIndexOf(".");
  if (idx > 0 && idx < file.name.length - 1) {
    return file.name.slice(idx + 1).toUpperCase();
  }

  const mimeSubtype = file.type.split("/")[1];
  return mimeSubtype?.split(";")[0]?.toUpperCase() || fallback;
};

/**
 * Format file size to human-readable string
 * @param bytes File size in bytes
 * @returns Formatted size string (e.g., "5.25 MB")
 */
export const formatFileSize = (
  bytes: number,
  locale: MessageLocale = DEFAULT_LOCALE
): string => formatUploadSize(locale, bytes);

/**
 * Generate browser-specific feedback for different video formats
 * @param file The file to generate message for
 * @returns User-friendly message about format compatibility
 */
export const getBrowserSpecificMessage = (
  file: File,
  locale: MessageLocale = DEFAULT_LOCALE
): string => {
  const detected = detectBrowser();
  const browser =
    detected === "Your browser" || detected === "Unknown"
      ? t(locale, "waves.artSubmission.compatibility.browserName")
      : detected;
  const extension = getFileExtension(file).toLowerCase();

  switch (extension) {
    case "mov":
      return t(locale, "waves.artSubmission.compatibility.mov", { browser });
    case "mp4":
      return t(locale, "waves.artSubmission.compatibility.mp4", { browser });
    case "webm":
      if (detected === "Safari") {
        return t(locale, "waves.artSubmission.compatibility.safariWebm");
      }
      return t(locale, "waves.artSubmission.compatibility.webm");
    case "mkv":
      return t(locale, "waves.artSubmission.compatibility.mkv");
    default:
      return t(locale, "waves.artSubmission.compatibility.video", { browser });
  }
};
