"use client";

import type { useAuth } from "@/components/auth/Auth";
import { multiPartUpload } from "@/components/waves/create-wave/services/multiPartUpload";
import type { ApiDropMedia } from "@/generated/models/ApiDropMedia";
import { ApiMediaUploadPurpose } from "@/generated/models/ApiMediaUploadPurpose";
import { DEFAULT_LOCALE, type MessageLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/wave-art-submission";
import { useMutation } from "@tanstack/react-query";
import type { SubmissionPhase } from "../ui/SubmissionProgress";
import type { PhaseChangeCallbacks } from "./chainArtworkEdit";

export function useArtworkUpload({
  updatePhase,
  setUploadProgress,
  setToast,
  locale,
}: {
  readonly locale: MessageLocale;
  readonly updatePhase: (
    phase: SubmissionPhase,
    callbacks?: PhaseChangeCallbacks,
    error?: string,
    errorCode?: string | null,
    callbackError?: string
  ) => void;
  readonly setUploadProgress: (progress: number) => void;
  readonly setToast: ReturnType<typeof useAuth>["setToast"];
}) {
  return useMutation<
    ApiDropMedia, // Response type
    Error, // Error type
    {
      file: File;
      callbacks?: PhaseChangeCallbacks | undefined;
    }
  >({
    mutationFn: async ({ file, callbacks }) => {
      updatePhase("uploading", callbacks);

      // The artwork becomes a decision entry, which keeps the original file.
      return multiPartUpload({
        file,
        path: "drop",
        purpose: ApiMediaUploadPurpose.DecisionEntry,
        onProgress: setUploadProgress,
      });
    },
    onError: (error, variables) => {
      console.error("Upload error:", error);
      const reason = error.message || error.toString();
      const errorMsg = t(
        locale,
        "waves.artSubmission.upload.failedWithReason",
        {
          reason:
            reason || t(locale, "waves.artSubmission.upload.unknownError"),
        }
      );
      const callbackError = t(
        DEFAULT_LOCALE,
        "waves.artSubmission.upload.failedWithReason",
        {
          reason:
            reason ||
            t(DEFAULT_LOCALE, "waves.artSubmission.upload.unknownError"),
        }
      );
      updatePhase("error", variables.callbacks, errorMsg, null, callbackError);

      setToast({
        message: errorMsg,
        type: "error",
      });
    },
  });
}
