"use client";

import {
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { AnimatePresence } from "framer-motion";
import { useWaveInformationPanel } from "@/components/brain/mobile/WaveInformationPanelContext";
import { MobilePageContext } from "@/components/mobile-navigation/MobilePageContext";
import MobileNavigationView from "@/components/mobile-navigation/MobileNavigationView";
import { AuthContext } from "@/components/auth/Auth";
import { ReactQueryWrapperContext } from "@/components/react-query-wrapper/ReactQueryWrapper";
import type { ApiWave } from "@/generated/models/ApiWave";
import { WaveGroupType } from "../WaveGroup.types";
import { useWaveGroupEditButtonsController } from "./buttons/hooks/useWaveGroupEditButtonsController";
import WaveGroupEditButton from "./buttons/subcomponents/WaveGroupEditButton";
import WaveGroupChangeDialog from "./LazyWaveGroupChangeDialog";
import type { ApiCreateGroup } from "@/generated/models/ApiCreateGroup";
import type { ApiGroupDetails } from "@/generated/models/ApiGroupDetails";
import { useGroupMutations } from "@/hooks/groups/useGroupMutations";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/wave-create";
import "@/i18n/namespaces/wave-thread";
import { t, type MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/wave-chain-settings";
import { getInlineGroupIdentityFromProfile } from "@/components/waves/create-wave/groups/createWaveInlineGroupBuilder";
import {
  buildWaveUpdateBody,
  getScopedGroup,
} from "./buttons/utils/waveGroupEdit";
import {
  getCloneReferenceState,
  hideUnattachedClone,
} from "./buttons/utils/waveGroupCloneRecovery";
import SubwaveAccessWarningDialog from "@/components/waves/groups/SubwaveAccessWarningDialog";
import { NetworkGroupContext } from "@/components/groups/assignment/networkGroupContext";
import { savedNetworkGroupIssue } from "@/components/waves/create-wave/groups/networkWaveGroups";
import { runChainSettingsWrite } from "../../../saveWaveSettingsOnChain";
import { useWaveChainSettings } from "../../../useWaveChainSettings";
import {
  chainGroupDetails,
  chainGroupRefOf,
  chainRolesOf,
} from "./chainWaveGroup";

const GROUP_LABEL_KEYS = {
  VIEW: "waves.chatSettings.groups.view",
  DROP: "waves.chatSettings.groups.drop",
  VOTE: "waves.chatSettings.groups.vote",
  CHAT: "waves.create.groups.editAccess.chatLabel",
  ADMIN: "waves.chatSettings.groups.admin",
} satisfies Record<WaveGroupType, MessageKey>;

interface WaveGroupEditButtonsProps {
  readonly wave: ApiWave;
  readonly type: WaveGroupType;
}

export default function WaveGroupEditButtons({
  wave,
  type,
}: WaveGroupEditButtonsProps) {
  const locale = useBrowserLocale();
  const { setToast, requestAuth, connectedProfile } = useContext(AuthContext);
  const { onWaveCreated, onGroupCreate, onGroupChanged } = useContext(
    ReactQueryWrapperContext
  );
  const skipNextGroupChangeAuthRef = useRef(false);
  const lastCreatedGroupIdRef = useRef<string | null>(null);
  const scopedGroup = useMemo(() => getScopedGroup(wave, type), [wave, type]);
  const defaultIncludedIdentity = useMemo(
    () => getInlineGroupIdentityFromProfile(connectedProfile),
    [connectedProfile]
  );
  const groupLabel = t(locale, GROUP_LABEL_KEYS[type]);
  const title = t(locale, "waves.create.groups.editAccess.title", {
    groupLabel,
  });
  const mobilePage = useContext(MobilePageContext);
  const layerOverConfiguration =
    type === WaveGroupType.CHAT && mobilePage?.springMotion === true;
  const panel = useWaveInformationPanel(
    title,
    undefined,
    layerOverConfiguration ? "modal" : "phone-page"
  );
  const { close: closePanel } = panel;
  const { submit: submitInlineGroup } = useGroupMutations({
    requestAuth,
    onGroupCreate,
  });

  const {
    mutating: siteMutating,
    updateWave,
    subwaveAccessConfirmation,
  } = useWaveGroupEditButtonsController({
    wave,
    type,
    requestAuth,
    setToast,
    onWaveCreated,
  });
  // In a moved wave the change goes to the 6529 Network, signed by the
  // connected wallet: GROUP_CREATE for a new group, then
  // WAVE_POLICY_REPLACE to set it.
  const chain = useWaveChainSettings(wave);
  const [chainMutating, setChainMutating] = useState(false);
  const mutating = siteMutating || chainMutating;
  // A group the 6529 Network made from this editor, kept until the wave
  // uses it. If setting it fails or is declined, saving the same form with
  // the same wallet sets this group again: a second GROUP_CREATE would cost
  // another fee and leave another group for good.
  const chainMadeRef = useRef<{
    readonly key: string;
    readonly group: ApiGroupDetails;
  } | null>(null);

  // A late group lookup must not open a wallet prompt in another
  // editor, or after this wallet lost access to the original one.
  const reviewVersion = useRef(0);
  const chatIsPublic = wave.chat.scope.group === null;
  useLayoutEffect(
    () => () => {
      reviewVersion.current += 1;
    },
    [
      chain.onChain,
      chain.canSign,
      chain.signer,
      chatIsPublic,
      connectedProfile?.id,
      panel.isOpen,
      type,
      wave.id,
      wave.chat.enabled,
      wave.chat.scope.group?.id,
      wave.chat.replies?.open,
      wave.visibility.scope.group?.id,
      wave.wave.admin_group.group?.id,
      wave.wave.admin_group.group?.name,
      wave.wave.admin_group.group?.is_hidden,
      wave.wave.admin_group.group?.is_direct_message,
    ]
  );

  const changeOnChain = useCallback(
    async (group: ApiGroupDetails | string | null): Promise<boolean> => {
      const roles = chainRolesOf(wave, type);
      if (roles === null) {
        return false;
      }
      setChainMutating(true);
      try {
        // Just-created groups have already passed the Network's own creation
        // rules and may not have reached the site yet.
        if (group !== null && group !== chainMadeRef.current?.group) {
          const version = reviewVersion.current;
          const issue = await savedNetworkGroupIssue(group);
          if (version !== reviewVersion.current) return false;
          if (issue) {
            setToast({ type: "error", message: t(locale, issue) });
            return false;
          }
        }
        const groupRef =
          typeof group === "string"
            ? group
            : (group?.chain_id ?? group?.id ?? null);
        const sent = await runChainSettingsWrite(
          () => chain.saveGroup(roles, groupRef),
          { setToast, locale }
        );
        if (sent) {
          chainMadeRef.current = null;
          onWaveCreated();
          closePanel();
        }
        return sent;
      } finally {
        setChainMutating(false);
      }
    },
    [chain, closePanel, locale, onWaveCreated, setToast, type, wave]
  );

  const createOnChain = useCallback(
    async (payload: ApiCreateGroup): Promise<ApiGroupDetails | null> => {
      const key = JSON.stringify([
        chain.signer?.toLowerCase() ?? null,
        { ...payload, name: payload.name.trim() },
      ]);
      const kept = chainMadeRef.current;
      if (kept?.key === key) {
        return kept.group;
      }
      chainMadeRef.current = null;
      let created: ApiGroupDetails | null = null;
      const outcome: { pending: boolean } = { pending: false };
      setChainMutating(true);
      try {
        await runChainSettingsWrite(
          async () => {
            const group = chainGroupDetails(
              await chain.createGroup(payload),
              payload
            );
            chainMadeRef.current = { key, group };
            created = group;
            return { changed: true };
          },
          // The wave's change follows and says how both went.
          {
            setToast,
            locale,
            write: "group",
            newGroup: true,
            quiet: true,
            onPending: () => {
              outcome.pending = true;
            },
          }
        );
      } finally {
        setChainMutating(false);
      }
      // Sent but not in a block yet: the wave can't use the group until it
      // is, and the form must not send it again. The editor closes.
      if (outcome.pending) {
        closePanel();
      }
      return created;
    },
    [chain, closePanel, locale, setToast]
  );

  // A group its maker changes in place keeps its id, so every wave that
  // uses it follows: GROUP_REPLACE in a moved wave, old_version_id on
  // 6529.io.
  const canReplaceGroup = useCallback(
    (group: ApiGroupDetails): boolean => {
      const handle = connectedProfile?.handle?.toLowerCase();
      const maker = group.created_by?.handle?.toLowerCase();
      if (!handle || maker !== handle) {
        return false;
      }
      return !chain.onChain || chainGroupRefOf(group) !== null;
    },
    [chain.onChain, connectedProfile?.handle]
  );

  const replaceOnChain = useCallback(
    async (
      group: ApiGroupDetails,
      payload: ApiCreateGroup
    ): Promise<boolean> => {
      const groupRef = chainGroupRefOf(group);
      if (groupRef === null) {
        setToast({
          type: "error",
          message: t(locale, "waves.chainSettings.refusal.groupNotOnChain"),
        });
        return false;
      }
      setChainMutating(true);
      try {
        // A group that already is this form gets no write: an info toast
        // says so, and the editor closes as after a change.
        const sent = await runChainSettingsWrite(
          async () => ({
            changed: (await chain.replaceGroup(groupRef, payload)) !== null,
          }),
          { setToast, locale, write: "group" }
        );
        if (sent) {
          onGroupChanged({ groupId: group.id });
          onGroupCreate();
          onWaveCreated();
          closePanel();
        }
        return sent;
      } finally {
        setChainMutating(false);
      }
    },
    [
      chain,
      closePanel,
      locale,
      onGroupChanged,
      onGroupCreate,
      onWaveCreated,
      setToast,
    ]
  );

  const handleReplaceGroup = useCallback(
    async (
      group: ApiGroupDetails,
      payload: ApiCreateGroup
    ): Promise<boolean> => {
      if (chain.onChain) {
        return replaceOnChain(group, payload);
      }
      const result = await submitInlineGroup({
        payload,
        previousGroup: group,
        currentHandle: connectedProfile?.handle ?? null,
      });
      if (!result.ok) {
        if (result.reason !== "auth") {
          setToast({
            type: "error",
            title: t(locale, "waves.create.groups.replaceFailedTitle"),
            description: t(
              locale,
              "waves.create.groups.replaceFailedDescription"
            ),
            details: result.error,
          });
        }
        return false;
      }
      onGroupChanged({ groupId: group.id });
      onWaveCreated();
      closePanel();
      return true;
    },
    [
      chain.onChain,
      closePanel,
      connectedProfile?.handle,
      locale,
      onGroupChanged,
      onWaveCreated,
      replaceOnChain,
      setToast,
      submitInlineGroup,
    ]
  );

  const handleChangeGroupClose = useCallback(() => {
    skipNextGroupChangeAuthRef.current = false;
    chainMadeRef.current = null;
    closePanel();
  }, [closePanel]);

  const handleGroupChange = useCallback(
    async (group: ApiGroupDetails | null): Promise<boolean> => {
      if (chain.onChain) {
        return changeOnChain(group);
      }
      const skipAuth = skipNextGroupChangeAuthRef.current;
      skipNextGroupChangeAuthRef.current = false;
      const groupId = group?.id ?? null;
      const createdGroupId =
        groupId !== null && lastCreatedGroupIdRef.current === groupId
          ? groupId
          : null;

      try {
        const updated = await updateWave(
          buildWaveUpdateBody(wave, type, groupId),
          {
            skipAuth,
          }
        );
        if (updated) {
          lastCreatedGroupIdRef.current = null;
          closePanel();
          return true;
        }
        if (createdGroupId) {
          await hideUnattachedClone({
            waveId: wave.id,
            groupId: createdGroupId,
          });
          lastCreatedGroupIdRef.current = null;
        }
      } catch {
        if (createdGroupId) {
          const referenceState = await getCloneReferenceState({
            waveId: wave.id,
            groupId: createdGroupId,
          });
          if (referenceState === "attached") {
            lastCreatedGroupIdRef.current = null;
            onWaveCreated();
            closePanel();
            return true;
          }
          if (referenceState === "unattached") {
            await hideUnattachedClone({
              waveId: wave.id,
              groupId: createdGroupId,
            });
            lastCreatedGroupIdRef.current = null;
          }
        }
        // updateWave already surfaces mutation failures through the shared toast.
      }
      return false;
    },
    [
      chain.onChain,
      changeOnChain,
      closePanel,
      onWaveCreated,
      type,
      updateWave,
      wave,
    ]
  );

  const handleInlineGroupCreate = useCallback(
    async (payload: ApiCreateGroup): Promise<ApiGroupDetails | null> => {
      if (chain.onChain) {
        return createOnChain(payload);
      }
      const result = await submitInlineGroup({
        payload,
        currentHandle: connectedProfile?.handle ?? null,
      });

      if (!result.ok) {
        if (result.reason !== "auth") {
          setToast({
            type: "error",
            title: t(locale, "network.groupFilter.createErrorTitle"),
            description: t(
              locale,
              "network.groupFilter.createErrorDescription"
            ),
            details: result.error,
          });
        }
        return null;
      }

      skipNextGroupChangeAuthRef.current = true;
      lastCreatedGroupIdRef.current = result.group.id;

      return result.group;
    },
    [
      chain.onChain,
      connectedProfile?.handle,
      createOnChain,
      locale,
      setToast,
      submitInlineGroup,
    ]
  );

  // In a moved wave the editor offers only what a group on the 6529 Network
  // can hold.
  const editor = panel.isOpen ? (
    <NetworkGroupContext.Provider value={chain.onChain}>
      <WaveGroupChangeDialog
        wave={wave}
        type={type}
        currentGroup={scopedGroup}
        defaultIncludedIdentity={defaultIncludedIdentity}
        accessLabel={groupLabel}
        disabled={mutating}
        embedded={panel.isInSheet || layerOverConfiguration}
        onClose={handleChangeGroupClose}
        onGroupChange={handleGroupChange}
        onUseAdminGroup={
          chain.onChain && chain.canSign && type === WaveGroupType.CHAT
            ? changeOnChain
            : undefined
        }
        onCreateGroup={handleInlineGroupCreate}
        canReplaceGroup={canReplaceGroup}
        onReplaceGroup={handleReplaceGroup}
      />
    </NetworkGroupContext.Provider>
  ) : null;

  let editorSurface = editor;
  if (layerOverConfiguration) {
    editorSurface = (
      <AnimatePresence>
        {editor && (
          <MobileNavigationView
            title={title}
            onBack={handleChangeGroupClose}
            springMotion
          >
            {editor}
          </MobileNavigationView>
        )}
      </AnimatePresence>
    );
  } else if (panel.isInSheet) {
    editorSurface = panel.container
      ? createPortal(editor, panel.container)
      : null;
  }

  return (
    <>
      <WaveGroupEditButton
        disabled={mutating}
        loading={mutating}
        label={t(locale, "waves.create.groups.editAccess.triggerLabel", {
          groupLabel,
        })}
        onClick={(trigger) => {
          skipNextGroupChangeAuthRef.current = false;
          panel.open(trigger);
        }}
        expanded={panel.isOpen}
        controls={panel.isInSheet ? panel.contentId : undefined}
      />
      {editorSurface}
      <SubwaveAccessWarningDialog
        isOpen={subwaveAccessConfirmation.isOpen}
        onDecision={subwaveAccessConfirmation.onDecision}
      />
    </>
  );
}
