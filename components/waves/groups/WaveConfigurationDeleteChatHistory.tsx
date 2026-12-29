"use client";

import { useAuth } from "@/components/auth/Auth";
import MobileWrapperDialog from "@/components/mobile-wrapper-dialog/MobileWrapperDialog";
import { ReactQueryWrapperContext } from "@/components/react-query-wrapper/ReactQueryWrapper";
import Button from "@/components/utils/button/Button";
import type { ApiWave } from "@/generated/models/ApiWave";
import { formatInteger } from "@/i18n/format";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useWaveMovedToChain } from "@/hooks/useWavesMovePhase";
import "@/i18n/namespaces/waves-right-panel";
import { t } from "@/i18n/messages";
import { useContext, useId, useState } from "react";
import { useWaveChatHistoryPurge } from "./useWaveChatHistoryPurge";

function DeleteChatHistory({
  waveId,
  profileId,
}: {
  readonly waveId: string;
  readonly profileId: string;
}) {
  const locale = useBrowserLocale();

  const { setToast } = useAuth();
  const { invalidateDrops } = useContext(ReactQueryWrapperContext);
  const [isOpen, setIsOpen] = useState(false);
  const { state, start } = useWaveChatHistoryPurge({
    waveId,
    profileId,
    onSettled: (completed) => {
      invalidateDrops();
      if (completed) {
        setToast({
          message: t(
            locale,
            "waves.sidebar.rightPanel.configuration.deleteChatHistory.success"
          ),
          type: "warning",
        });
        setIsOpen(false);
      }
    },
  });
  const busy = state.phase === "running";
  const paused = state.phase === "paused";
  const close = () => {
    if (!busy) setIsOpen(false);
  };

  return (
    <section className="tw-px-4 tw-py-4">
      <Button
        variant="destructiveOutline"
        size="lg"
        fullWidth
        aria-haspopup="dialog"
        onClick={() => setIsOpen(true)}
        className="!tw-whitespace-normal !tw-px-3 !tw-text-xs !tw-font-medium"
      >
        {t(
          locale,
          "waves.sidebar.rightPanel.configuration.deleteChatHistory.button"
        )}
      </Button>
      <MobileWrapperDialog
        isOpen={isOpen}
        onClose={close}
        tabletModal
        dismissible={!busy}
        title={t(
          locale,
          "waves.sidebar.rightPanel.configuration.deleteChatHistory.modalTitle"
        )}
        maxWidthClass="md:tw-max-w-lg"
      >
        <div className="tw-px-4 sm:tw-px-6">
          <p className="tw-mb-0 tw-mt-3 tw-text-sm tw-leading-6 tw-text-iron-300">
            {t(
              locale,
              "waves.sidebar.rightPanel.configuration.deleteChatHistory.modalMessage"
            )}
          </p>
          <div
            role="status"
            aria-live="polite"
            aria-atomic="true"
            className="tw-mt-4 tw-text-sm tw-leading-6 tw-text-iron-300"
          >
            {busy &&
              t(
                locale,
                "waves.sidebar.rightPanel.configuration.deleteChatHistory.progress",
                { count: formatInteger(locale, state.deletedCount) }
              )}
            {paused &&
              t(
                locale,
                state.error === null
                  ? "waves.sidebar.rightPanel.configuration.deleteChatHistory.paused"
                  : "waves.sidebar.rightPanel.configuration.deleteChatHistory.confirmedProgress",
                { count: formatInteger(locale, state.deletedCount) }
              )}
          </div>
          {state.error !== null && (
            <p
              role="alert"
              className="tw-mt-3 tw-text-sm tw-leading-6 tw-text-error"
            >
              {t(
                locale,
                "waves.sidebar.rightPanel.configuration.deleteChatHistory.errorDescription"
              )}
            </p>
          )}
          <div className="tw-mt-6 tw-flex tw-flex-col tw-gap-2 sm:tw-flex-row sm:tw-justify-end sm:tw-gap-3">
            <Button
              variant="secondary"
              size="md"
              disabled={busy}
              onClick={close}
              fullWidth
              className="sm:tw-w-auto"
            >
              {t(
                locale,
                paused
                  ? "waves.sidebar.rightPanel.configuration.deleteChatHistory.close"
                  : "waves.sidebar.rightPanel.configuration.deleteChatHistory.cancel"
              )}
            </Button>
            <Button
              variant="destructive"
              size="md"
              disabled={busy}
              loading={busy}
              onClick={start}
              fullWidth
              className="!tw-whitespace-normal sm:tw-w-auto"
            >
              {t(
                locale,
                paused
                  ? "waves.sidebar.rightPanel.configuration.deleteChatHistory.retry"
                  : "waves.sidebar.rightPanel.configuration.deleteChatHistory.confirm"
              )}
            </Button>
          </div>
        </div>
      </MobileWrapperDialog>
    </section>
  );
}

export default function WaveConfigurationDeleteChatHistory({
  wave,
}: {
  readonly wave: ApiWave;
}) {
  const { activeProfileProxy, connectedProfile } = useAuth();
  const locale = useBrowserLocale();
  // In a wave that moved, each delete is signed on its own; 6529.io can't
  // sign a whole history for someone.
  const movedToChain = useWaveMovedToChain(wave);
  const oneByOneId = useId();
  if (!connectedProfile?.id || activeProfileProxy) return null;
  if (movedToChain) {
    return (
      <section className="tw-px-4 tw-py-4">
        <Button
          variant="destructiveOutline"
          size="lg"
          fullWidth
          disabled
          aria-describedby={oneByOneId}
          className="!tw-whitespace-normal !tw-px-3 !tw-text-xs !tw-font-medium"
        >
          {t(
            locale,
            "waves.sidebar.rightPanel.configuration.deleteChatHistory.button"
          )}
        </Button>
        <p
          id={oneByOneId}
          className="tw-mb-0 tw-mt-2 tw-text-xs tw-leading-5 tw-text-iron-400"
        >
          {t(locale, "wavesMove.chatHistoryOneByOne")}
        </p>
      </section>
    );
  }
  return (
    <DeleteChatHistory
      key={`${connectedProfile.id}:${wave.id}`}
      waveId={wave.id}
      profileId={connectedProfile.id}
    />
  );
}
