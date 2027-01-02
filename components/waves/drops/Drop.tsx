"use client";

import { WavesMoveScope } from "@/components/waves-move/WavesMoveScope";
import HighlightDropWrapper from "@/components/drops/view/HighlightDropWrapper";
import ContentModerationDropGate from "@/components/content-moderation/ContentModerationDropGate";
import type { ApiDrop } from "@/generated/models/ApiDrop";
import { ApiDropType } from "@/generated/models/ApiDropType";
import type {
  Drop as DropType,
  ExtendedDrop,
} from "@/helpers/waves/drop.helpers";
import { DropSize } from "@/helpers/waves/drop.helpers";
import type { ActiveDropState } from "@/types/dropInteractionTypes";
import type { ImageScale } from "@/helpers/image.helpers";
import type { QuickCurationAction } from "@/hooks/drops/useCanShowDropCurationsAction";
import { useQueryClient } from "@tanstack/react-query";
import { useCompetitionViewer } from "@/hooks/competitions/useCompetitionQueries";
import { useWaveMayHaveCompetitionEntries } from "@/hooks/competitions/useWaveMayHaveCompetitionEntries";
import { useCallback, useLayoutEffect, useMemo, useState } from "react";
import DropContext from "./DropContext";
import WaveDropReplyThread, {
  type RenderThreadReply,
} from "./reply-threads/WaveDropReplyThread";
import { useWaveReplyThreads } from "./reply-threads/WaveReplyThreadsContext";
import { DropLocation } from "./drop.types";
import type {
  DropIdentityMode,
  DropInteractionParams,
  DropTimestampLayout,
} from "./drop.types";
import ParticipationDrop from "./participation/ParticipationDrop";
import WaveDrop from "./WaveDrop";
import WinnerDrop from "./winner/WinnerDrop";
import {
  cachedCompetitionDropContext,
  useCompetitionDropContext,
  applyCompetitionDropSummary,
} from "@/hooks/competitions/useCompetitionDrop";
export type { DropInteractionParams } from "./drop.types";
export { DropLocation } from "./drop.types";

interface DropProps {
  readonly drop: ExtendedDrop;
  readonly previousDrop: DropType | null;
  readonly nextDrop: DropType | null;
  readonly showWaveInfo: boolean;
  readonly messageHighlight?:
    | {
        readonly active: boolean;
        readonly scrollContainer: HTMLDivElement | null;
      }
    | undefined;
  readonly activeDrop: ActiveDropState | null;
  readonly showReplyAndQuote: boolean;
  readonly location: DropLocation;
  readonly dropViewDropId: string | null;
  readonly onReply: (param: DropInteractionParams) => void;
  readonly onReplyClick: (serialNo: number) => void;
  readonly onQuoteClick: (drop: ApiDrop) => void;
  readonly onDropContentClick?: ((drop: ExtendedDrop) => void) | undefined;
  readonly parentContainerRef?: React.RefObject<HTMLElement | null> | undefined;
  readonly wrapContentOnly?: (content: React.ReactNode) => React.ReactNode;
  readonly footer?: React.ReactNode;
  readonly identityMode?: DropIdentityMode | undefined;
  readonly timestampLayout?: DropTimestampLayout | undefined;
  readonly showInteractions?: boolean | undefined;
  readonly showStandaloneActionsButton?: boolean | undefined;
  readonly standaloneQuickRemoveCuration?:
    | QuickCurationAction
    | null
    | undefined;
  readonly inlineAuthorOnDesktop?: boolean | undefined;
  readonly mediaImageScale?: ImageScale | undefined;
  readonly fullWidthMedia?: boolean | undefined;
  readonly fullWidthLinkPreviews?: boolean | undefined;
  readonly reserveMediaHeight?: boolean | undefined;
  readonly showVideoFullscreen?: boolean | undefined;
  readonly winningThreshold?: number | null | undefined;
  readonly winningThresholdMinDurationMs?: number | null | undefined;
  readonly isVotingClosed?: boolean | undefined;
  readonly isVotingControlsLocked?: boolean | undefined;
  readonly embedPath?: readonly string[] | undefined;
  readonly quotePath?: readonly string[] | undefined;
  readonly embedDepth?: number | undefined;
  readonly maxEmbedDepth?: number | undefined;
  readonly moderationPresentation?: "default" | "profile-activity" | undefined;
  /** For a chat header: the posts grouped under it (header first). */
  readonly signatureGroup?: readonly ExtendedDrop[] | undefined;
}

type EntryContext = ExtendedDrop["competition_context"];

// Keep the observer beside the row. Learning whether a wave has competitions
// must not remount an open thread or an editor in an ordinary chat message.
function CompetitionObserver({
  drop,
  onChange,
}: {
  readonly drop: ExtendedDrop;
  readonly onChange: (entry: EntryContext) => void;
}) {
  const context = useCompetitionDropContext(drop);
  useLayoutEffect(() => onChange(context), [context, onChange]);
  useLayoutEffect(() => () => onChange(undefined), [onChange]);
  return null;
}

function CompetitionDrop(props: DropProps) {
  const { drop } = props;
  const mayHaveEntries = useWaveMayHaveCompetitionEntries(drop.wave.id);
  const reference = drop.competition_entry;
  const observe =
    reference !== null && (reference !== undefined || mayHaveEntries);
  const client = useQueryClient();
  const viewer = useCompetitionViewer();
  const [context, setContext] = useState<EntryContext>(() =>
    observe ? cachedCompetitionDropContext(client, drop, viewer) : undefined
  );
  // Reapply the same entry to the latest content, including edits and reactions.
  const resolved = useMemo(() => {
    if (
      !observe ||
      context?.dropId !== drop.id ||
      context.viewer !== viewer ||
      context.waveId !== drop.wave.id ||
      (reference &&
        (reference.entry_id !== context.data.entry?.id ||
          reference.competition_id !== context.data.competition?.id))
    )
      return drop;
    return {
      ...applyCompetitionDropSummary(drop, context.data),
      competition_context: context,
    };
  }, [context, drop, observe, reference, viewer]);
  return (
    <>
      {observe && <CompetitionObserver drop={drop} onChange={setContext} />}
      <DropContent {...props} drop={resolved} />
    </>
  );
}

export default function Drop(props: DropProps) {
  // A drop's controls follow its wave's part in the move to the 6529
  // Network, wherever the drop shows.
  return (
    <WavesMoveScope
      wave={props.drop.wave}
      waveId={props.drop.wave.id}
      dropId={props.drop.id}
    >
      <CompetitionDrop {...props} />
    </WavesMoveScope>
  );
}

function DropContent({
  drop,
  previousDrop,
  nextDrop,
  showWaveInfo,
  messageHighlight,
  activeDrop,
  location,
  dropViewDropId,
  onReply,
  onReplyClick,
  onQuoteClick,
  onDropContentClick,
  showReplyAndQuote,
  parentContainerRef,
  wrapContentOnly,
  footer,
  identityMode,
  timestampLayout,
  showInteractions = true,
  showStandaloneActionsButton = false,
  standaloneQuickRemoveCuration,
  inlineAuthorOnDesktop,
  mediaImageScale,
  fullWidthMedia,
  fullWidthLinkPreviews,
  reserveMediaHeight,
  showVideoFullscreen = true,
  winningThreshold,
  winningThresholdMinDurationMs,
  isVotingClosed = false,
  isVotingControlsLocked = false,
  embedPath,
  quotePath,
  embedDepth,
  maxEmbedDepth,
  moderationPresentation = "default",
  signatureGroup,
}: DropProps) {
  const canOpenDrop =
    drop.drop_type !== ApiDropType.Chat || location !== DropLocation.WAVE;
  const openDropContentClick = canOpenDrop ? onDropContentClick : undefined;
  const effectiveShowWaveInfo =
    moderationPresentation === "profile-activity" ? false : showWaveInfo;

  const components: Record<ApiDropType, React.ReactNode> = {
    [ApiDropType.Participatory]: (
      <ParticipationDrop
        drop={drop}
        showWaveInfo={effectiveShowWaveInfo}
        activeDrop={activeDrop}
        location={location}
        onReply={onReply}
        onQuoteClick={onQuoteClick}
        onDropContentClick={openDropContentClick}
        showReplyAndQuote={showReplyAndQuote}
        parentContainerRef={parentContainerRef}
        footer={footer}
        identityMode={identityMode}
        timestampLayout={timestampLayout}
        showInteractions={showInteractions}
        inlineAuthorOnDesktop={inlineAuthorOnDesktop}
        mediaImageScale={mediaImageScale}
        fullWidthMedia={fullWidthMedia}
        fullWidthLinkPreviews={fullWidthLinkPreviews}
        winningThreshold={winningThreshold}
        winningThresholdMinDurationMs={winningThresholdMinDurationMs}
        isVotingClosed={isVotingClosed}
        isVotingControlsLocked={isVotingControlsLocked}
        embedPath={embedPath}
        quotePath={quotePath}
        embedDepth={embedDepth}
        maxEmbedDepth={maxEmbedDepth}
      />
    ),
    [ApiDropType.Winner]: (
      <WinnerDrop
        drop={drop}
        previousDrop={previousDrop}
        nextDrop={nextDrop}
        showWaveInfo={effectiveShowWaveInfo}
        activeDrop={activeDrop}
        location={location}
        dropViewDropId={dropViewDropId}
        onReply={onReply}
        onReplyClick={onReplyClick}
        onQuoteClick={onQuoteClick}
        onDropContentClick={openDropContentClick}
        showReplyAndQuote={showReplyAndQuote}
        parentContainerRef={parentContainerRef}
        footer={footer}
        identityMode={identityMode}
        timestampLayout={timestampLayout}
        showInteractions={showInteractions}
        inlineAuthorOnDesktop={inlineAuthorOnDesktop}
        mediaImageScale={mediaImageScale}
        fullWidthMedia={fullWidthMedia}
        fullWidthLinkPreviews={fullWidthLinkPreviews}
        winningThreshold={winningThreshold}
        embedPath={embedPath}
        quotePath={quotePath}
        embedDepth={embedDepth}
        maxEmbedDepth={maxEmbedDepth}
      />
    ),
    [ApiDropType.Chat]: (
      <WaveDrop
        drop={drop}
        signatureGroup={signatureGroup}
        previousDrop={
          previousDrop?.type === DropSize.FULL ? previousDrop : null
        }
        nextDrop={nextDrop?.type === DropSize.FULL ? nextDrop : null}
        showWaveInfo={effectiveShowWaveInfo}
        activeDrop={activeDrop}
        location={location}
        dropViewDropId={dropViewDropId}
        onReply={onReply}
        onReplyClick={onReplyClick}
        onQuoteClick={onQuoteClick}
        onDropContentClick={openDropContentClick}
        showReplyAndQuote={showReplyAndQuote}
        wrapContentOnly={wrapContentOnly}
        footer={footer}
        identityMode={identityMode}
        timestampLayout={timestampLayout}
        showInteractions={showInteractions}
        showStandaloneActionsButton={showStandaloneActionsButton}
        standaloneQuickRemoveCuration={standaloneQuickRemoveCuration}
        inlineAuthorOnDesktop={inlineAuthorOnDesktop}
        mediaImageScale={mediaImageScale}
        fullWidthMedia={fullWidthMedia}
        fullWidthLinkPreviews={fullWidthLinkPreviews}
        embedPath={embedPath}
        quotePath={quotePath}
        embedDepth={embedDepth}
        maxEmbedDepth={maxEmbedDepth}
      />
    ),
  };

  const memoizedValue = useMemo(
    () => ({ drop, location, reserveMediaHeight, showVideoFullscreen }),
    [drop, location, reserveMediaHeight, showVideoFullscreen]
  );

  // Each collapsed conversation has one thread under its top-level drop.
  const replyThreads = useWaveReplyThreads();
  const showReplyThread =
    replyThreads !== null &&
    (replyThreads.collapseAll || drop.collapse_replies === true) &&
    location === DropLocation.WAVE &&
    dropViewDropId === null &&
    drop.drop_type === ApiDropType.Chat &&
    !drop.reply_to;
  const renderThreadReply = useCallback<RenderThreadReply>(
    ({ reply, previousReply, nextReply }) => (
      <Drop
        drop={reply}
        previousDrop={previousReply}
        nextDrop={nextReply}
        showWaveInfo={false}
        activeDrop={activeDrop?.drop.id === reply.id ? activeDrop : null}
        location={location}
        dropViewDropId={drop.id}
        onReply={onReply}
        onReplyClick={onReplyClick}
        onQuoteClick={onQuoteClick}
        showReplyAndQuote={showReplyAndQuote}
        parentContainerRef={parentContainerRef}
        moderationPresentation={moderationPresentation}
      />
    ),
    [
      activeDrop,
      drop.id,
      location,
      moderationPresentation,
      onQuoteClick,
      onReply,
      onReplyClick,
      parentContainerRef,
      showReplyAndQuote,
    ]
  );

  const message = (
    <ContentModerationDropGate
      drop={drop}
      presentation={moderationPresentation}
      preserveGlobalContext={drop.drop_type === ApiDropType.Chat}
    >
      {components[drop.drop_type]}
    </ContentModerationDropGate>
  );

  return (
    <DropContext.Provider value={memoizedValue}>
      {messageHighlight ? (
        <HighlightDropWrapper {...messageHighlight}>
          {message}
        </HighlightDropWrapper>
      ) : (
        message
      )}
      {showReplyThread && (
        <WaveDropReplyThread drop={drop} renderReply={renderThreadReply} />
      )}
    </DropContext.Provider>
  );
}
