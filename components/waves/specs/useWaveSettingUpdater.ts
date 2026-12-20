"use client";

import { useAuth } from "@/components/auth/Auth";
import { ReactQueryWrapperContext } from "@/components/react-query-wrapper/ReactQueryWrapper";
import type { ApiUpdateWaveHubChat } from "@/generated/models/ApiUpdateWaveHubChat";
import type { ApiWave } from "@/generated/models/ApiWave";
import { canEditWave } from "@/helpers/waves/waves.helpers";
import { useWavesWritesPaused } from "@/hooks/useWavesMovePhase";
import { getWaveChatRepliesUpdate } from "@/helpers/waves/wave-chat-replies.helpers";
import { getToastErrorDetails } from "@/helpers/toast.helpers";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/wave-stream-controls";
import { updateWaveHub } from "@/services/api/wave-hub-api";
import type { ApiUpdateWaveHubRequest } from "@/generated/models/ApiUpdateWaveHubRequest";
import { useCallback, useContext, useState } from "react";
import { saveWaveSettingsOnChain } from "./saveWaveSettingsOnChain";
import { useWaveChainSettings } from "./useWaveChainSettings";

type WaveChatUpdate = ApiUpdateWaveHubChat;

export const useWaveSettingUpdater = (wave: ApiWave) => {
  const { connectedProfile, activeProfileProxy, requestAuth, setToast } =
    useAuth();
  const { onWaveCreated } = useContext(ReactQueryWrapperContext);
  const locale = useBrowserLocale();
  const [mutating, setMutating] = useState(false);
  const { onChain, canSign, save: saveOnChain } = useWaveChainSettings(wave);
  // In a moved wave the editors follow the 6529 Network's rule (the wave's
  // controller or a member of its admin group), which the chain checks
  // when it takes the change; elsewhere 6529.io's. Never while acting as a
  // proxy: the wallet would sign for its own identity, not the proxied one.
  const wavesWritesPaused = useWavesWritesPaused("settings");
  const canEdit =
    !wavesWritesPaused &&
    !activeProfileProxy &&
    (onChain
      ? canSign
      : canEditWave({ connectedProfile, activeProfileProxy, wave }));
  // Chat on or off also changes who may post (the wave's post group), which
  // this site doesn't change on the 6529 Network yet.
  const canEditChatStatus = canEdit && !onChain;

  const updateWaveOnChain = useCallback(
    (body: ApiUpdateWaveHubRequest) =>
      saveWaveSettingsOnChain(body, { save: saveOnChain, setToast, locale }),
    [locale, saveOnChain, setToast]
  );

  const updateWave = useCallback(
    async (
      body: ApiUpdateWaveHubRequest,
      closeEditor: () => void,
      onSuccess?: () => void
    ) => {
      setMutating(true);

      try {
        if (onChain) {
          if (await updateWaveOnChain(body)) {
            onSuccess?.();
            onWaveCreated();
            closeEditor();
          }
          return;
        }

        const { success } = await requestAuth();
        if (!success) {
          setToast({
            type: "error",
            message:
              "Couldn't authenticate. Reconnect your wallet and try again.",
          });
          return;
        }

        await updateWaveHub(wave.id, body);
        onSuccess?.();
        onWaveCreated();
        closeEditor();
      } catch (error) {
        setToast({
          type: "error",
          title: t(locale, "waves.streamControls.chatSettings.saveFailed"),
          description: t(locale, "common.pleaseTryAgain"),
          details: getToastErrorDetails(error),
        });
      } finally {
        setMutating(false);
      }
    },
    [
      locale,
      onChain,
      onWaveCreated,
      requestAuth,
      setToast,
      updateWaveOnChain,
      wave.id,
    ]
  );

  const saveChatUpdate = useCallback(
    (
      closeEditor: () => void,
      getChatUpdate: (chat: WaveChatUpdate) => WaveChatUpdate
    ) => {
      if (mutating) {
        return;
      }

      const current: WaveChatUpdate = {
        scope: { group_id: wave.chat.scope.group?.id ?? null },
        enabled: wave.chat.enabled,
        links_disabled: wave.chat.links_disabled === true,
        slow_mode_cooldown_ms: wave.chat.slow_mode_cooldown_ms ?? null,
        ...getWaveChatRepliesUpdate(wave.chat),
      };
      const next = getChatUpdate(current);
      const chat = Object.fromEntries(
        Object.entries({
          ...next,
          slow_mode_cooldown_ms: next.slow_mode_cooldown_ms ?? null,
        }).filter(
          ([key, value]) =>
            JSON.stringify(value) !==
            JSON.stringify(current[key as keyof WaveChatUpdate] ?? null)
        )
      );
      if (Object.keys(chat).length === 0) {
        closeEditor();
        return;
      }
      updateWave({ chat }, closeEditor).catch(() => undefined);
    },
    [mutating, updateWave, wave]
  );

  const saveAdminDropDeletion = useCallback(
    (closeEditor: () => void, enabled: boolean) => {
      if (mutating) {
        return;
      }

      if (enabled === wave.wave.admin_drop_deletion_enabled) {
        closeEditor();
        return;
      }
      updateWave({ admin_drop_deletion_enabled: enabled }, closeEditor).catch(
        () => undefined
      );
    },
    [mutating, updateWave, wave]
  );

  return {
    canEdit,
    canEditChatStatus,
    mutating,
    saveChatUpdate,
    saveAdminDropDeletion,
    setToast,
  };
};
