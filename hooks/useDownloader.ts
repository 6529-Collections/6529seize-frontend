"use client";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import type { MessageLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/download-feedback";

import {
  saveFetchedBlobToDeviceInNativeApp,
  shareFetchedBlobInNativeApp,
} from "@/helpers/capacitorBlobDownload.helpers";
import useCapacitor from "@/hooks/useCapacitor";
import useNativeSaveToDevice from "@/hooks/useNativeSaveToDevice";
import reactUseDownloader from "react-use-downloader";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

type UseDownloader = ReturnType<typeof reactUseDownloader>;
type UseDownloaderOptions = Parameters<typeof reactUseDownloader>[0];
type ErrorMessage = UseDownloader["error"];

const getHttpDownloadErrorMessage = (
  locale: MessageLocale,
  status: number
): string | null => {
  switch (status) {
    case 401:
    case 403:
      return t(locale, "downloadFeedback.forbidden");
    case 404:
      return t(locale, "downloadFeedback.unavailable");
    case 429:
      return t(locale, "downloadFeedback.limit");
    default:
      if (status >= 500) {
        return t(locale, "downloadFeedback.failed");
      }
      if (status >= 400) {
        return t(locale, "downloadFeedback.status", { status });
      }
      return null;
  }
};

const normalizeDownloadError = (
  locale: MessageLocale,
  error: ErrorMessage
): ErrorMessage => {
  if (!error) {
    return error;
  }

  const status = error.errorResponse?.status;
  if (status) {
    const message = getHttpDownloadErrorMessage(locale, status);
    if (message) {
      return { ...error, errorMessage: message };
    }
  }

  const statusMatch = error.errorMessage.match(/^\s*(\d{3})\b/);
  if (statusMatch?.[1]) {
    const message = getHttpDownloadErrorMessage(locale, Number(statusMatch[1]));
    if (message) {
      return { ...error, errorMessage: message };
    }
  }

  return error;
};

const isResponseError = (error: unknown): error is Response =>
  typeof error === "object" &&
  error !== null &&
  "status" in error &&
  "statusText" in error &&
  "headers" in error &&
  "clone" in error;

const getResponseBodyMessage = (body: unknown): unknown => {
  if (typeof body !== "object" || body === null) {
    return body;
  }

  return (
    (body as { error?: unknown; reason?: unknown }).error ??
    (body as { error?: unknown; reason?: unknown }).reason
  );
};

const getDownloadErrorMessage = async (
  locale: MessageLocale,
  error: unknown
): Promise<string> => {
  if (isResponseError(error)) {
    const response = error.clone();
    let body: unknown = null;
    try {
      const contentType = response.headers.get("Content-Type") ?? "";
      body = contentType.includes("application/json")
        ? await response.json()
        : await response.text();
    } catch {
      body = null;
    }

    const bodyMessage = getResponseBodyMessage(body);
    const statusMessage = getHttpDownloadErrorMessage(locale, error.status);
    if (statusMessage) {
      return statusMessage;
    }

    return [
      `${error.status} - ${error.statusText}`,
      typeof bodyMessage === "string" ? bodyMessage : null,
    ]
      .filter(Boolean)
      .join(": ");
  }

  if (error instanceof Error) {
    return error.name === "AbortError"
      ? t(locale, "downloadFeedback.timeout")
      : error.message;
  }

  return t(locale, "downloadFeedback.unknown");
};

const mergeDownloadHeaders = (
  optionsHeaders: HeadersInit | undefined,
  overrideHeaders: HeadersInit | undefined
): Headers => {
  const headers = new Headers(optionsHeaders);
  new Headers(overrideHeaders).forEach((value, key) => {
    headers.set(key, value);
  });
  return headers;
};

type DownloadFn = UseDownloader["download"];

type AppDownloader = UseDownloader & {
  /**
   * A phone app that saves files to the device: `download` saves the file
   * there and `share` opens the share panel. Elsewhere in the apps both
   * open the share panel.
   */
  readonly canSaveToDevice: boolean;
  /** Opens the share panel in the phone apps; on the web, `download`. */
  readonly share: DownloadFn;
};

export default function useDownloader(
  options: UseDownloaderOptions = {}
): AppDownloader {
  const locale = useBrowserLocale();
  const webDownloader = reactUseDownloader(options);
  // The same signal that labels these controls "Save or share" in the apps.
  const { isCapacitor: isNative } = useCapacitor();
  const { canSaveToDevice, saveWithFeedback } = useNativeSaveToDevice();
  const [elapsed, setElapsed] = useState(0);
  const [percentage, setPercentage] = useState(0);
  const [size, setSize] = useState(0);
  const [error, setError] = useState<ErrorMessage>(null);
  const [isInProgress, setIsInProgress] = useState(false);
  const controllerRef = useRef<AbortController | null>(null);
  const elapsedIntervalRef = useRef<number | null>(null);
  const timeoutIdRef = useRef<number | null>(null);
  const isMountedRef = useRef(false);

  const clearNativeRequest = useCallback((abort = false) => {
    if (abort) {
      controllerRef.current?.abort();
    }
    if (elapsedIntervalRef.current !== null) {
      globalThis.window.clearInterval(elapsedIntervalRef.current);
      elapsedIntervalRef.current = null;
    }
    if (timeoutIdRef.current !== null) {
      globalThis.window.clearTimeout(timeoutIdRef.current);
      timeoutIdRef.current = null;
    }
    controllerRef.current = null;
    if (isMountedRef.current) {
      setIsInProgress(false);
    }
  }, []);

  const resetNativeState = useCallback(() => {
    setElapsed(0);
    setPercentage(0);
    setSize(0);
    setError(null);
    clearNativeRequest();
  }, [clearNativeRequest]);

  const cancel = useCallback(() => {
    controllerRef.current?.abort();
  }, []);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      clearNativeRequest(true);
      isMountedRef.current = false;
    };
  }, [clearNativeRequest]);

  /** Fetches the file in the app, then hands it to `deliver`. */
  const runInNativeApp = useCallback(
    async (
      deliver: (blob: Blob, filename: string) => Promise<unknown>,
      downloadUrl: string,
      filename: string,
      timeout: number,
      overrideOptions: NonNullable<UseDownloaderOptions>
    ): Promise<null | undefined> => {
      if (isInProgress) {
        return null;
      }

      resetNativeState();
      setIsInProgress(true);
      const controller = new AbortController();
      controllerRef.current = controller;
      elapsedIntervalRef.current = globalThis.window.setInterval(() => {
        setElapsed((current) => current + 1);
      }, 1000);
      timeoutIdRef.current =
        timeout > 0
          ? globalThis.window.setTimeout(() => controller.abort(), timeout)
          : null;

      try {
        const { headers: optionsHeaders, ...restOptions } = options;
        const { headers: overrideHeaders, ...restOverrideOptions } =
          overrideOptions;
        const response = await fetch(downloadUrl, {
          method: "GET",
          ...restOptions,
          ...restOverrideOptions,
          headers: mergeDownloadHeaders(optionsHeaders, overrideHeaders),
          signal: controller.signal,
        });

        if (!response.ok) {
          setError({
            errorMessage: await getDownloadErrorMessage(locale, response),
          });
          return undefined;
        }

        const blob = await response.blob();
        setSize(blob.size);
        // Complete only once the file was handed over. A device save that
        // failed returns false and has already said so in a toast.
        const delivered = await deliver(blob, filename);
        if (delivered !== false) {
          setPercentage(100);
        }
      } catch (downloadError) {
        const errorMessage = await getDownloadErrorMessage(
          locale,
          downloadError
        );
        if (isMountedRef.current) {
          setError({ errorMessage });
        }
      } finally {
        clearNativeRequest();
      }

      return undefined;
    },
    [clearNativeRequest, isInProgress, locale, options, resetNativeState]
  );

  // Reports where the file went, or that saving failed, in a toast.
  const saveToDevice = useCallback(
    (blob: Blob, filename: string) =>
      saveWithFeedback(() =>
        saveFetchedBlobToDeviceInNativeApp(blob, filename)
      ),
    [saveWithFeedback]
  );

  const download = useCallback<DownloadFn>(
    (downloadUrl, filename, timeout = 0, overrideOptions = {}) => {
      if (!isNative) {
        return webDownloader.download(
          downloadUrl,
          filename,
          timeout,
          overrideOptions
        );
      }
      return runInNativeApp(
        canSaveToDevice ? saveToDevice : shareFetchedBlobInNativeApp,
        downloadUrl,
        filename,
        timeout,
        overrideOptions
      );
    },
    [canSaveToDevice, isNative, runInNativeApp, saveToDevice, webDownloader]
  );

  const share = useCallback<DownloadFn>(
    (downloadUrl, filename, timeout = 0, overrideOptions = {}) => {
      if (!isNative) {
        return webDownloader.download(
          downloadUrl,
          filename,
          timeout,
          overrideOptions
        );
      }
      return runInNativeApp(
        shareFetchedBlobInNativeApp,
        downloadUrl,
        filename,
        timeout,
        overrideOptions
      );
    },
    [isNative, runInNativeApp, webDownloader]
  );

  return useMemo(() => {
    if (!isNative) {
      return {
        ...webDownloader,
        error: normalizeDownloadError(locale, webDownloader.error),
        canSaveToDevice: false,
        share: webDownloader.download,
      };
    }

    return {
      elapsed,
      percentage,
      size,
      error,
      isInProgress,
      download,
      cancel,
      canSaveToDevice,
      share,
    };
  }, [
    cancel,
    canSaveToDevice,
    download,
    elapsed,
    error,
    isInProgress,
    isNative,
    locale,
    percentage,
    size,
    share,
    webDownloader,
  ]);
}
