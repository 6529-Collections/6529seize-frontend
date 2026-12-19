import Link from "next/link";
import type { ApiWaveDecisionWinner } from "@/generated/models/ApiWaveDecisionWinner";
import UserProfileTooltipWrapper from "@/components/utils/tooltip/UserProfileTooltipWrapper";
import { AnonymousAuthorName } from "@/components/waves/drops/AnonymousDropAuthor";
import { isAnonymousAuthor } from "@/helpers/anonymous-author.helpers";
import UserCICAndLevel, {
  UserCICAndLevelSize,
} from "@/components/user/utils/UserCICAndLevel";

interface WaveWinnersDropHeaderAuthorHandleProps {
  readonly winner: ApiWaveDecisionWinner;
}

export default function WaveWinnersDropHeaderAuthorHandle({
  winner,
}: WaveWinnersDropHeaderAuthorHandleProps) {
  const author = winner.drop.author;
  if (isAnonymousAuthor(author)) return <AnonymousAuthorName />;
  const authorLabel = author.handle ?? author.primary_address;

  return (
    <>
      <p
        data-wave-typography="preserve"
        className="tw-m-0 tw-min-w-0 tw-break-words tw-text-md tw-font-semibold tw-leading-none"
      >
        <UserProfileTooltipWrapper user={author.handle ?? author.id}>
          <Link
            href={`/${authorLabel}`}
            onClick={(e) => e.stopPropagation()}
            className="tw-rounded tw-text-iron-200 tw-no-underline tw-transition tw-duration-300 tw-ease-out focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-300 desktop-hover:hover:tw-text-opacity-80 desktop-hover:hover:tw-underline"
          >
            {authorLabel}
          </Link>
        </UserProfileTooltipWrapper>
      </p>
      <UserCICAndLevel level={author.level} size={UserCICAndLevelSize.SMALL} />
    </>
  );
}
