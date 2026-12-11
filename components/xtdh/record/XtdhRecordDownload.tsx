"use client";

import { ArrowDownTrayIcon } from "@heroicons/react/24/outline";
import { useState } from "react";

import { useAuth } from "@/components/auth/authContext";
import { shareTextFileInNativeApp } from "@/helpers/capacitorBlobDownload.helpers";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import useCapacitor from "@/hooks/useCapacitor";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/xtdh-ending";
import { isShareCancelError } from "@/utils/error";

import {
  buildXtdhRecordCsv,
  fetchXtdhRecord,
  xtdhRecordFileName,
} from "./xtdhRecord";

function saveInBrowser(fileName: string, content: string): void {
  const url = globalThis.URL.createObjectURL(
    new Blob([content], { type: "text/csv;charset=utf-8" })
  );
  try {
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName;
    link.click();
  } finally {
    globalThis.URL.revokeObjectURL(url);
  }
}

/**
 * "Download your xTDH record before then." with its button: a CSV of the
 * signed-in identity's xTDH totals, every grant it made with its dates, and
 * the xTDH on each token it holds. Nothing shows without a signed-in
 * identity.
 */
export default function XtdhRecordDownload() {
  const locale = useBrowserLocale();
  const { connectedProfile, setToast } = useAuth();
  const { isCapacitor } = useCapacitor();
  const [isPreparing, setIsPreparing] = useState(false);

  const primaryAddress = connectedProfile?.primary_wallet ?? "";
  const identity = connectedProfile?.handle ?? (primaryAddress || null);
  if (!identity) {
    return null;
  }

  const onDownload = async () => {
    if (isPreparing) {
      return;
    }
    setIsPreparing(true);
    try {
      const madeAt = new Date();
      const source = await fetchXtdhRecord(identity);
      const content = buildXtdhRecordCsv({
        identityName: identity,
        primaryAddress,
        madeAt,
        source,
      });
      const fileName = xtdhRecordFileName(identity, madeAt);
      if (isCapacitor) {
        try {
          await shareTextFileInNativeApp(content, fileName, {
            title: fileName,
            text: t(locale, "xtdh.ending.downloadAction"),
            dialogTitle: t(locale, "xtdh.ending.downloadAction"),
          });
        } catch (error) {
          // Closing the share sheet is not a failure: the record was made.
          if (isShareCancelError(error)) {
            return;
          }
          throw error;
        }
      } else {
        saveInBrowser(fileName, content);
      }
    } catch {
      setToast({
        type: "error",
        message: t(locale, "xtdh.ending.downloadError"),
      });
    } finally {
      setIsPreparing(false);
    }
  };

  return (
    <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-x-3 tw-gap-y-2 tw-pt-1">
      <p className="tw-m-0 tw-text-sm tw-leading-6 tw-text-iron-300">
        {t(locale, "xtdh.ending.downloadLine")}
      </p>
      <button
        type="button"
        onClick={() => void onDownload()}
        disabled={isPreparing}
        aria-busy={isPreparing}
        className="tw-inline-flex tw-items-center tw-gap-2 tw-rounded-lg tw-border tw-border-solid tw-border-primary-400/40 tw-bg-primary-400/10 tw-px-3 tw-py-1.5 tw-text-sm tw-font-semibold tw-text-iron-100 tw-transition tw-duration-200 tw-ease-out hover:tw-border-primary-400/70 hover:tw-bg-primary-400/20 focus:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400 disabled:tw-cursor-wait disabled:tw-opacity-70"
      >
        <ArrowDownTrayIcon aria-hidden="true" className="tw-size-4" />
        {isPreparing
          ? t(locale, "xtdh.ending.downloadPreparing")
          : t(locale, "xtdh.ending.downloadAction")}
      </button>
    </div>
  );
}
