import "@/i18n/namespaces/wave-drop-controls";
import type { ReactNode as UiTextNode } from "react";
import { tRich } from "@/i18n/messages";
import type { ReactNode, RefObject } from "react";
import MobileExpandableDescription from "@/components/the-memes/MobileExpandableDescription";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import type { ExtendedDrop } from "@/helpers/waves/drop.helpers";
import { AdditionalActionPromiseBadge } from "@/components/waves/drops/AdditionalActionPromiseBadge";
import { faAddressCard, faStar } from "@fortawesome/free-regular-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { WaveDropMetaRow } from "./WaveDropMetaRow";
import { WaveDropVoteSummary } from "./WaveDropVoteSummary";
import MainStageMemeCardLink, {
  isValidMemeCardId,
} from "@/components/memes/drops/MainStageMemeCardLink";

interface MemesDropSummarySectionProps {
  readonly drop: ExtendedDrop;
  readonly title: string;
  readonly description: string;
  readonly artworkMimeType?: string | undefined;
  readonly isWinner: boolean;
  readonly isVotingEnded: boolean;
  readonly canShowVote: boolean;
  readonly manualOutcomes: string[];
  readonly nicTotal: number;
  readonly repTotal: number;
  readonly onVoteClick: () => void;
  readonly collaborationControls?: ReactNode;
  readonly isPhone?: boolean | undefined;
  readonly inlineVoteRef?: RefObject<HTMLDivElement | null> | undefined;
}

export function MemesDropSummarySection({
  drop,
  title,
  description,
  artworkMimeType,
  isWinner,
  isVotingEnded,
  canShowVote,
  manualOutcomes,
  nicTotal,
  repTotal,
  onVoteClick,
  collaborationControls,
  isPhone = false,
  inlineVoteRef,
}: MemesDropSummarySectionProps) {
  const locale = useBrowserLocale();
  const memeCardId = drop.submission_context?.meme_card_id;
  const hasMemeCard = isValidMemeCardId(memeCardId);

  const heading = (
    <h1
      key="title"
      data-wave-typography="preserve"
      className={`tw-mb-4 tw-text-lg tw-font-semibold tw-tracking-tight tw-text-white sm:tw-text-2xl ${description ? "" : "sm:tw-mb-6"}`}
    >
      {title}
    </h1>
  );
  const vote = (
    <div
      key="vote"
      data-testid="main-stage-inline-vote"
      className="tw-mb-4 tw-flex tw-justify-center sm:tw-mb-8"
    >
      <WaveDropVoteSummary
        summaryRef={inlineVoteRef}
        drop={drop}
        isWinner={isWinner}
        isVotingEnded={isVotingEnded}
        canShowVote={canShowVote}
        onVoteClick={onVoteClick}
      />
    </div>
  );
  const descriptionBlock = description ? (
    <MobileExpandableDescription
      key={`description-${drop.id}`}
      locale={locale}
      className="sm:tw-mb-6"
      contentClassName="tw-text-sm tw-text-white/60 lg:tw-text-md"
    >
      <p className="tw-mb-0 tw-whitespace-pre-wrap tw-break-words">
        {description}
      </p>
    </MobileExpandableDescription>
  ) : null;
  const meta = (
    <div key="meta" className="tw-mb-4 sm:tw-mb-0">
      <WaveDropMetaRow
        drop={drop}
        isWinner={isWinner}
        mimeType={artworkMimeType}
      >
        {drop.is_additional_action_promised === true && (
          <>
            <span className="tw-text-white/40">·</span>
            <AdditionalActionPromiseBadge />
          </>
        )}
        {!hasMemeCard && manualOutcomes.length > 0 && (
          <>
            <span className="tw-text-white/40">·</span>
            {manualOutcomes.map((outcome) => (
              <span key={outcome} className="tw-text-sm tw-text-amber-400/70">
                {outcome}
              </span>
            ))}
          </>
        )}
        {!!nicTotal && (
          <>
            <span className="tw-text-white/40">·</span>
            <FontAwesomeIcon
              icon={faAddressCard}
              className="tw-h-4 tw-w-4 tw-text-white/40"
            />
            <span className="tw-text-sm tw-text-white/60">{nicTotal} NIC</span>
          </>
        )}
        {!!repTotal && (
          <>
            <span className="tw-text-white/40">·</span>
            <FontAwesomeIcon
              icon={faStar}
              className="tw-h-4 tw-w-4 tw-text-white/40"
            />
            <span className="tw-text-sm tw-text-white/60">
              {tRich<UiTextNode>(locale, "waveDropControls.repAmountValue", {
                value: repTotal ?? null,
              })}
            </span>
          </>
        )}
      </WaveDropMetaRow>
    </div>
  );

  return (
    <div className="tw-mt-4 tw-px-4 sm:tw-px-6 md:tw-mt-6 xl:tw-px-20">
      <div className="tw-mx-auto tw-w-full tw-max-w-3xl">
        {isPhone
          ? [heading, meta, vote, descriptionBlock]
          : [vote, heading, descriptionBlock, meta]}

        {hasMemeCard && (
          <div className="tw-mt-4 tw-flex tw-flex-wrap tw-items-center tw-gap-x-3 tw-gap-y-2">
            {manualOutcomes.map((outcome) => (
              <span key={outcome} className="tw-text-sm tw-text-amber-400/70">
                {outcome}
              </span>
            ))}
            <MainStageMemeCardLink memeCardId={memeCardId} />
          </div>
        )}
        {collaborationControls}
      </div>
    </div>
  );
}
