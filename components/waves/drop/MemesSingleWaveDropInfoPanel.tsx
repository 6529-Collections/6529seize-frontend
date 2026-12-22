"use client";

import { MemeCollaborationPanel } from "@/components/waves/memes/collaborations/MemeCollaborationPanel";
import { shouldLoadMemeCollaboration } from "@/components/waves/memes/collaborations/shouldLoadMemeCollaboration";
import { VotingModal } from "@/components/voting";
import { useVotingModalState } from "@/components/voting/useVotingModalState";
import type { ApiWave } from "@/generated/models/ApiWave";
import { getFileInfoFromUrl } from "@/helpers/file.helpers";
import {
  getDropPreviewImageUrl,
  getDropPromoVideoUrl,
} from "@/helpers/waves/drop.helpers";
import type { ExtendedDrop } from "@/helpers/waves/drop.helpers";
import { useDropInteractionRules } from "@/hooks/drops/useDropInteractionRules";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/wave-art-submission";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import useIsMobileLayoutViewport from "@/hooks/useIsMobileLayoutViewport";
import { useWaveRankReward } from "@/hooks/waves/useWaveRankReward";
import { useMemo, useRef } from "react";
import { MemesDropArtworkHero } from "./MemesDropArtworkHero";
import { MemesDropDetailsSection } from "./MemesDropDetailsSection";
import type { DropMetadataState } from "./useDropDetailMetadata";
import { MemesDropStickyVoteBar } from "./MemesDropStickyVoteBar";
import { MemesDropSummarySection } from "./MemesDropSummarySection";
import {
  DISABLED_DROP_VOTE_SUMMARY_STATE,
  type DropVoteSummaryState,
} from "./useDropVoteSummary";

interface MemesSingleWaveDropInfoPanelProps {
  readonly drop: ExtendedDrop;
  readonly voteSummary?: DropVoteSummaryState | undefined;
  readonly metadataState?: DropMetadataState | undefined;
  readonly wave: ApiWave | null;
  readonly onClose?: (() => void) | undefined;
  readonly isVotingClosed?: boolean | undefined;
  readonly isVotingControlsLocked?: boolean | undefined;
  readonly outcomesVisible?: boolean | undefined;
}

/** Pass metadata readiness through the saved submission's information panel. */
export const MemesSingleWaveDropInfoPanel = ({
  drop,
  voteSummary = DISABLED_DROP_VOTE_SUMMARY_STATE,
  metadataState,
  wave,
  onClose,
  isVotingClosed = false,
  isVotingControlsLocked = false,
  outcomesVisible = true,
}: MemesSingleWaveDropInfoPanelProps) => {
  const isPhone = useMediaQuery("(width < 640px)");
  const inlineVoteRef = useRef<HTMLDivElement>(null);
  const isCompactLayout = useIsMobileLayoutViewport();
  const { isWinner, canDelete, canShowVote, isVotingEnded } =
    useDropInteractionRules(drop);
  const isVotingActionLocked = isVotingClosed || isVotingControlsLocked;
  const {
    isOpen: isVotingOpen,
    open: openVoting,
    close: closeVoting,
  } = useVotingModalState(isVotingActionLocked);
  const canShowVotingAction = canShowVote && !isVotingActionLocked;
  const shouldShowVotingEndedSummary = isVotingEnded || isVotingClosed;

  const { nicTotal, repTotal, manualOutcomes } = useWaveRankReward({
    waveId: drop.wave.id,
    rank: drop.rank,
    enabled: outcomesVisible,
  });
  const visibleNicTotal = outcomesVisible ? nicTotal : 0;
  const visibleRepTotal = outcomesVisible ? repTotal : 0;
  const visibleManualOutcomes = outcomesVisible ? manualOutcomes : [];

  const locale = useBrowserLocale();
  const artworkTitle = useMemo(
    () =>
      drop.metadata?.find((m) => m.data_key === "title")?.data_value ??
      drop.title,
    [drop.metadata, drop.title]
  );

  const description = useMemo(
    () =>
      drop.metadata?.find((m) => m.data_key === "description")?.data_value ??
      "",
    [drop.metadata]
  );

  const artworkMedia = useMemo(
    () => drop.parts?.at(0)?.media?.at(0),
    [drop.parts]
  );

  const fileInfo = useMemo(
    () => (artworkMedia?.url ? getFileInfoFromUrl(artworkMedia.url) : null),
    [artworkMedia?.url]
  );

  const previewImageData = useMemo(() => {
    const url = getDropPreviewImageUrl(drop.metadata);
    if (!url) return null;

    const info = getFileInfoFromUrl(url);
    if (!info) return null;

    return { url, fileInfo: info };
  }, [drop.metadata]);

  const promoVideoData = useMemo(() => {
    const url = getDropPromoVideoUrl(drop.metadata);
    if (!url) return null;

    const info = getFileInfoFromUrl(url);
    if (!info) return null;

    return { url, fileInfo: info };
  }, [drop.metadata]);

  const fileName = useMemo(() => {
    // Keep the suggested download name stable across language switches.
    let name =
      artworkTitle ??
      t(DEFAULT_LOCALE, "waves.artSubmission.card.fallbackTitle");
    if (wave?.name) {
      name += ` for ${wave.name}`;
    }
    if (drop.author?.handle) {
      name += ` by @${drop.author.handle}`;
    }
    return name;
  }, [artworkTitle, wave?.name, drop.author?.handle]);

  return (
    <>
      <div className="tw-w-full">
        <MemesDropArtworkHero artworkMedia={artworkMedia} />
        <MemesDropSummarySection
          drop={drop}
          title={
            artworkTitle ?? t(locale, "waves.artSubmission.card.fallbackTitle")
          }
          description={description}
          artworkMimeType={artworkMedia?.mime_type}
          isWinner={isWinner}
          isVotingEnded={shouldShowVotingEndedSummary}
          canShowVote={canShowVotingAction}
          manualOutcomes={visibleManualOutcomes}
          nicTotal={visibleNicTotal}
          repTotal={visibleRepTotal}
          onVoteClick={openVoting}
          isPhone={isPhone}
          inlineVoteRef={inlineVoteRef}
          collaborationControls={
            shouldLoadMemeCollaboration(drop) ? (
              <MemeCollaborationPanel
                key={drop.id}
                dropId={drop.id}
                authorId={drop.author.id}
              />
            ) : null
          }
        />

        <div className="tw-my-8 tw-h-px tw-w-full tw-bg-white/10 md:tw-my-10"></div>

        <MemesDropDetailsSection
          drop={drop}
          voteSummary={voteSummary}
          metadataState={metadataState}
          wave={wave}
          artworkMedia={artworkMedia}
          fileInfo={fileInfo}
          previewImageData={previewImageData}
          promoVideoData={promoVideoData}
          fileName={fileName}
          canDelete={canDelete}
          onClose={onClose}
        />
        {isPhone && canShowVotingAction && (
          <MemesDropStickyVoteBar
            key={drop.id}
            drop={drop}
            inlineVoteRef={inlineVoteRef}
            onVoteClick={openVoting}
          />
        )}
      </div>

      <VotingModal
        drop={drop}
        isOpen={isVotingOpen}
        onClose={closeVoting}
        preferMobile={isCompactLayout}
      />
    </>
  );
};
