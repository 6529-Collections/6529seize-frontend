"use client";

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
import { t } from "@/i18n/messages";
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
  const [replacement, setReplacement] = useState<{
    message: string;
    resolve: (confirmed: boolean) => void;
  } | null>(null);
  const owner = useRef<string | null>(null);
  useLayoutEffect(() => {
    owner.current = activeProfileProxy ? null : (connectedProfile?.id ?? null);
    return () => {
      owner.current = null;
    };
  }, [connectedProfile?.id, activeProfileProxy]);
  const unavailableName = (id: string) =>
    t(locale, "profileCuration.setup.unavailableName", {
      ending: id.slice(-6),
    });
  const askReplacement = (message: string) =>
    new Promise<boolean>((resolve) => {
      setReplacement({ message, resolve });
    });
  const answerReplacement = (answer: boolean) => {
    replacement?.resolve(answer);
    setReplacement(null);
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
        description: "Please try again.",
        details: getToastErrorDetails(error, fallbackMessage),
      });
    },
  });

  const ensureAuthenticated = async (): Promise<boolean> => {
    const { success } = await requestAuth();
    return success;
  };

  const runProfileWaveMutation = async (
    action: ProfileWaveAction
  ): Promise<ApiIdentity | null> => {
    if (!(await ensureAuthenticated())) {
      return null;
    }

    try {
      if (action.type === "set" && isChainId(action.waveId)) {
        const expected = await getProfileWave({
          identity: getProfileWaveIdentity(profile),
        }).catch(() => null);
        if (!expected) {
          setToast({
            type: "error",
            message: t(locale, "profileCuration.toast.updateFailed"),
          });
          return null;
        }
        const { profile_wave_id: wave, profile_curation_id: curation } =
          expected;
        if (
          wave &&
          wave !== action.waveId &&
          !(await askReplacement(
            curation
              ? t(locale, "profileCuration.setup.replace", {
                  wave: unavailableName(wave),
                  curation: unavailableName(curation),
                })
              : t(locale, "profileCuration.setup.replaceWave", {
                  wave: unavailableName(wave),
                })
          ))
        )
          return null;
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
    options?: { readonly suppressSuccessToast?: boolean | undefined }
  ) =>
    await runProfileWaveMutation({
      type: "set",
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
          title: t(locale, "profileCuration.manage.showOnProfile"),
          message: replacement.message,
          messageClassName:
            "tw-break-words tw-text-sm tw-leading-6 tw-text-iron-300",
          confirmText: t(locale, "profileCuration.manage.showOnProfile"),
          cancelText: t(locale, "profileCuration.setup.cancel"),
          onClose: () => answerReplacement(false),
          onConfirm: () => answerReplacement(true),
        }
      : null,
    updateProfileWave,
    updateProfileWaveOrThrow,
    clearSelectedProfileWave,
    isPending: mutation.isPending,
    pendingAction: mutation.variables?.type ?? null,
  };
}
