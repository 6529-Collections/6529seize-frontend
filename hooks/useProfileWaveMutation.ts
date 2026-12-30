"use client";

import type { ApiWave } from "@/generated/models/ApiWave";
import type { ApiWaveCuration } from "@/generated/models/ApiWaveCuration";
import { getWaveQueryKey } from "@/services/api/wave-query";
import { getWaveCurationsQueryKey } from "@/hooks/waves/useWaveCurations";
import { isChainId } from "@/lib/chain-waves/ids";
import { useAuth } from "@/components/auth/Auth";
import { ReactQueryWrapperContext } from "@/components/react-query-wrapper/ReactQueryWrapper";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import {
  type ApiProfileWaveResponse,
  clearProfileWave,
  getProfileWave,
  setProfileWave,
} from "@/services/api/profile-wave-api";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useContext, useState, useLayoutEffect, useRef } from "react";
import { getToastErrorDetails } from "@/helpers/toast.helpers";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/profile-curation";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/profile-display";
import {
  getProfileWaveIdentity,
  setProfileWaveQueryData,
} from "./useProfileWave";

type ProfileWaveAction =
  | {
      readonly type: "set";
      readonly expected?: ApiProfileWaveResponse | undefined;
      readonly assertCurrent?: (() => void) | undefined;
      readonly waveId: string;
      readonly profileCurationId?: string | null | undefined;
      readonly suppressSuccessToast?: boolean | undefined;
    }
  | {
      readonly type: "clear";
      readonly suppressSuccessToast?: boolean | undefined;
    };

export function useProfileWaveMutation(profile: ApiIdentity | null) {
  const queryClient = useQueryClient();
  const locale = useBrowserLocale();
  const { requestAuth, setToast, connectedProfile, activeProfileProxy } =
    useAuth();
  const [replacement, setReplacement] = useState<string | null>(null);
  const [preparing, setPreparing] = useState(false);
  const checking = useRef(false);
  const answer = useRef<((confirmed: boolean) => void) | null>(null);
  const owner = useRef<string | null>(null);
  useLayoutEffect(() => {
    owner.current = activeProfileProxy ? null : (connectedProfile?.id ?? null);
    return () => {
      owner.current = null;
      answer.current?.(false);
      answer.current = null;
    };
  }, [connectedProfile?.id, activeProfileProxy]);
  const unavailableName = (id: string) =>
    t(locale, "profileCuration.setup.unavailableName", {
      ending: id.slice(-6),
    });
  const askReplacement = (message: string) =>
    new Promise<boolean>((resolve) => {
      answer.current = resolve;
      setReplacement(message);
    });
  const answerReplacement = (confirmed: boolean) => {
    answer.current?.(confirmed);
  };
  const { onProfileEdit } = useContext(ReactQueryWrapperContext);

  const mutation = useMutation({
    mutationFn: async (action: ProfileWaveAction) => {
      const identity = getProfileWaveIdentity(profile);
      if (identity.length === 0) {
        throw new Error("Unable to determine the profile identity.");
      }

      if (action.type === "set") {
        action.assertCurrent?.();
        return await setProfileWave({
          identity,
          expected: action.expected,
          waveId: action.waveId,
          profileCurationId: action.profileCurationId,
        });
      }

      return await clearProfileWave({ identity });
    },
    onSuccess: (updatedProfile, action) => {
      onProfileEdit({
        profile: updatedProfile,
        previousProfile: profile,
      });
      const profileWaveData: ApiProfileWaveResponse = {
        profile_wave_id:
          action.type === "set"
            ? action.waveId
            : updatedProfile.profile_wave_id,
        profile_curation_id:
          action.type === "set" ? (action.profileCurationId ?? null) : null,
      };
      setProfileWaveQueryData(
        queryClient,
        [profile, updatedProfile],
        profileWaveData
      );
      if (!action.suppressSuccessToast) {
        setToast({
          message:
            action.type === "set"
              ? t(locale, "profileCuration.toast.updated")
              : t(locale, "profileCuration.toast.disconnected"),
          type: "success",
        });
      }
    },
    onError: (error: unknown, action) => {
      const fallbackMessage =
        action.type === "set"
          ? t(locale, "profileCuration.toast.updateFailed")
          : t(locale, "profileCuration.toast.disconnectFailed");
      setToast({
        type: "error",
        title:
          action.type === "set"
            ? t(locale, "profileCuration.toast.updateTitle")
            : t(locale, "profileCuration.toast.disconnectTitle"),
        description: t(locale, "profileDisplay.tryAgainMessage"),
        details: getToastErrorDetails(error, fallbackMessage),
      });
    },
  });

  const ensureAuthenticated = async (): Promise<boolean> => {
    const { success } = await requestAuth();
    return success;
  };

  const prepareProfileWave = async (
    target: string
  ): Promise<ApiProfileWaveResponse | null> => {
    if (checking.current || !profile?.id || owner.current !== profile.id)
      return null;
    checking.current = true;
    setPreparing(true);
    try {
      const expected = await getProfileWave({
        identity: getProfileWaveIdentity(profile),
      });
      if (owner.current !== profile.id) return null;
      const { profile_wave_id: wave, profile_curation_id: curation } = expected;
      if (!wave || wave === target) return expected;
      const name =
        queryClient.getQueryData<ApiWave>(getWaveQueryKey(wave))?.name ??
        unavailableName(wave);
      const previous = queryClient
        .getQueryData<ApiWaveCuration[]>(getWaveCurationsQueryKey(wave))
        ?.find((item) => item.id === curation);
      const message = curation
        ? t(locale, "profileCuration.replaceDialog.message", {
            wave: name,
            curation: previous?.name ?? unavailableName(curation),
          })
        : t(locale, "profileCuration.replaceDialog.messageWave", {
            wave: name,
          });
      const confirmed = await askReplacement(message);
      return confirmed && owner.current === profile.id ? expected : null;
    } catch {
      setToast({
        type: "error",
        message: t(locale, "profileCuration.toast.updateFailed"),
      });
      return null;
    } finally {
      answer.current = null;
      checking.current = false;
      setPreparing(false);
      setReplacement(null);
    }
  };

  const runProfileWaveMutation = async (
    action: ProfileWaveAction
  ): Promise<ApiIdentity | null> => {
    if (!(await ensureAuthenticated())) {
      return null;
    }

    try {
      if (action.type === "set" && isChainId(action.waveId)) {
        const expected =
          action.expected ?? (await prepareProfileWave(action.waveId));
        if (!expected) return null;
        const assertCurrent = () => {
          if (!profile?.id || owner.current !== profile.id)
            throw new Error("Profile changed");
        };
        return await mutation.mutateAsync({
          ...action,
          expected,
          assertCurrent,
        });
      }
      return await mutation.mutateAsync(action);
    } catch {
      return null;
    }
  };

  const updateProfileWave = async (
    waveId: string,
    profileCurationId?: string | null,
    options?: {
      readonly expected?: ApiProfileWaveResponse | undefined;
      readonly suppressSuccessToast?: boolean | undefined;
    }
  ) =>
    await runProfileWaveMutation({
      type: "set",
      expected: options?.expected,
      waveId,
      profileCurationId,
      suppressSuccessToast: options?.suppressSuccessToast,
    });

  const updateProfileWaveOrThrow = async (
    waveId: string,
    profileCurationId?: string | null,
    options?: {
      readonly suppressSuccessToast?: boolean | undefined;
      readonly expected?: ApiProfileWaveResponse | undefined;
      readonly assertCurrent?: (() => void) | undefined;
    }
  ): Promise<ApiIdentity> => {
    if (!(await ensureAuthenticated())) {
      throw new Error("Authentication was cancelled.");
    }

    return await mutation.mutateAsync({
      type: "set",
      expected: options?.expected,
      assertCurrent: options?.assertCurrent,
      waveId,
      profileCurationId,
      suppressSuccessToast: options?.suppressSuccessToast,
    });
  };

  const clearSelectedProfileWave = async (options?: {
    readonly suppressSuccessToast?: boolean | undefined;
  }) =>
    await runProfileWaveMutation({
      type: "clear",
      suppressSuccessToast: options?.suppressSuccessToast,
    });

  return {
    replacementDialog: replacement
      ? {
          isOpen: true,
          title: t(locale, "profileCuration.replaceDialog.title"),
          message: replacement,
          messageClassName:
            "tw-break-words tw-text-sm tw-leading-6 tw-text-iron-300",
          confirmText: t(locale, "profileCuration.replaceDialog.confirm"),
          cancelText: t(locale, "profileCuration.replaceDialog.cancel"),
          onClose: () => answerReplacement(false),
          onConfirm: () => answerReplacement(true),
        }
      : null,
    prepareProfileWave,
    updateProfileWave,
    updateProfileWaveOrThrow,
    clearSelectedProfileWave,
    isPending: mutation.isPending || preparing,
    pendingAction: mutation.variables?.type ?? null,
  };
}
