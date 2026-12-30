"use client";

import { ArrowDownTrayIcon } from "@heroicons/react/24/outline";
import { useState } from "react";

import { useAuth } from "@/components/auth/authContext";
import { shareTextFileInNativeApp } from "@/helpers/capacitorBlobDownload.helpers";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import useCapacitor from "@/hooks/useCapacitor";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/xtdh-record";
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
 * The "Download my xTDH record" button: a CSV of one identity's xTDH totals,
 * every grant it made with its dates, and the xTDH on each token it holds.
 * The web saves the file; the native app opens the share sheet.
 */
export default function XtdhRecordDownload({
  identity,
  primaryAddress,
}: {
  /** The identity's handle, or its wallet when it has no handle. */
  readonly identity: string;
  readonly primaryAddress: string;
}) {
  const locale = useBrowserLocale();
  const { setToast } = useAuth();
  const { isCapacitor } = useCapacitor();
  const [isPreparing, setIsPreparing] = useState(false);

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
            text: t(locale, "xtdh.record.downloadAction"),
            dialogTitle: t(locale, "xtdh.record.downloadAction"),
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
        message: t(locale, "xtdh.record.downloadError"),
      });
    } finally {
      setIsPreparing(false);
    }
  };

  const label = isPreparing
    ? t(locale, "xtdh.record.downloadPreparing")
    : t(locale, "xtdh.record.downloadAction");

  // aria-disabled, not disabled: a disabled button would drop keyboard focus
  // while the record is made. The <output> line says it for screen readers.
  return (
    <div className="tw-min-w-0 sm:tw-max-w-64">
      <button
        type="button"
        onClick={() => void onDownload()}
        aria-disabled={isPreparing}
        className="tw-inline-flex tw-min-h-11 tw-w-full tw-items-center tw-justify-center tw-gap-2 tw-rounded-lg tw-border tw-border-solid tw-border-white/10 tw-bg-white/[0.04] tw-px-3 tw-py-1.5 tw-text-[13px] tw-font-semibold tw-leading-[18px] tw-text-iron-100 tw-transition-colors [overflow-wrap:anywhere] aria-disabled:tw-cursor-wait aria-disabled:tw-opacity-70 hover:tw-bg-white/[0.08] focus:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400 sm:tw-min-h-9 sm:tw-w-auto"
      >
        <ArrowDownTrayIcon
          aria-hidden="true"
          className="tw-size-4 tw-shrink-0 tw-text-primary-300"
        />
        {label}
      </button>
      <output className="tw-sr-only">{isPreparing ? label : ""}</output>
    </div>
  );
}
