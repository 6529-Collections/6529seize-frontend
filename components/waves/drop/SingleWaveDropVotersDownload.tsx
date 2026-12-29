"use client";

import { useAuth } from "@/components/auth/Auth";
import Button from "@/components/utils/button/Button";
import { apiUrl } from "@/services/api/api-endpoints";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import useCapacitor from "@/hooks/useCapacitor";
import useDownloader from "@/hooks/useDownloader";
import "@/i18n/namespaces/wave-thread";
import { t, type MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/save-to-device";
import { getAuthJwt, getStagingAuth } from "@/services/auth/auth.utils";
import { sanitizeErrorForUser } from "@/utils/error-sanitizer";
import { ArrowDownTrayIcon, ShareIcon } from "@heroicons/react/24/outline";
import { useCallback, useEffect } from "react";

const getSafeCsvFilenameId = (dropId: string): string => {
  const safeId = dropId
    .replaceAll(/[/\\:*?"<>|]/g, "_")
    .replaceAll(/\s+/g, "_")
    .slice(0, 180);

  return safeId || "drop";
};

const getVisibleLabelKey = (
  isInProgress: boolean,
  sharePanelOnly: boolean
): MessageKey => {
  if (isInProgress) {
    return "waves.voteInsights.downloading";
  }
  return sharePanelOnly
    ? "media.saveOrShare"
    : "waves.voteInsights.downloadAll";
};

const BUTTON_CLASS =
  "tw-relative tw-z-10 tw-h-8 tw-w-8 tw-p-0 tw-text-xs !tw-font-medium sm:tw-w-auto sm:tw-px-2.5";

export function SingleWaveDropVotersDownload({
  dropId,
}: {
  readonly dropId: string;
}) {
  const locale = useBrowserLocale();
  const { isCapacitor } = useCapacitor();
  const { setToast } = useAuth();
  const {
    download,
    share,
    canSaveToDevice,
    error: downloadError,
    isInProgress,
  } = useDownloader();
  // The phone apps hand the file to the system share panel, unless they save
  // to the device; those download for real and offer Share as well.
  const sharePanelOnly = isCapacitor && !canSaveToDevice;
  const downloadUrl = apiUrl(
    `/api/v2/drops/${encodeURIComponent(dropId)}/votes/download`
  );

  const buildDownloadHeaders = useCallback((): Record<string, string> => {
    const headers: Record<string, string> = {
      Accept: "text/csv",
    };
    const apiAuth = getStagingAuth();
    const walletAuth = getAuthJwt();

    if (apiAuth) {
      headers["x-6529-auth"] = apiAuth;
    }

    if (walletAuth) {
      headers["Authorization"] = `Bearer ${walletAuth}`;
    }

    return headers;
  }, []);

  useEffect(() => {
    if (!downloadError?.errorMessage) {
      return;
    }

    setToast({
      type: "error",
      title: t(locale, "waves.voteInsights.downloadError"),
      description: t(locale, "waves.voteInsights.downloadErrorDescription"),
      details: sanitizeErrorForUser(downloadError.errorMessage),
    });
  }, [downloadError, locale, setToast]);

  const runVotesAction = useCallback(
    async (action: typeof download) => {
      if (isInProgress) {
        return;
      }

      const safeId = getSafeCsvFilenameId(dropId);
      await action(downloadUrl, `drop-votes-${safeId}.csv`, undefined, {
        headers: buildDownloadHeaders(),
      });
    },
    [buildDownloadHeaders, downloadUrl, dropId, isInProgress]
  );
  const onDownloadAllVotes = useCallback(
    () => runVotesAction(download),
    [download, runVotesAction]
  );
  const onShareAllVotes = useCallback(
    () => runVotesAction(share),
    [runVotesAction, share]
  );

  const downloadButton = (
    <Button
      type="button"
      onClick={onDownloadAllVotes}
      loading={isInProgress}
      variant="tertiary"
      size={null}
      aria-label={
        sharePanelOnly
          ? t(locale, "waves.voteInsights.saveOrShareAllVoters")
          : t(locale, "waves.voteInsights.downloadAllVoters")
      }
      className={BUTTON_CLASS}
    >
      <span className="tw-hidden sm:tw-inline">
        {t(locale, getVisibleLabelKey(isInProgress, sharePanelOnly))}
      </span>
      {!isInProgress && (
        <ArrowDownTrayIcon className="tw-size-4 sm:tw-hidden" />
      )}
    </Button>
  );

  if (!canSaveToDevice) {
    return downloadButton;
  }

  return (
    <>
      {downloadButton}
      <Button
        type="button"
        onClick={onShareAllVotes}
        disabled={isInProgress}
        variant="tertiary"
        size={null}
        aria-label={t(locale, "saveToDevice.shareAllVoters")}
        className={BUTTON_CLASS}
      >
        <span className="tw-hidden sm:tw-inline">
          {t(locale, "saveToDevice.share")}
        </span>
        <ShareIcon className="tw-size-4 sm:tw-hidden" aria-hidden="true" />
      </Button>
    </>
  );
}
