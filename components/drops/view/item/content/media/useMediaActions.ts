"use client";

import {
  downloadMediaUrl,
  getDownloadFilenameFromUrl,
  triggerDirectDownload,
  type NativeFileAction,
} from "@/helpers/media-download.helpers";
import { getOpenableUrl, openUrlInNewTab } from "@/helpers/open-url.helpers";
import useCapacitor from "@/hooks/useCapacitor";
import useNativeSaveToDevice from "@/hooks/useNativeSaveToDevice";
import { useCallback, useState } from "react";

const DIRECT_OPEN_UNSUPPORTED_EXTENSIONS = new Set(["mov", "qt"]);
const DIRECT_OPEN_UNSUPPORTED_MIME_TYPES = new Set(["video/quicktime"]);

type MediaOpenLabels = {
  readonly openInBrowser?: string | undefined;
  readonly openInNewTab?: string | undefined;
};

function getUrlExtension(url: string): string | null {
  try {
    const pathname = new URL(url, globalThis.window.location.origin).pathname;
    const fileName = pathname.split("/").findLast(Boolean);
    const extension = fileName?.split(".").pop();
    return extension?.toLowerCase() ?? null;
  } catch {
    const fileName = url.split("?")[0]?.split("#")[0]?.split("/").pop();
    const extension = fileName?.split(".").pop();
    return extension?.toLowerCase() ?? null;
  }
}

function canOpenMediaInBrowser({
  mimeType,
  url,
  isCapacitor,
}: {
  readonly mimeType?: string | undefined;
  readonly url: string;
  readonly isCapacitor: boolean;
}): boolean {
  // A local blob belongs to this WebView; an external native browser cannot read it.
  if (isCapacitor && url.startsWith("blob:")) return false;
  if (mimeType) {
    const normalizedMimeType = (mimeType.split(";")[0] ?? "")
      .trim()
      .toLowerCase();
    if (DIRECT_OPEN_UNSUPPORTED_MIME_TYPES.has(normalizedMimeType)) {
      return false;
    }
  }

  const extension = getUrlExtension(url);
  return !(extension && DIRECT_OPEN_UNSUPPORTED_EXTENSIONS.has(extension));
}

export function useMediaActions({
  url,
  fallbackFileName,
  dialogTitle = "Save file",
  mimeType,
  labels,
}: {
  readonly url: string;
  readonly fallbackFileName: string;
  readonly dialogTitle?: string | undefined;
  readonly mimeType?: string | undefined;
  readonly labels?: MediaOpenLabels | undefined;
}) {
  const { isCapacitor } = useCapacitor();
  const { canSaveToDevice, saveWithFeedback } = useNativeSaveToDevice();
  const [isDownloading, setIsDownloading] = useState(false);
  const fileName = getDownloadFilenameFromUrl(url, fallbackFileName);
  const canOpen =
    getOpenableUrl(url) !== null &&
    canOpenMediaInBrowser({ mimeType, url, isCapacitor });
  let openLabel: string | undefined;

  if (canOpen) {
    openLabel = isCapacitor
      ? (labels?.openInBrowser ?? "Open in browser")
      : (labels?.openInNewTab ?? "Open in new tab");
  }

  const openMedia = useCallback(() => {
    openUrlInNewTab(url);
  }, [url]);

  const runDownload = useCallback(
    async (nativeAction: NativeFileAction) => {
      if (isDownloading) {
        return;
      }

      setIsDownloading(true);
      const request = {
        url,
        fileName,
        isCapacitor,
        dialogTitle,
        mimeType,
      };
      try {
        if (nativeAction === "save") {
          // Reports where the file went, or that saving failed, in a toast.
          await saveWithFeedback(async () => {
            const result = await downloadMediaUrl({
              ...request,
              nativeAction,
            });
            if (!result) {
              throw new Error("The file was not saved.");
            }
            return result;
          });
          return;
        }
        await downloadMediaUrl(request);
      } catch {
        if (!isCapacitor) {
          // Any failure of the in-app download lands here (the fetch, or
          // preparing and saving the file). This fallback does not use the
          // file's bytes: it decides the saved name by the file name and
          // declared type only.
          triggerDirectDownload(url, fileName, mimeType);
        }
      } finally {
        setIsDownloading(false);
      }
    },
    [
      dialogTitle,
      fileName,
      isCapacitor,
      isDownloading,
      mimeType,
      saveWithFeedback,
      url,
    ]
  );

  // Phone apps that save to the device download for real and offer Share
  // separately; elsewhere in the apps the download opens the share panel.
  const downloadMedia = useCallback(
    () => runDownload(canSaveToDevice ? "save" : "share"),
    [canSaveToDevice, runDownload]
  );
  const shareMedia = useCallback(() => runDownload("share"), [runDownload]);

  return {
    downloadMedia,
    /** Opens the share panel; only where downloads save to the device. */
    shareMedia: canSaveToDevice ? shareMedia : undefined,
    fileName,
    isDownloading,
    openMedia: canOpen ? openMedia : undefined,
    openLabel,
  };
}
