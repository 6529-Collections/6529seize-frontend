"use client";

import "@/i18n/namespaces/controls-feedback";
import type { MessageLocale } from "@/i18n/locales";
import { useContext, useLayoutEffect, useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import type { ApiWave } from "@/generated/models/ApiWave";
import type { ApiUpdateWaveHubRequest } from "@/generated/models/ApiUpdateWaveHubRequest";
import { AuthContext } from "@/components/auth/Auth";
import MobileWrapperDialog from "@/components/mobile-wrapper-dialog/MobileWrapperDialog";
import MobileNavigationView from "@/components/mobile-navigation/MobileNavigationView";
import { ReactQueryWrapperContext } from "@/components/react-query-wrapper/ReactQueryWrapper";
import { getToastErrorDetails } from "@/helpers/toast.helpers";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/wave-thread";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/wave-stream-controls";
import { updateWaveHub } from "@/services/api/wave-hub-api";
import { multiPartUpload } from "../../create-wave/services/multiPartUpload";
import CreateWaveImageInput from "../../create-wave/overview/CreateWaveImageInput";
import WavePicturePreview from "./WavePicturePreview";
import { MobilePageDraft } from "@/components/mobile-navigation/MobilePageContext";
import Button from "@/components/utils/button/Button";

function getPictureUpdateErrorMessage(
  error: unknown,
  locale: MessageLocale
): string {
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === "string") return error;
  if (
    error !== null &&
    typeof error === "object" &&
    "message" in error &&
    typeof error.message === "string"
  )
    return error.message;
  if (error === undefined) return t(locale, "controlsFeedback.wave.picture");
  try {
    return JSON.stringify(error);
  } catch {
    return t(locale, "controlsFeedback.wave.picture");
  }
}

export default function WaveHeaderPictureEditModal({
  isOpen,
  wave,
  onClose,
  onAfterLeave,
  embedded = false,
  phoneSheet = false,
  initialFile = null,
}: {
  readonly isOpen: boolean;
  readonly wave: ApiWave;
  readonly onClose: () => void;
  readonly onAfterLeave?: (() => void) | undefined;
  readonly embedded?: boolean;
  readonly phoneSheet?: boolean;
  readonly initialFile?: File | null;
}) {
  const { setToast, requestAuth } = useContext(AuthContext);
  const { onWaveCreated } = useContext(ReactQueryWrapperContext);
  const locale = useBrowserLocale();

  const [selectedFile, setFile] = useState<File | null>(null);
  const file = selectedFile ?? initialFile;
  const [mutating, setMutating] = useState(false);

  const submission = useRef<AbortController | null>(null);
  useLayoutEffect(() => {
    if (!isOpen) submission.current?.abort();
    return () => submission.current?.abort();
  }, [isOpen]);

  const editPictureMutation = useMutation({
    mutationFn: async (body: ApiUpdateWaveHubRequest) =>
      await updateWaveHub(wave.id, body),
  });

  const onSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!file) return;
    submission.current?.abort();
    const controller = new AbortController();
    submission.current = controller;
    const isCurrent = () =>
      submission.current === controller && !controller.signal.aborted;
    setMutating(true);
    try {
      const { success } = await requestAuth();
      if (!isCurrent()) return;
      if (!success) {
        setToast({
          type: "error",
          message: t(locale, "auth.signIn.reconnectWallet"),
        });
        return;
      }

      let uploaded: Awaited<ReturnType<typeof multiPartUpload>>;
      try {
        uploaded = await multiPartUpload({
          file,
          path: "wave",
          signal: controller.signal,
        });
      } catch (error) {
        if (isCurrent())
          setToast({
            type: "error",
            title: t(
              locale,
              "waves.streamControls.waveHeader.pictureUpdateFailed"
            ),
            description: t(locale, "common.pleaseTryAgain"),
            details: getToastErrorDetails(error),
          });
        return;
      }
      // Back/Close can unmount this form while an upload is pending. A stale
      // upload must never overwrite a picture saved by a reopened editor.
      if (!isCurrent()) return;
      try {
        await editPictureMutation.mutateAsync({ picture: uploaded.url });
        onWaveCreated();
        if (isCurrent()) onClose();
      } catch (error) {
        if (!isCurrent()) return;
        setToast({
          type: "error",
          message: getPictureUpdateErrorMessage(error, locale),
        });
      }
    } finally {
      if (submission.current === controller) {
        submission.current = null;
        setMutating(false);
      }
    }
  };

  const form = (
    <form onSubmit={onSubmit} className="tw-px-4 sm:tw-px-6">
      {initialFile && file ? (
        <WavePicturePreview file={file} />
      ) : (
        <>
          <p className="tw-m-0 tw-text-sm tw-leading-5 tw-text-iron-400">
            {t(locale, "waves.header.pictureEditDescription")}
          </p>
          <div className="tw-mt-5">
            <CreateWaveImageInput
              imageToShow={file}
              setFile={setFile}
              allowRemove={false}
            />
          </div>
        </>
      )}

      <div className="tw-flex tw-flex-col tw-gap-2 tw-pt-5 md:tw-flex-row-reverse md:tw-justify-start">
        <Button
          disabled={!file}
          loading={mutating}
          type="submit"
          variant="action"
          size="lg"
          fullWidth
          className="md:tw-w-auto"
        >
          {t(locale, "waves.header.pictureEditSave")}
        </Button>
        {!embedded && !phoneSheet && (
          <Button
            onClick={onClose}
            variant="secondary"
            size="lg"
            fullWidth
            className="tw-hidden md:tw-inline-flex md:tw-w-auto"
          >
            {t(locale, "waves.header.pictureEditCancel")}
          </Button>
        )}
      </div>
    </form>
  );

  const guardedForm = (
    <MobilePageDraft dirty={isOpen && file !== null} busy={isOpen && mutating}>
      {form}
    </MobilePageDraft>
  );
  const title = t(locale, "waves.header.pictureEditTitle");
  const clearFile = () => {
    setFile(null);
    onAfterLeave?.();
  };

  if (embedded) return isOpen ? guardedForm : null;

  if (phoneSheet) {
    return (
      <MobileNavigationView
        isOpen={isOpen}
        title={title}
        presentation="form"
        formDragToClose
        onBack={onClose}
        onAfterLeave={clearFile}
      >
        <div className="tw-pb-4">{guardedForm}</div>
      </MobileNavigationView>
    );
  }

  return (
    <MobileWrapperDialog
      title={title}
      isOpen={isOpen}
      onClose={onClose}
      onAfterLeave={clearFile}
      tabletModal
      showHeaderCloseButton
      showScrollbar
      maxWidthClass="md:tw-max-w-xl"
      zIndexClassName="tw-z-[9999]"
      headerClassName="-tw-mt-2 tw-pb-4 md:tw-mt-0"
    >
      {guardedForm}
    </MobileWrapperDialog>
  );
}
