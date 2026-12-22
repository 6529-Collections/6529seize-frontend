import { MemeCollaboratorCredits } from "@/components/waves/memes/collaborations/MemeCollaboratorCredits";
import MediaTypeBadge from "@/components/drops/media/MediaTypeBadge";
import { ApiDropType } from "@/generated/models/ApiDropType";
import { isAnonymousAuthor } from "@/helpers/anonymous-author.helpers";
import type { ExtendedDrop } from "@/helpers/waves/drop.helpers";
import { type ReactNode } from "react";
import WaveDropTime from "../drops/time/WaveDropTime";
import { WithDropAuthorSignedMarker } from "../drops/signature/DropAuthorSignedMarker";
import { SingleWaveDropInfoAuthorSection } from "./SingleWaveDropInfoAuthorSection";
import { SingleWaveDropPosition } from "./SingleWaveDropPosition";
import { WinnerBadge } from "./WinnerBadge";

interface WaveDropMetaRowProps {
  readonly drop: ExtendedDrop;
  readonly isWinner: boolean;
  readonly mimeType?: string | undefined;
  readonly children?: ReactNode | undefined;
}

export const WaveDropMetaRow = ({
  drop,
  isWinner,
  mimeType,
  children,
}: WaveDropMetaRowProps) => {
  const hasCollaborators = (drop.collaborators?.length ?? 0) > 0;
  const pinAvatarLeft = hasCollaborators && !isAnonymousAuthor(drop.author);

  return (
    <div
      className={
        pinAvatarLeft ? "tw-relative tw-min-h-10 tw-pl-[50px]" : undefined
      }
    >
      <div
        className={`tw-flex tw-flex-wrap tw-items-center tw-gap-x-3 ${pinAvatarLeft ? "tw-gap-y-1" : "tw-gap-y-3"}`}
      >
        <SingleWaveDropInfoAuthorSection
          drop={drop}
          pinAvatarLeft={pinAvatarLeft}
        />
        <span className="tw-text-white/40">{"\u00b7"}</span>
        <WithDropAuthorSignedMarker drop={drop}>
          <WaveDropTime timestamp={drop.created_at} size="sm" />
        </WithDropAuthorSignedMarker>
        {mimeType && (
          <>
            <span className="tw-text-white/40">{"\u00b7"}</span>
            <MediaTypeBadge mimeType={mimeType} dropId={drop.id} />
          </>
        )}
        {isWinner && (
          <>
            <span className="tw-text-white/40">{"\u00b7"}</span>
            <WinnerBadge drop={drop} variant="simple" />
          </>
        )}
        {!isWinner && drop.drop_type === ApiDropType.Participatory && (
          <>
            <span className="tw-text-white/40">{"\u00b7"}</span>
            <SingleWaveDropPosition
              rank={drop.rank}
              drop={drop}
              variant="simple"
            />
          </>
        )}
        {children}
      </div>
      {hasCollaborators && (
        <div className="tw-mt-2">
          <MemeCollaboratorCredits collaborators={drop.collaborators} />
        </div>
      )}
    </div>
  );
};
