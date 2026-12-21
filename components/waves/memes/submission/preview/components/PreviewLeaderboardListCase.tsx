import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/wave-art-submission";
import { MemesLeaderboardDrop } from "@/components/memes/drops/MemesLeaderboardDrop";
import type { ExtendedDrop } from "@/helpers/waves/drop.helpers";
import { PREVIEW_CASE_WIDTHS } from "../presentation/presets";
import { PreviewCaseSection } from "./PreviewCaseSection";
import { PreviewWidthFrame } from "./PreviewWidthFrame";

interface PreviewLeaderboardListCaseProps {
  readonly drop: ExtendedDrop;
  readonly onDropClick: (drop: ExtendedDrop) => void;
}

export function PreviewLeaderboardListCase({
  drop,
  onDropClick,
}: PreviewLeaderboardListCaseProps) {
  const locale = useBrowserLocale();
  return (
    <PreviewCaseSection
      title={t(locale, "waves.artSubmission.details.leaderboardListCardTitle")}
    >
      <PreviewWidthFrame maxWidthClass={PREVIEW_CASE_WIDTHS.leaderboardList}>
        <MemesLeaderboardDrop drop={drop} onDropClick={onDropClick} />
      </PreviewWidthFrame>
    </PreviewCaseSection>
  );
}
