"use client";

import "@/i18n/namespaces/wave-stream-controls";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { getMessageLocale, t } from "@/i18n/messages";
import { isChainId } from "@/lib/chain-waves/ids";
import { useWaveCreationOnChain } from "@/hooks/useWavesMovePhase";
import { Spinner } from "@/components/dotLoader/DotLoader";
import { useAuth } from "@/components/auth/Auth";
import { useProfileWaveMutation } from "@/hooks/useProfileWaveMutation";
import type { ApiWave } from "@/generated/models/ApiWave";
import { areSameProfileIdentity } from "@/helpers/ProfileHelpers";
import { isPublicNonDirectMessageWave } from "@/helpers/waves/wave.helpers";
import clsx from "clsx";
import { useCallback } from "react";

export default function WaveProfileWaveAction({
  wave,
  isMobile = false,
  onSuccess,
}: {
  readonly wave: ApiWave;
  readonly isMobile?: boolean | undefined;
  readonly onSuccess?: (() => void) | undefined;
}) {
  const locale = useBrowserLocale();
  const { connectedProfile, activeProfileProxy } = useAuth();
  const { updateProfileWave, clearSelectedProfileWave, isPending } =
    useProfileWaveMutation(connectedProfile);

  const isSelectedProfileWave = connectedProfile?.profile_wave_id === wave.id;
  const onChain = useWaveCreationOnChain();
  const canManageProfileWave =
    (!onChain || (isSelectedProfileWave && isChainId(wave.id))) &&
    Boolean(connectedProfile) &&
    !activeProfileProxy &&
    areSameProfileIdentity({
      left: connectedProfile
        ? {
            id: connectedProfile.id,
            handle: connectedProfile.handle,
            primary_address: connectedProfile.primary_wallet,
          }
        : null,
      right: wave.author,
    }) &&
    isPublicNonDirectMessageWave(wave);

  const handleClick = useCallback(async () => {
    if (isPending) {
      return;
    }

    const updatedProfile = isSelectedProfileWave
      ? await clearSelectedProfileWave()
      : await updateProfileWave(wave.id);

    if (updatedProfile) {
      onSuccess?.();
    }
  }, [
    clearSelectedProfileWave,
    isPending,
    isSelectedProfileWave,
    onSuccess,
    updateProfileWave,
    wave.id,
  ]);

  if (!canManageProfileWave) {
    return null;
  }

  const buttonLabel = isSelectedProfileWave
    ? "waves.streamControls.profileWave.clear"
    : "waves.streamControls.profileWave.set";
  const pendingLabel = isSelectedProfileWave
    ? "waves.streamControls.profileWave.clearing"
    : "waves.streamControls.profileWave.saving";
  const label = isPending ? pendingLabel : buttonLabel;

  return (
    <button
      type="button"
      lang={getMessageLocale(locale, label)}
      aria-busy={isPending}
      disabled={isPending}
      onClick={async (event) => {
        event.stopPropagation();
        await handleClick();
      }}
      className={clsx(
        "tw-[overflow-wrap:anywhere] tw-flex tw-w-full tw-items-center tw-gap-2 tw-border-none tw-bg-transparent tw-text-start tw-text-iron-300 tw-transition tw-duration-200 tw-ease-out focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-400",
        isMobile
          ? "tw-min-h-12 tw-rounded-xl tw-px-4 tw-py-3 tw-text-base tw-font-semibold active:tw-bg-iron-800"
          : "tw-px-3 tw-py-1 tw-text-sm tw-leading-6 hover:tw-bg-iron-800"
      )}
      role={isMobile ? undefined : "menuitem"}
      tabIndex={isMobile ? undefined : -1}
    >
      {isPending && <Spinner dimension={14} />}
      {t(locale, label)}
    </button>
  );
}
