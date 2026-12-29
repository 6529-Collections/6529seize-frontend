"use client";

import { useCallback, useState, type ReactNode } from "react";
import { useMutation } from "@tanstack/react-query";
import type { TypeOptions } from "react-toastify";
import type { ApiUpdateWaveRequest } from "@/generated/models/ApiUpdateWaveRequest";
import type { ApiWave } from "@/generated/models/ApiWave";
import { getWaveUpdateGroupValidationRequest } from "@/helpers/waves/wave-group-validation.helpers";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/wave-create";
import { t } from "@/i18n/messages";
import { updateWaveHub } from "@/services/api/wave-hub-api";
import { validateWaveGroups } from "@/services/api/wave-group-validation-api";
import { toErrorMessage } from "@/services/groups/groupMutations";
import { WaveGroupType } from "../../../WaveGroup.types";
import { getGroupIdFromUpdateBody } from "../utils/waveGroupEdit";
import { getValidationRoles } from "../utils/waveGroupValidation";
import { useSubwaveAccessConfirmation } from "@/components/waves/hooks/useSubwaveAccessConfirmation";

type RequestAuth = () => Promise<{ success: boolean }>;

type SetToast = (options: {
  readonly message: string | ReactNode;
  readonly type: TypeOptions;
}) => void;

interface UseWaveGroupEditButtonsControllerProps {
  readonly wave: ApiWave;
  readonly type: WaveGroupType;
  readonly requestAuth: RequestAuth;
  readonly setToast: SetToast;
  readonly onWaveCreated: () => void;
}

interface WaveGroupEditButtonsController {
  readonly mutating: boolean;
  readonly subwaveAccessConfirmation: ReturnType<
    typeof useSubwaveAccessConfirmation
  >;
  readonly updateWave: (
    body: ApiUpdateWaveRequest,
    opts?: { readonly skipAuth?: boolean | undefined }
  ) => Promise<boolean>;
}

export const useWaveGroupEditButtonsController = ({
  wave,
  type,
  requestAuth,
  setToast,
  onWaveCreated,
}: UseWaveGroupEditButtonsControllerProps): WaveGroupEditButtonsController => {
  const locale = useBrowserLocale();
  const subwaveAccessConfirmation = useSubwaveAccessConfirmation();
  const { confirmSubwaveAccess } = subwaveAccessConfirmation;
  const [mutating, setMutating] = useState(false);
  const editWaveMutation = useMutation({
    mutationFn: async (body: ApiUpdateWaveRequest) =>
      await updateWaveHub(wave.id, {
        ...(type === WaveGroupType.VIEW ? { visibility: body.visibility } : {}),
        ...((type === WaveGroupType.VIEW || type === WaveGroupType.CHAT) &&
        body.chat.scope.group_id !== (wave.chat.scope.group?.id ?? null)
          ? { chat: { scope: body.chat.scope } }
          : {}),
        ...(type === WaveGroupType.ADMIN
          ? { admin_group: body.wave.admin_group ?? { group_id: null } }
          : {}),
      }),
    onSuccess: () => {
      onWaveCreated();
    },
    onError: (error, body) => {
      const groupId = body ? getGroupIdFromUpdateBody(body, type) : null;
      console.error("[WaveGroupEditButtons] Wave update failed", {
        waveId: wave.id,
        waveGroupType: type,
        groupId,
        error,
      });
      setToast({
        message: toErrorMessage(error),
        type: "error",
      });
    },
    onSettled: () => {
      setMutating(false);
    },
  });

  const updateWave = useCallback(
    async (
      body: ApiUpdateWaveRequest,
      opts?: { readonly skipAuth?: boolean | undefined }
    ): Promise<boolean> => {
      // Competition roles are edited through CompetitionAccess and its API.
      if (type === WaveGroupType.DROP || type === WaveGroupType.VOTE)
        return false;
      setMutating(true);
      if (!opts?.skipAuth) {
        const { success } = await requestAuth();
        if (!success) {
          setToast({
            type: "error",
            message: t(locale, "auth.signIn.reconnectWallet"),
          });
          setMutating(false);
          return false;
        }
      }

      const scopedGroupId = getGroupIdFromUpdateBody(body, type);
      if (body.visibility.scope.group_id !== null || scopedGroupId !== null) {
        try {
          const validation = await validateWaveGroups(
            getWaveUpdateGroupValidationRequest(body, getValidationRoles(type))
          );
          if (!validation.valid) {
            setToast({
              type: "error",
              message: t(
                locale,
                "waves.create.groups.editAccess.validationDescription"
              ),
            });
            setMutating(false);
            return false;
          }
        } catch {
          setToast({
            type: "error",
            message: t(locale, "waves.create.groups.validation.unavailable"),
          });
          setMutating(false);
          return false;
        }
      }

      try {
        const parentAccessConfirmed = await confirmSubwaveAccess({
          parentWaveId: wave.parent_wave?.id,
          viewGroupId: body.visibility.scope.group_id,
        });
        if (!parentAccessConfirmed) {
          setMutating(false);
          return false;
        }
      } catch {
        setToast({
          type: "error",
          message: t(locale, "waves.subwaves.accessWarning.checkFailed"),
        });
        setMutating(false);
        return false;
      }

      await editWaveMutation.mutateAsync(body);
      return true;
    },
    [
      confirmSubwaveAccess,
      editWaveMutation,
      locale,
      requestAuth,
      setToast,
      type,
      wave.parent_wave?.id,
    ]
  );

  return { mutating, updateWave, subwaveAccessConfirmation };
};
