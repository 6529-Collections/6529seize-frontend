"use client";

import { AuthContext } from "@/components/auth/Auth";
import { ReactQueryWrapperContext } from "@/components/react-query-wrapper/ReactQueryWrapper";
import type { ApiUpdateWaveHubRequest } from "@/generated/models/ApiUpdateWaveHubRequest";
import type { ApiWave } from "@/generated/models/ApiWave";
import { getToastErrorDetails } from "@/helpers/toast.helpers";
import { updateWaveHub } from "@/services/api/wave-hub-api";
import { useMutation } from "@tanstack/react-query";
import { useContext, useRef, useState } from "react";
import MobileWrapperDialog from "@/components/mobile-wrapper-dialog/MobileWrapperDialog";
import MobileNavigationView from "@/components/mobile-navigation/MobileNavigationView";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/wave-thread";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/wave-stream-controls";
import WaveHeaderNameEditInput from "./WaveHeaderNameEditInput";
import { MobilePageDraft } from "@/components/mobile-navigation/MobilePageContext";
import Button from "@/components/utils/button/Button";
import { saveWaveSettingsOnChain } from "@/components/waves/specs/saveWaveSettingsOnChain";
import { useWaveChainSettings } from "@/components/waves/specs/useWaveChainSettings";

export default function WaveHeaderNameEditModal({
  isOpen,
  wave,
  onClose,
  embedded = false,
  phoneSheet = false,
}: {
  readonly isOpen: boolean;
  readonly wave: ApiWave;
  readonly onClose: () => void;
  readonly embedded?: boolean;
  readonly phoneSheet?: boolean;
}) {
  const locale = useBrowserLocale();
  const { setToast, requestAuth } = useContext(AuthContext);
  const { onWaveCreated } = useContext(ReactQueryWrapperContext);
  const [mutating, setMutating] = useState(false);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const { onChain, save: saveOnChain } = useWaveChainSettings(wave);

  // The dialog stays mounted while closed, so the edit is held as a draft that
  // is null until the user types: the displayed name then derives from the wave
  // whenever there is no draft. A rename landing from elsewhere is picked up on
  // the next open, and Save can never submit a stale name back over it. Both
  // values are computed during render rather than mirrored in an effect.
  const [draft, setDraft] = useState<string | null>(null);
  const name = draft ?? wave.name;
  const isDisabled = mutating || name === wave.name;

  const handleClose = () => {
    setDraft(null);
    onClose();
  };

  const editNameMutation = useMutation({
    mutationFn: async (body: ApiUpdateWaveHubRequest) =>
      await updateWaveHub(wave.id, body),
    onSuccess: () => {
      onWaveCreated();
      handleClose();
    },
    onError: (error) => {
      setToast({
        type: "error",
        title: t(locale, "waves.streamControls.waveHeader.renameFailed"),
        description: t(locale, "common.pleaseTryAgain"),
        details: getToastErrorDetails(error),
      });
    },
    onSettled: () => {
      setMutating(false);
    },
  });

  const onSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setMutating(true);
    if (onChain) {
      // A moved wave's name is renamed on the 6529 Network, wallet-signed.
      const saved = await saveWaveSettingsOnChain(
        { name },
        { save: saveOnChain, setToast, locale }
      );
      setMutating(false);
      if (saved) {
        onWaveCreated();
        handleClose();
      }
      return;
    }
    const { success } = await requestAuth();
    if (!success) {
      setToast({
        type: "error",
        message: t(locale, "auth.signIn.reconnectWallet"),
      });
      setMutating(false);
      return;
    }
    const body = {
      name,
    };
    await editNameMutation.mutateAsync(body);
  };
  const form = (
    <form
      onSubmit={onSubmit}
      className="tw-flex tw-flex-col tw-px-4 sm:tw-px-6"
    >
      <WaveHeaderNameEditInput
        name={name}
        setName={setDraft}
        autoFocus
        inputRef={nameInputRef}
      />

      <div className="tw-mt-4 tw-flex tw-justify-end">
        <Button
          disabled={isDisabled}
          type="submit"
          variant="action"
          size="lg"
          fullWidth
          className="tw-relative sm:tw-w-auto"
        >
          <div style={{ visibility: mutating ? "hidden" : "visible" }}>
            {t(locale, "waves.header.nameEditSave")}
          </div>
          {mutating && (
            <svg
              aria-hidden="true"
              role="output"
              className="tw-absolute tw-inline tw-h-5 tw-w-5 tw-animate-spin tw-text-primary-400"
              viewBox="0 0 100 101"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                className="tw-text-iron-600"
                d="M100 50.5908C100 78.2051 77.6142 100.591 50 100.591C22.3858 100.591 0 78.2051 0 50.5908C0 22.9766 22.3858 0.59082 50 0.59082C77.6142 0.59082 100 22.9766 100 50.5908ZM9.08144 50.5908C9.08144 73.1895 27.4013 91.5094 50 91.5094C72.5987 91.5094 90.9186 73.1895 90.9186 50.5908C90.9186 27.9921 72.5987 9.67226 50 9.67226C27.4013 9.67226 9.08144 27.9921 9.08144 50.5908Z"
                fill="currentColor"
              ></path>
              <path
                d="M93.9676 39.0409C96.393 38.4038 97.8624 35.9116 97.0079 33.5539C95.2932 28.8227 92.871 24.3692 89.8167 20.348C85.8452 15.1192 80.8826 10.7238 75.2124 7.41289C69.5422 4.10194 63.2754 1.94025 56.7698 1.05124C51.7666 0.367541 46.6976 0.446843 41.7345 1.27873C39.2613 1.69328 37.813 4.19778 38.4501 6.62326C39.0873 9.04874 41.5694 10.4717 44.0505 10.1071C47.8511 9.54855 51.7191 9.52689 55.5402 10.0491C60.8642 10.7766 65.9928 12.5457 70.6331 15.2552C75.2735 17.9648 79.3347 21.5619 82.5849 25.841C84.9175 28.9121 86.7997 32.2913 88.1811 35.8758C89.083 38.2158 91.5421 39.6781 93.9676 39.0409Z"
                fill="currentColor"
              ></path>
            </svg>
          )}
        </Button>
      </div>
    </form>
  );

  const guardedForm = (
    <MobilePageDraft
      dirty={isOpen && name !== wave.name}
      busy={isOpen && mutating}
    >
      {form}
    </MobilePageDraft>
  );
  const title = t(locale, "waves.header.nameEditTitle");

  if (embedded) return isOpen ? guardedForm : null;

  if (phoneSheet) {
    return (
      <MobileNavigationView
        isOpen={isOpen}
        title={title}
        presentation="form"
        formDragToClose
        initialFocusRef={nameInputRef}
        onBack={handleClose}
      >
        <div className="tw-pb-4">{guardedForm}</div>
      </MobileNavigationView>
    );
  }

  return (
    <MobileWrapperDialog
      title={title}
      isOpen={isOpen}
      onClose={handleClose}
      tabletModal
      showHeaderCloseButton
      maxWidthClass="md:tw-max-w-xl"
      zIndexClassName="tw-z-[9999]"
      headerClassName="-tw-mt-2 tw-pb-4 md:tw-mt-0"
    >
      {guardedForm}
    </MobileWrapperDialog>
  );
}
