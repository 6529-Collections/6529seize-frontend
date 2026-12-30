/**
 * Browser detection utilities
 *
 * Functions for detecting browser capabilities and compatibility.
 */

import { DEFAULT_LOCALE, type MessageLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/wave-art-submission";

/**
 * Detects the current browser name for targeted compatibility messages
 * @returns The detected browser name
 */
export const detectBrowser = (): string => {
  if (typeof window === "undefined") return "Unknown";

  const userAgent = navigator.userAgent.toLowerCase();

  if (userAgent.indexOf("firefox") > -1) {
    return "Firefox";
  }
  if (userAgent.indexOf("chrome") > -1) {
    return "Chrome";
  }
  if (userAgent.indexOf("safari") > -1) {
    return "Safari";
  }
  if (userAgent.indexOf("edge") > -1 || userAgent.indexOf("edg") > -1) {
    return "Edge";
  }
  return "Your browser";
};

/**
 * Checks if the browser supports the necessary APIs for file uploads
 * @returns Object with supported status and reason if not supported
 */
export const isBrowserSupported = (
  locale: MessageLocale = DEFAULT_LOCALE
): { supported: boolean; reason?: string | undefined } => {
  if (typeof window === "undefined") {
    return { supported: true }; // Server-side rendering
  }

  // Check for File API support
  if (!window.File || !window.FileReader || !window.FileList || !window.Blob) {
    return {
      supported: false,
      reason: t(locale, "waves.artSubmission.compatibility.fileApi"),
    };
  }

  // Check for URL.createObjectURL support
  if (
    typeof window.URL === "undefined" ||
    typeof window.URL.createObjectURL !== "function"
  ) {
    return {
      supported: false,
      reason: t(locale, "waves.artSubmission.compatibility.urlApi"),
    };
  }

  // Check for drag and drop support
  const div = document.createElement("div");
  const hasDragDrop =
    "draggable" in div || ("ondragstart" in div && "ondrop" in div);

  if (!hasDragDrop) {
    return {
      supported: true, // Still functional but with limited features
      reason: t(locale, "waves.artSubmission.compatibility.dragDrop"),
    };
  }

  return { supported: true };
};
