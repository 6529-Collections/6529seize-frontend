import { isAuthResolving } from "@/components/auth/authResolution";
import {
  getAuthSessionRole,
  isProxyRoleAuthSession,
} from "@/components/auth/auth-session-scope";
import type { ApiWave } from "@/generated/models/ApiWave";
import { useWavesWritesPaused } from "@/hooks/useWavesMovePhase";
import type { ApiDrop } from "@/generated/models/ApiDrop";
import {
  ActiveDropAction,
  type ActiveDropState,
} from "@/types/dropInteractionTypes";
import { getWaveReplyEligibility } from "@/helpers/waves/wave-chat-replies.helpers";
import { presentationCompetition } from "@/helpers/competition-presentation.helpers";
import { QueryKey } from "@/components/react-query-wrapper/ReactQueryWrapper";
import { ChatRestriction, useDropPrivileges } from "@/hooks/useDropPriviledges";
import { usePublicProfileModerationStatus } from "@/hooks/content-moderation/usePublicProfileModerationStatus";
import { useWaveEligibility } from "@/contexts/wave/WaveEligibilityContext";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, type ReactNode } from "react";
import { useAuth } from "../auth/Auth";
import { useSeizeConnectContext } from "../auth/SeizeConnectContext";
import {
  getProfileSetupHref,
  shouldShowUserSetUpProfileCta,
} from "../user/utils/set-up-profile/UserSetUpProfileCta";
import { useChainIdentityActive } from "@/hooks/useIdentityMovePhase";
import DropPlaceholder from "./DropPlaceholder";
import CreateDrop from "./CreateDrop";
import {
  DropMode,
  type CurationComposerVariant,
  type IdentityPickerPlacement,
} from "./dropComposer.types";

export { DropMode } from "./dropComposer.types";

export interface PrivilegedDropCreatorProps {
  readonly autoFocus?: boolean | undefined;
  readonly onAutoFocusRoot?: ((root: HTMLElement | null) => void) | undefined;
  readonly activeDrop: ActiveDropState | null;
  readonly onCancelReplyQuote: () => void;
  readonly onReplyTargetUnavailable?: (() => void) | undefined;
  readonly onDropAddedToQueue: () => void;
  readonly onReplyQueuedWithDraft?: (() => void) | undefined;
  readonly onAllDropsAdded?: (() => void) | undefined;
  readonly onDropQueueFailed?: (() => void) | undefined;
  readonly onSavedDropWithoutReadback?:
    | ((error: unknown) => Promise<void>)
    | undefined;
  readonly onServerDropCreated?:
    | ((drop: ApiDrop) => Promise<void> | void)
    | undefined;
  readonly onExitFixedDropMode?: (() => void) | undefined;
  readonly wave: ApiWave;
  readonly dropId: string | null;
  readonly fixedDropMode: DropMode;
  readonly curationComposerVariant?: CurationComposerVariant | undefined;
  readonly initialCurationUrl?: string | null | undefined;
  readonly onSubmitCurationUrl?: ((url: string) => void) | undefined;
  readonly canSubmitCurationUrl?: boolean | undefined;
  readonly curationUrlSubmitRestrictionMessage?: string | null | undefined;
  readonly externalAttachmentDrop?:
    | {
        readonly token: number;
        readonly files: File[];
      }
    | null
    | undefined;
  readonly onExternalAttachmentDropConsumed?: (() => void) | undefined;
  readonly termsSignatureFlowEnabled?: boolean | undefined;
  readonly identityPickerPlacement?: IdentityPickerPlacement | undefined;
  readonly forceStandardDropComposer?: boolean | undefined;
  readonly focusOnInitialActiveDrop?: boolean | undefined;
  readonly stableReplyPreviewLayout?: boolean | undefined;
  readonly initialMarkdown?: string | null | undefined;
  readonly initialMarkdownKey?: string | null | undefined;
  readonly renderRestriction?:
    | ((restriction: ReactNode) => ReactNode)
    | undefined;
}

const renderInlineRestriction = (restriction: ReactNode) => restriction;

function getProfileModerationPlaceholder({
  profileId,
  isLoading,
  isSuspended,
}: {
  readonly profileId: string | null | undefined;
  readonly isLoading: boolean;
  readonly isSuspended: boolean;
}) {
  if (profileId !== undefined && profileId !== null && isLoading) {
    return <DropPlaceholder type="profile-check" />;
  }
  if (isSuspended) {
    return <DropPlaceholder type="suspended" />;
  }
  return null;
}

/**
 * Open replies let people outside the chat group answer a drop, so the chat
 * composer opens for them only while a reply target is active.
 */
const getChatComposerAccess = (
  chat: ApiWave["chat"],
  activeDrop: ActiveDropState | null
): { readonly canChat: boolean; readonly canReplyWithoutChat: boolean } => {
  const canReplyWithoutChat =
    !chat.authenticated_user_eligible && getWaveReplyEligibility(chat);
  const isReplying = activeDrop?.action === ActiveDropAction.REPLY;
  return {
    canChat:
      chat.authenticated_user_eligible || (canReplyWithoutChat && isReplying),
    canReplyWithoutChat,
  };
};

export default function PrivilegedDropCreator({
  activeDrop,
  onCancelReplyQuote,
  onReplyTargetUnavailable,
  wave,
  dropId,
  fixedDropMode,
  onAllDropsAdded,
  onDropQueueFailed,
  onSavedDropWithoutReadback,
  onServerDropCreated,
  onExitFixedDropMode,
  onDropAddedToQueue,
  onReplyQueuedWithDraft,
  curationComposerVariant = "default",
  initialCurationUrl = null,
  onSubmitCurationUrl,
  canSubmitCurationUrl,
  curationUrlSubmitRestrictionMessage,
  externalAttachmentDrop,
  onExternalAttachmentDropConsumed,
  termsSignatureFlowEnabled = true,
  identityPickerPlacement = "modal",
  forceStandardDropComposer = false,
  focusOnInitialActiveDrop = false,
  stableReplyPreviewLayout,
  autoFocus = false,
  onAutoFocusRoot,
  initialMarkdown = null,
  initialMarkdownKey = null,
  renderRestriction = renderInlineRestriction,
}: PrivilegedDropCreatorProps) {
  const queryClient = useQueryClient();
  const { connectedProfile, activeProfileProxy, fetchingProfile } = useAuth();
  const { address, hasValidWalletAuth, connectionState } =
    useSeizeConnectContext();
  const { updateEligibility } = useWaveEligibility();
  const moderationProfileId = connectedProfile?.id;
  const profileModerationStatus =
    usePublicProfileModerationStatus(moderationProfileId);
  const refreshWaveAfterSlowModeExpires = useCallback(() => {
    queryClient
      .invalidateQueries({
        queryKey: [QueryKey.WAVE, { wave_id: wave.id }],
      })
      .catch(() => undefined);
  }, [queryClient, wave.id]);

  const hasProfile = Boolean(connectedProfile?.handle);
  const hasWalletAuth = Boolean(address && hasValidWalletAuth !== false);
  const isProfileLoadingForWallet = Boolean(
    hasWalletAuth && fetchingProfile && !hasProfile && !activeProfileProxy
  );
  const shouldOfferProfileSetup =
    shouldShowUserSetUpProfileCta({
      address,
      connectedProfileHandle: connectedProfile?.handle,
      fetchingProfile,
      hasValidWalletAuth,
    }) && !activeProfileProxy;
  const chainIdentityActive = useChainIdentityActive();
  const profileSetupHref = shouldOfferProfileSetup
    ? getProfileSetupHref({ address, chainIdentityActive })
    : undefined;

  const { canChat, canReplyWithoutChat } = getChatComposerAccess(
    wave.chat,
    activeDrop
  );
  // Entries move to the 6529 Network: from the freeze the composer says so
  // instead of opening for an entry, until entries open there.
  const entriesPausedForMove = useWavesWritesPaused("entries");
  const competition = presentationCompetition(wave);
  const { submissionRestriction, chatRestriction } = useDropPrivileges({
    isLoggedIn: hasProfile || isProfileLoadingForWallet,
    needsProfile: shouldOfferProfileSetup,
    // A proxy-role token without a listed received proxy still can't post.
    isProxy:
      !!activeProfileProxy ||
      isProxyRoleAuthSession({
        authRole: getAuthSessionRole(),
        profileId: connectedProfile?.id,
      }),
    canChat,
    canDrop: wave.participation.authenticated_user_eligible,
    chatDisabled: !wave.chat.enabled,
    slowModeCooldownMs: wave.chat.slow_mode_cooldown_ms ?? null,
    nextDropAllowed: wave.chat.next_drop_allowed ?? null,
    submissionStarts: wave.participation.period?.min ?? null,
    submissionEnds: wave.participation.period?.max ?? null,
    maxDropsCount:
      wave.participation.no_of_applications_allowed_per_participant ?? null,
    identityDropsCount: competition
      ? (competition.your_active_entries_count ?? null)
      : wave.metrics.your_participation_drops_count,
    submissionsPaused: entriesPausedForMove,
    onSlowModeCooldownExpired: refreshWaveAfterSlowModeExpires,
  });
  const blockingChatRestriction =
    chatRestriction === ChatRestriction.SLOW_MODE ? null : chatRestriction;

  useEffect(() => {
    updateEligibility(wave.id, {
      authenticated_user_chat_restriction: chatRestriction,
    });
  }, [chatRestriction, updateEligibility, wave.id]);

  if (isAuthResolving(connectionState) || isProfileLoadingForWallet) {
    return renderRestriction(<DropPlaceholder type="profile-check" />);
  }

  const profileModerationPlaceholder = getProfileModerationPlaceholder({
    profileId: moderationProfileId,
    isLoading: profileModerationStatus.isLoading,
    isSuspended: profileModerationStatus.isSuspended,
  });
  if (profileModerationPlaceholder !== null) {
    return renderRestriction(profileModerationPlaceholder);
  }

  if (submissionRestriction !== null && blockingChatRestriction !== null) {
    return renderRestriction(
      <DropPlaceholder
        type="both"
        chatRestriction={blockingChatRestriction}
        submissionRestriction={submissionRestriction}
        profileSetupHref={profileSetupHref}
        canReply={canReplyWithoutChat}
      />
    );
  }

  if (fixedDropMode === DropMode.CHAT && blockingChatRestriction !== null) {
    return renderRestriction(
      <DropPlaceholder
        type="chat"
        chatRestriction={blockingChatRestriction}
        profileSetupHref={profileSetupHref}
        canReply={canReplyWithoutChat}
      />
    );
  }

  if (
    fixedDropMode === DropMode.PARTICIPATION &&
    submissionRestriction !== null
  ) {
    return renderRestriction(
      <DropPlaceholder
        type="submission"
        submissionRestriction={submissionRestriction}
        profileSetupHref={profileSetupHref}
      />
    );
  }

  return (
    <CreateDrop
      activeDrop={activeDrop}
      onCancelReplyQuote={onCancelReplyQuote}
      onReplyTargetUnavailable={onReplyTargetUnavailable}
      onAllDropsAdded={onAllDropsAdded}
      onDropQueueFailed={onDropQueueFailed}
      onSavedDropWithoutReadback={onSavedDropWithoutReadback}
      onServerDropCreated={onServerDropCreated}
      onExitFixedDropMode={onExitFixedDropMode}
      wave={wave}
      dropId={dropId}
      fixedDropMode={fixedDropMode}
      privileges={{
        submissionRestriction,
        chatRestriction,
      }}
      onDropAddedToQueue={onDropAddedToQueue}
      onReplyQueuedWithDraft={onReplyQueuedWithDraft}
      curationComposerVariant={curationComposerVariant}
      initialCurationUrl={initialCurationUrl}
      onSubmitCurationUrl={onSubmitCurationUrl}
      canSubmitCurationUrl={canSubmitCurationUrl}
      curationUrlSubmitRestrictionMessage={curationUrlSubmitRestrictionMessage}
      externalAttachmentDrop={externalAttachmentDrop}
      onExternalAttachmentDropConsumed={onExternalAttachmentDropConsumed}
      termsSignatureFlowEnabled={termsSignatureFlowEnabled}
      identityPickerPlacement={identityPickerPlacement}
      forceStandardDropComposer={forceStandardDropComposer}
      focusOnInitialActiveDrop={focusOnInitialActiveDrop}
      stableReplyPreviewLayout={stableReplyPreviewLayout}
      autoFocus={autoFocus}
      onAutoFocusRoot={onAutoFocusRoot}
      initialMarkdown={initialMarkdown}
      initialMarkdownKey={initialMarkdownKey}
    />
  );
}
